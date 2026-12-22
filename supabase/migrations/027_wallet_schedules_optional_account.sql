-- Migration 027: Optional Sub-Account for Confirm-First Schedules
-- Description:
--   1. Drops NOT NULL on wallet_schedules.account_id and enforces that fixed_auto
--      schedules must specify an account_id while variable_prompt schedules may leave
--      it unset ("choose when confirming").
--   2. Updates process_due_wallet_schedules so variable_prompt schedules with NULL
--      account_id still trigger their pending_confirmation run and notification.

ALTER TABLE public.wallet_schedules
  ALTER COLUMN account_id DROP NOT NULL;

ALTER TABLE public.wallet_schedules
  DROP CONSTRAINT IF EXISTS chk_wallet_schedules_account;

ALTER TABLE public.wallet_schedules
  ADD CONSTRAINT chk_wallet_schedules_account CHECK (
    (bill_mode = 'fixed_auto' AND account_id IS NOT NULL)
    OR (bill_mode = 'variable_prompt')
  );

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

REVOKE ALL ON FUNCTION public.process_due_wallet_schedules(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_due_wallet_schedules(UUID) TO service_role;
