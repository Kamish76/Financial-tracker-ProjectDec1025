-- Migration 028: Authenticated Mobile Access for Personal Wallet Schedules & Utang RPCs
-- Description:
--   1. Updates `process_due_wallet_schedules` (preserving 027 optional-account logic),
--      `confirm_variable_bill_run` (preserving 026 confirm-first income/bill logic),
--      `create_wallet_utang` (025), and `record_utang_payment` (025) so authenticated
--      Mobile clients can invoke them directly via Supabase PostgREST while preserving
--      `service_role` cron & Next.js server-action compatibility.
--   2. Enforces strict cross-tenant authorization whenever `auth.uid() IS NOT NULL`:
--      - Requires `p_org_id IS NOT NULL`
--      - Verifies `organizations.owner_id = auth.uid() OR fn_has_org_role(p_org_id, ARRAY['owner', 'admin'])`
--      - Binds `v_actor_id := COALESCE(auth.uid(), p_user_id)` to prevent `p_user_id` spoofing
--   3. Adds missing `FOR DELETE` RLS policy on `wallet_notifications` (`user_id = auth.uid()`)
--      while keeping `INSERT` revoked from `authenticated`.
--   4. Adds `trg_sync_wallet_schedule_run_amount` trigger on `transactions` so amount edits
--      keep `wallet_schedule_runs.posted_amount` in sync (without auto-mutating `wallet_utang`).

-- ============================================================================
-- 1. PROCESS DUE WALLET SCHEDULES (FROM 027 + AUTH GUARD)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.process_due_wallet_schedules(
  p_org_id UUID DEFAULT NULL
)
RETURNS TABLE(processed_count INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Manila')::DATE;
  v_count INT := 0;
  v_cycles INT;
  v_due DATE;
  v_next DATE;
  v_tx_id UUID;
  v_run_id UUID;
  v_tx_type TEXT;
  v_notif_type TEXT;
  v_notif_title TEXT;
  v_notif_body TEXT;
  v_account_linked UUID;
  v_account_active BOOLEAN;
  r RECORD;
  u RECORD;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF p_org_id IS NULL THEN
      RAISE EXCEPTION 'Organization ID is required for authenticated schedule processing.';
    END IF;

    IF NOT (
      EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org_id AND owner_id = auth.uid())
      OR public.fn_has_org_role(p_org_id, ARRAY['owner', 'admin'])
    ) THEN
      RAISE EXCEPTION 'Insufficient permissions to process wallet schedules.';
    END IF;
  END IF;

  FOR r IN
    SELECT s.*
    FROM public.wallet_schedules s
    WHERE s.is_active = true
      AND (p_org_id IS NULL OR s.organization_id = p_org_id)
      AND s.next_due_date <= v_today
    FOR UPDATE SKIP LOCKED
  LOOP
    -- fixed_auto requires an active, non-linked sub-account; variable_prompt may have NULL account_id
    IF r.bill_mode = 'fixed_auto' THEN
      IF r.account_id IS NULL THEN
        CONTINUE;
      END IF;

      SELECT wa.linked_org_id, wa.is_active
      INTO v_account_linked, v_account_active
      FROM public.wallet_accounts wa
      WHERE wa.id = r.account_id
        AND wa.organization_id = r.organization_id;

      IF v_account_active IS DISTINCT FROM true OR v_account_linked IS NOT NULL THEN
        CONTINUE;
      END IF;
    END IF;

    v_due := r.next_due_date;
    v_cycles := 0;

    WHILE v_due <= v_today AND v_cycles < 12 LOOP
      v_cycles := v_cycles + 1;
      v_tx_id := NULL;
      v_run_id := NULL;

      IF r.bill_mode = 'fixed_auto' THEN
        INSERT INTO public.wallet_schedule_runs (
          schedule_id,
          organization_id,
          due_date,
          status,
          expected_amount,
          posted_amount
        ) VALUES (
          r.id,
          r.organization_id,
          v_due,
          'posted',
          r.amount,
          r.amount
        )
        ON CONFLICT (schedule_id, due_date) DO NOTHING
        RETURNING id INTO v_run_id;

        IF v_run_id IS NOT NULL THEN
          v_tx_type := CASE WHEN r.kind = 'income' THEN 'income' ELSE 'expense_personal' END;

          INSERT INTO public.transactions (
            organization_id,
            user_id,
            type,
            amount,
            account_id,
            category_id,
            category,
            description,
            created_at,
            occurred_at,
            funded_by_type,
            funded_by_user_id,
            updated_by_user_id,
            is_initial
          ) VALUES (
            r.organization_id,
            r.user_id,
            v_tx_type,
            r.amount,
            r.account_id,
            r.category_id,
            COALESCE(NULLIF(TRIM(r.category), ''), CASE WHEN r.kind = 'income' THEN 'Salary' ELSE 'Bills' END),
            COALESCE(NULLIF(TRIM(r.notes), ''), r.title || ' (Scheduled)'),
            NOW(),
            ((v_due::TIMESTAMP + TIME '09:00:00') AT TIME ZONE 'Asia/Manila'),
            CASE WHEN v_tx_type = 'expense_personal' THEN 'personal' ELSE 'business' END,
            r.user_id,
            r.user_id,
            false
          )
          RETURNING id INTO v_tx_id;

          UPDATE public.wallet_schedule_runs
          SET transaction_id = v_tx_id
          WHERE id = v_run_id;

          v_notif_type := CASE WHEN r.kind = 'income' THEN 'income_received' ELSE 'bill_auto_paid' END;
          v_notif_title := CASE
            WHEN r.kind = 'income' THEN 'Income received: ' || r.title
            ELSE 'Bill auto-paid: ' || r.title
          END;
          v_notif_body := CASE
            WHEN r.kind = 'income' THEN 'Added ' || TO_CHAR(r.amount, 'FM999,999,990.00') || ' automatically for ' || TO_CHAR(v_due, 'Mon DD, YYYY') || '.'
            ELSE 'Auto-deducted ' || TO_CHAR(r.amount, 'FM999,999,990.00') || ' for ' || TO_CHAR(v_due, 'Mon DD, YYYY') || '.'
          END;

          INSERT INTO public.wallet_notifications (
            organization_id,
            user_id,
            type,
            title,
            body,
            action_url,
            schedule_run_id
          ) VALUES (
            r.organization_id,
            r.user_id,
            v_notif_type,
            v_notif_title,
            v_notif_body,
            '/organizations/' || r.organization_id::TEXT || '/schedules',
            v_run_id
          );

          v_count := v_count + 1;
        END IF;
      ELSE
        INSERT INTO public.wallet_schedule_runs (
          schedule_id,
          organization_id,
          due_date,
          status,
          expected_amount
        ) VALUES (
          r.id,
          r.organization_id,
          v_due,
          'pending_confirmation',
          r.amount
        )
        ON CONFLICT (schedule_id, due_date) DO NOTHING
        RETURNING id INTO v_run_id;

        IF v_run_id IS NOT NULL THEN
          IF r.kind = 'income' THEN
            v_notif_type := 'income_due_prompt';
            v_notif_title := 'Did you receive ' || r.title || '?';
            v_notif_body := CASE
              WHEN r.amount IS NOT NULL THEN
                'Expected ' || TO_CHAR(r.amount, 'FM999,999,990.00') || ' on ' || TO_CHAR(v_due, 'Mon DD, YYYY') || '. Confirm to add it to your balance.'
              ELSE
                'Scheduled for ' || TO_CHAR(v_due, 'Mon DD, YYYY') || '. Confirm when received to add it to your balance.'
            END;
          ELSE
            v_notif_type := 'bill_due_prompt';
            v_notif_title := 'Bill due: ' || r.title;
            v_notif_body := 'Enter the exact amount for ' || TO_CHAR(v_due, 'Mon DD, YYYY') || ' to record payment.';
          END IF;

          INSERT INTO public.wallet_notifications (
            organization_id,
            user_id,
            type,
            title,
            body,
            action_url,
            schedule_run_id
          ) VALUES (
            r.organization_id,
            r.user_id,
            v_notif_type,
            v_notif_title,
            v_notif_body,
            '/organizations/' || r.organization_id::TEXT || '/schedules',
            v_run_id
          );

          v_count := v_count + 1;
        END IF;
      END IF;

      v_next := public.compute_next_schedule_date(
        v_due,
        r.frequency,
        r.day_of_month,
        r.second_day_of_month,
        r.month_of_year
      );
      IF v_next <= v_due THEN
        v_next := v_due + 1;
      END IF;
      v_due := v_next;
    END LOOP;

    UPDATE public.wallet_schedules
    SET next_due_date = v_due,
        last_processed_date = v_today,
        updated_at = NOW()
    WHERE id = r.id;
  END LOOP;

  FOR u IN
    SELECT wu.id, wu.organization_id, wu.user_id, wu.direction, wu.person_name,
           (wu.principal_amount - wu.paid_amount) AS remaining, wu.due_date
    FROM public.wallet_utang wu
    WHERE wu.status IN ('open', 'partial')
      AND wu.due_date IS NOT NULL
      AND wu.due_date <= v_today
      AND (p_org_id IS NULL OR wu.organization_id = p_org_id)
  LOOP
    INSERT INTO public.wallet_notifications (
      organization_id,
      user_id,
      type,
      title,
      body,
      action_url,
      utang_id
    ) VALUES (
      u.organization_id,
      u.user_id,
      'utang_overdue',
      CASE
        WHEN u.direction = 'lent' THEN 'Utang due from ' || u.person_name
        ELSE 'Utang due to ' || u.person_name
      END,
      'Remaining balance ' || TO_CHAR(u.remaining, 'FM999,999,990.00') || ' was due on ' || TO_CHAR(u.due_date, 'Mon DD, YYYY') || '.',
      '/organizations/' || u.organization_id::TEXT || '/utang',
      u.id
    )
    ON CONFLICT (user_id, utang_id, type) WHERE utang_id IS NOT NULL DO NOTHING;
  END LOOP;

  RETURN QUERY SELECT v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.process_due_wallet_schedules(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_due_wallet_schedules(UUID) TO authenticated, service_role;

-- ============================================================================
-- 2. CONFIRM VARIABLE BILL / INCOME RUN (FROM 026 + AUTH & ACTOR GUARD)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.confirm_variable_bill_run(
  p_org_id UUID,
  p_run_id UUID,
  p_user_id UUID,
  p_actual_amount NUMERIC,
  p_account_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS TABLE(transaction_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := COALESCE(auth.uid(), p_user_id);
  v_run RECORD;
  v_sched RECORD;
  v_acc_linked UUID;
  v_acc_active BOOLEAN;
  v_tx_id UUID;
  v_tx_type TEXT;
  v_default_cat TEXT;
  v_funded_by TEXT;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF p_org_id IS NULL OR NOT (
      EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org_id AND owner_id = auth.uid())
      OR public.fn_has_org_role(p_org_id, ARRAY['owner', 'admin'])
    ) THEN
      RAISE EXCEPTION 'Insufficient permissions to confirm scheduled item.';
    END IF;
  END IF;

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'User ID is required.';
  END IF;

  IF p_actual_amount IS NULL OR p_actual_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than 0.';
  END IF;

  SELECT * INTO v_run
  FROM public.wallet_schedule_runs
  WHERE id = p_run_id
    AND organization_id = p_org_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Scheduled item run not found.';
  END IF;

  IF v_run.status <> 'pending_confirmation' THEN
    RAISE EXCEPTION 'This scheduled item has already been processed.';
  END IF;

  SELECT * INTO v_sched
  FROM public.wallet_schedules
  WHERE id = v_run.schedule_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parent schedule not found.';
  END IF;

  SELECT wa.linked_org_id, wa.is_active
  INTO v_acc_linked, v_acc_active
  FROM public.wallet_accounts wa
  WHERE wa.id = p_account_id
    AND wa.organization_id = v_run.organization_id;

  IF v_acc_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Selected sub-account is invalid or inactive.';
  END IF;

  IF v_acc_linked IS NOT NULL THEN
    RAISE EXCEPTION 'Linked organization sub-accounts cannot be used for direct scheduled transactions.';
  END IF;

  v_tx_type := CASE WHEN v_sched.kind = 'income' THEN 'income' ELSE 'expense_personal' END;
  v_default_cat := CASE WHEN v_sched.kind = 'income' THEN 'Allowance' ELSE 'Bills' END;
  v_funded_by := CASE WHEN v_sched.kind = 'income' THEN 'business' ELSE 'personal' END;

  INSERT INTO public.transactions (
    organization_id,
    user_id,
    type,
    amount,
    account_id,
    category_id,
    category,
    description,
    created_at,
    occurred_at,
    funded_by_type,
    funded_by_user_id,
    updated_by_user_id,
    is_initial
  ) VALUES (
    v_run.organization_id,
    v_actor_id,
    v_tx_type,
    ROUND(p_actual_amount, 2),
    p_account_id,
    v_sched.category_id,
    COALESCE(NULLIF(TRIM(v_sched.category), ''), v_default_cat),
    COALESCE(NULLIF(TRIM(p_notes), ''), v_sched.title || ' (' || TO_CHAR(v_run.due_date, 'Mon YYYY') || ')'),
    NOW(),
    NOW(),
    v_funded_by,
    v_actor_id,
    v_actor_id,
    false
  )
  RETURNING id INTO v_tx_id;

  UPDATE public.wallet_schedule_runs
  SET status = 'posted',
      posted_amount = ROUND(p_actual_amount, 2),
      transaction_id = v_tx_id,
      processed_at = NOW()
  WHERE id = v_run.id;

  UPDATE public.wallet_notifications
  SET is_read = true
  WHERE schedule_run_id = v_run.id;

  RETURN QUERY SELECT v_tx_id;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_variable_bill_run(UUID, UUID, UUID, NUMERIC, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_variable_bill_run(UUID, UUID, UUID, NUMERIC, UUID, TEXT) TO authenticated, service_role;

-- ============================================================================
-- 3. CREATE WALLET UTANG (FROM 025 + AUTH & ACTOR GUARD)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_wallet_utang(
  p_org_id UUID,
  p_user_id UUID,
  p_direction TEXT,
  p_person_name TEXT,
  p_amount NUMERIC,
  p_occurred_date DATE,
  p_due_date DATE DEFAULT NULL,
  p_sync_to_wallet BOOLEAN DEFAULT true,
  p_account_id UUID DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS TABLE(utang_id UUID, transaction_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := COALESCE(auth.uid(), p_user_id);
  v_amount NUMERIC(12, 2);
  v_acc_linked UUID;
  v_acc_active BOOLEAN;
  v_tx_id UUID := NULL;
  v_utang_id UUID;
  v_tx_type TEXT;
  v_cat TEXT;
  v_desc TEXT;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF p_org_id IS NULL OR NOT (
      EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org_id AND owner_id = auth.uid())
      OR public.fn_has_org_role(p_org_id, ARRAY['owner', 'admin'])
    ) THEN
      RAISE EXCEPTION 'Insufficient permissions to create utang record.';
    END IF;
  END IF;

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'User ID is required.';
  END IF;

  IF p_direction NOT IN ('lent', 'borrowed') THEN
    RAISE EXCEPTION 'Invalid utang direction.';
  END IF;

  IF NULLIF(TRIM(COALESCE(p_person_name, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Person name is required.';
  END IF;

  v_amount := ROUND(COALESCE(p_amount, 0), 2);
  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than 0.';
  END IF;

  IF p_sync_to_wallet THEN
    IF p_account_id IS NULL THEN
      RAISE EXCEPTION 'Please select a wallet sub-account.';
    END IF;

    SELECT wa.linked_org_id, wa.is_active
    INTO v_acc_linked, v_acc_active
    FROM public.wallet_accounts wa
    WHERE wa.id = p_account_id
      AND wa.organization_id = p_org_id;

    IF v_acc_active IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Selected sub-account is invalid or inactive.';
    END IF;

    IF v_acc_linked IS NOT NULL THEN
      RAISE EXCEPTION 'Linked organization sub-accounts cannot be used for direct utang transactions.';
    END IF;

    v_tx_type := CASE WHEN p_direction = 'lent' THEN 'expense_personal' ELSE 'income' END;
    v_cat := CASE WHEN p_direction = 'lent' THEN 'Utang (Lent)' ELSE 'Utang (Borrowed)' END;
    v_desc := CASE
      WHEN p_direction = 'lent' THEN 'Lent to ' || TRIM(p_person_name)
      ELSE 'Borrowed from ' || TRIM(p_person_name)
    END;
    IF NULLIF(TRIM(COALESCE(p_notes, '')), '') IS NOT NULL THEN
      v_desc := v_desc || ' — ' || TRIM(p_notes);
    END IF;

    INSERT INTO public.transactions (
      organization_id,
      user_id,
      type,
      amount,
      account_id,
      category,
      description,
      created_at,
      occurred_at,
      funded_by_type,
      funded_by_user_id,
      updated_by_user_id,
      is_initial
    ) VALUES (
      p_org_id,
      v_actor_id,
      v_tx_type,
      v_amount,
      p_account_id,
      v_cat,
      v_desc,
      NOW(),
      ((COALESCE(p_occurred_date, (NOW() AT TIME ZONE 'Asia/Manila')::DATE)::TIMESTAMP + TIME '12:00:00') AT TIME ZONE 'Asia/Manila'),
      CASE WHEN v_tx_type = 'expense_personal' THEN 'personal' ELSE 'business' END,
      v_actor_id,
      v_actor_id,
      false
    )
    RETURNING id INTO v_tx_id;
  END IF;

  INSERT INTO public.wallet_utang (
    organization_id,
    user_id,
    direction,
    person_name,
    principal_amount,
    paid_amount,
    status,
    occurred_date,
    due_date,
    account_id,
    initial_transaction_id,
    notes
  ) VALUES (
    p_org_id,
    v_actor_id,
    p_direction,
    TRIM(p_person_name),
    v_amount,
    0,
    'open',
    COALESCE(p_occurred_date, (NOW() AT TIME ZONE 'Asia/Manila')::DATE),
    p_due_date,
    CASE WHEN p_sync_to_wallet THEN p_account_id ELSE NULL END,
    v_tx_id,
    NULLIF(TRIM(COALESCE(p_notes, '')), '')
  )
  RETURNING id INTO v_utang_id;

  RETURN QUERY SELECT v_utang_id, v_tx_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_wallet_utang(UUID, UUID, TEXT, TEXT, NUMERIC, DATE, DATE, BOOLEAN, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_wallet_utang(UUID, UUID, TEXT, TEXT, NUMERIC, DATE, DATE, BOOLEAN, UUID, TEXT) TO authenticated, service_role;

-- ============================================================================
-- 4. RECORD UTANG PAYMENT (FROM 025 + AUTH & ACTOR GUARD)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.record_utang_payment(
  p_org_id UUID,
  p_utang_id UUID,
  p_user_id UUID,
  p_amount NUMERIC,
  p_sync_to_wallet BOOLEAN DEFAULT true,
  p_account_id UUID DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS TABLE(payment_id UUID, transaction_id UUID, new_status TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := COALESCE(auth.uid(), p_user_id);
  v_utang RECORD;
  v_amount NUMERIC(12, 2);
  v_remaining NUMERIC(12, 2);
  v_new_paid NUMERIC(12, 2);
  v_status TEXT;
  v_acc_linked UUID;
  v_acc_active BOOLEAN;
  v_tx_id UUID := NULL;
  v_payment_id UUID;
  v_tx_type TEXT;
  v_cat TEXT;
  v_desc TEXT;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF p_org_id IS NULL OR NOT (
      EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org_id AND owner_id = auth.uid())
      OR public.fn_has_org_role(p_org_id, ARRAY['owner', 'admin'])
    ) THEN
      RAISE EXCEPTION 'Insufficient permissions to record utang payment.';
    END IF;
  END IF;

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'User ID is required.';
  END IF;

  v_amount := ROUND(COALESCE(p_amount, 0), 2);
  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than 0.';
  END IF;

  SELECT * INTO v_utang
  FROM public.wallet_utang
  WHERE id = p_utang_id
    AND organization_id = p_org_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Utang record not found.';
  END IF;

  IF v_utang.status = 'settled' THEN
    RAISE EXCEPTION 'This utang is already settled.';
  END IF;

  v_remaining := ROUND(v_utang.principal_amount - v_utang.paid_amount, 2);
  IF v_amount > v_remaining THEN
    RAISE EXCEPTION 'Payment amount exceeds remaining balance.';
  END IF;

  IF p_sync_to_wallet THEN
    IF p_account_id IS NULL THEN
      RAISE EXCEPTION 'Please select a wallet sub-account.';
    END IF;

    SELECT wa.linked_org_id, wa.is_active
    INTO v_acc_linked, v_acc_active
    FROM public.wallet_accounts wa
    WHERE wa.id = p_account_id
      AND wa.organization_id = v_utang.organization_id;

    IF v_acc_active IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Selected sub-account is invalid or inactive.';
    END IF;

    IF v_acc_linked IS NOT NULL THEN
      RAISE EXCEPTION 'Linked organization sub-accounts cannot be used for direct utang repayments.';
    END IF;

    v_tx_type := CASE WHEN v_utang.direction = 'lent' THEN 'income' ELSE 'expense_personal' END;
    v_cat := CASE WHEN v_utang.direction = 'lent' THEN 'Utang Repayment' ELSE 'Utang Paid' END;
    v_desc := CASE
      WHEN v_utang.direction = 'lent' THEN 'Repayment from ' || v_utang.person_name
      ELSE 'Repaid ' || v_utang.person_name
    END;
    IF NULLIF(TRIM(COALESCE(p_notes, '')), '') IS NOT NULL THEN
      v_desc := v_desc || ' — ' || TRIM(p_notes);
    END IF;

    INSERT INTO public.transactions (
      organization_id,
      user_id,
      type,
      amount,
      account_id,
      category,
      description,
      created_at,
      occurred_at,
      funded_by_type,
      funded_by_user_id,
      updated_by_user_id,
      is_initial
    ) VALUES (
      v_utang.organization_id,
      v_actor_id,
      v_tx_type,
      v_amount,
      p_account_id,
      v_cat,
      v_desc,
      NOW(),
      NOW(),
      CASE WHEN v_tx_type = 'expense_personal' THEN 'personal' ELSE 'business' END,
      v_actor_id,
      v_actor_id,
      false
    )
    RETURNING id INTO v_tx_id;
  END IF;

  INSERT INTO public.wallet_utang_payments (
    utang_id,
    organization_id,
    amount,
    paid_at,
    account_id,
    transaction_id,
    notes
  ) VALUES (
    v_utang.id,
    v_utang.organization_id,
    v_amount,
    NOW(),
    CASE WHEN p_sync_to_wallet THEN p_account_id ELSE NULL END,
    v_tx_id,
    NULLIF(TRIM(COALESCE(p_notes, '')), '')
  )
  RETURNING id INTO v_payment_id;

  v_new_paid := ROUND(v_utang.paid_amount + v_amount, 2);
  v_status := CASE WHEN v_new_paid >= v_utang.principal_amount THEN 'settled' ELSE 'partial' END;

  UPDATE public.wallet_utang
  SET paid_amount = v_new_paid,
      status = v_status,
      updated_at = NOW()
  WHERE id = v_utang.id;

  IF v_status = 'settled' THEN
    UPDATE public.wallet_notifications
    SET is_read = true
    WHERE utang_id = v_utang.id;
  END IF;

  RETURN QUERY SELECT v_payment_id, v_tx_id, v_status;
END;
$$;

REVOKE ALL ON FUNCTION public.record_utang_payment(UUID, UUID, UUID, NUMERIC, BOOLEAN, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_utang_payment(UUID, UUID, UUID, NUMERIC, BOOLEAN, UUID, TEXT) TO authenticated, service_role;

-- ============================================================================
-- 5. WALLET NOTIFICATIONS DELETE RLS POLICY (KEEP INSERT REVOKED)
-- ============================================================================

DROP POLICY IF EXISTS "Users can delete own wallet notifications" ON public.wallet_notifications;
CREATE POLICY "Users can delete own wallet notifications" ON public.wallet_notifications
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

REVOKE INSERT ON TABLE public.wallet_notifications FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 6. SYNC SCHEDULE RUN POSTED AMOUNT ON TRANSACTION AMOUNT UPDATE
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sync_wallet_schedule_run_on_tx_amount_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.amount IS DISTINCT FROM OLD.amount AND NEW.amount > 0 THEN
    UPDATE public.wallet_schedule_runs
    SET posted_amount = NEW.amount
    WHERE transaction_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_wallet_schedule_run_amount ON public.transactions;
CREATE TRIGGER trg_sync_wallet_schedule_run_amount
  AFTER UPDATE OF amount ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_wallet_schedule_run_on_tx_amount_update();
