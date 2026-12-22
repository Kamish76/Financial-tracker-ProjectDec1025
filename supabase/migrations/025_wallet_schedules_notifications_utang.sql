-- Migration 025: Personal Wallet Schedules (Income & Bills), In-App Notifications, and Utang Tracker
-- Description:
--   1. Adds `wallet_schedules` for recurring personal wallet income and bills
--      (`fixed_auto` auto-posts transactions; `variable_prompt` queues pending bills for user confirmation).
--   2. Adds `wallet_schedule_runs` with UNIQUE (schedule_id, due_date) for idempotent execution.
--   3. Adds `wallet_utang` and `wallet_utang_payments` for tracking lent (receivables) and borrowed (payables)
--      money with partial/full repayments and optional wallet sub-account transaction sync.
--   4. Adds `wallet_notifications` for in-app alerts (income received, auto-paid bills, variable bills due, utang overdue).
--   5. Adds atomic SECURITY DEFINER RPCs:
--      - compute_next_schedule_date
--      - process_due_wallet_schedules
--      - confirm_variable_bill_run
--      - create_wallet_utang
--      - record_utang_payment

-- ============================================================================
-- 1. WALLET SCHEDULES TABLE (INCOME & BILLS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.wallet_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'bill')),
  bill_mode TEXT NOT NULL DEFAULT 'fixed_auto' CHECK (bill_mode IN ('fixed_auto', 'variable_prompt')),
  title TEXT NOT NULL CHECK (LENGTH(TRIM(title)) > 0),
  amount NUMERIC(12, 2),
  account_id UUID NOT NULL REFERENCES public.wallet_accounts(id) ON DELETE RESTRICT,
  category_id UUID REFERENCES public.transaction_categories(id) ON DELETE SET NULL,
  category TEXT,
  notes TEXT,
  frequency TEXT NOT NULL CHECK (frequency IN ('weekly', 'biweekly', 'semi_monthly', 'monthly', 'yearly')),
  day_of_month SMALLINT CHECK (day_of_month BETWEEN 1 AND 31),
  second_day_of_month SMALLINT CHECK (second_day_of_month BETWEEN 1 AND 31),
  month_of_year SMALLINT CHECK (month_of_year BETWEEN 1 AND 12),
  next_due_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_processed_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_wallet_schedules_amount CHECK (
    (bill_mode = 'fixed_auto' AND amount IS NOT NULL AND amount > 0)
    OR (bill_mode = 'variable_prompt' AND (amount IS NULL OR amount > 0))
  )
);

CREATE INDEX IF NOT EXISTS idx_wallet_schedules_org_active_due
  ON public.wallet_schedules(organization_id, next_due_date)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_wallet_schedules_due_active
  ON public.wallet_schedules(next_due_date)
  WHERE is_active = true;

ALTER TABLE public.wallet_schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members can view wallet schedules" ON public.wallet_schedules;
CREATE POLICY "Org members can view wallet schedules" ON public.wallet_schedules
  FOR SELECT
  TO authenticated
  USING (public.fn_is_org_member(organization_id));

DROP POLICY IF EXISTS "Org admins can manage wallet schedules" ON public.wallet_schedules;
CREATE POLICY "Org admins can manage wallet schedules" ON public.wallet_schedules
  FOR ALL
  TO authenticated
  USING (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']));

REVOKE ALL ON TABLE public.wallet_schedules FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.wallet_schedules TO authenticated;
GRANT ALL ON TABLE public.wallet_schedules TO service_role;

-- ============================================================================
-- 2. WALLET SCHEDULE RUNS TABLE (IDEMPOTENT EXECUTION & PENDING QUEUE)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.wallet_schedule_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID NOT NULL REFERENCES public.wallet_schedules(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  due_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('posted', 'pending_confirmation', 'skipped')),
  expected_amount NUMERIC(12, 2),
  posted_amount NUMERIC(12, 2),
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_wallet_schedule_runs_schedule_due UNIQUE (schedule_id, due_date)
);

CREATE INDEX IF NOT EXISTS idx_wallet_schedule_runs_org_status
  ON public.wallet_schedule_runs(organization_id, status, due_date DESC);

ALTER TABLE public.wallet_schedule_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members can view wallet schedule runs" ON public.wallet_schedule_runs;
CREATE POLICY "Org members can view wallet schedule runs" ON public.wallet_schedule_runs
  FOR SELECT
  TO authenticated
  USING (public.fn_is_org_member(organization_id));

DROP POLICY IF EXISTS "Org admins can manage wallet schedule runs" ON public.wallet_schedule_runs;
CREATE POLICY "Org admins can manage wallet schedule runs" ON public.wallet_schedule_runs
  FOR ALL
  TO authenticated
  USING (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']));

REVOKE ALL ON TABLE public.wallet_schedule_runs FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.wallet_schedule_runs TO authenticated;
GRANT ALL ON TABLE public.wallet_schedule_runs TO service_role;

-- ============================================================================
-- 3. WALLET UTANG (LENT & BORROWED) TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.wallet_utang (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('lent', 'borrowed')),
  person_name TEXT NOT NULL CHECK (LENGTH(TRIM(person_name)) > 0),
  principal_amount NUMERIC(12, 2) NOT NULL CHECK (principal_amount > 0),
  paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partial', 'settled')),
  occurred_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'Asia/Manila')::DATE),
  due_date DATE,
  account_id UUID REFERENCES public.wallet_accounts(id) ON DELETE SET NULL,
  initial_transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_wallet_utang_paid_lte_principal CHECK (paid_amount <= principal_amount)
);

CREATE INDEX IF NOT EXISTS idx_wallet_utang_org_status
  ON public.wallet_utang(organization_id, status, direction, due_date);

ALTER TABLE public.wallet_utang ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members can view wallet utang" ON public.wallet_utang;
CREATE POLICY "Org members can view wallet utang" ON public.wallet_utang
  FOR SELECT
  TO authenticated
  USING (public.fn_is_org_member(organization_id));

DROP POLICY IF EXISTS "Org admins can manage wallet utang" ON public.wallet_utang;
CREATE POLICY "Org admins can manage wallet utang" ON public.wallet_utang
  FOR ALL
  TO authenticated
  USING (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']));

REVOKE ALL ON TABLE public.wallet_utang FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.wallet_utang TO authenticated;
GRANT ALL ON TABLE public.wallet_utang TO service_role;

CREATE TABLE IF NOT EXISTS public.wallet_utang_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  utang_id UUID NOT NULL REFERENCES public.wallet_utang(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  account_id UUID REFERENCES public.wallet_accounts(id) ON DELETE SET NULL,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_utang_payments_utang
  ON public.wallet_utang_payments(utang_id, paid_at DESC);

ALTER TABLE public.wallet_utang_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members can view wallet utang payments" ON public.wallet_utang_payments;
CREATE POLICY "Org members can view wallet utang payments" ON public.wallet_utang_payments
  FOR SELECT
  TO authenticated
  USING (public.fn_is_org_member(organization_id));

DROP POLICY IF EXISTS "Org admins can manage wallet utang payments" ON public.wallet_utang_payments;
CREATE POLICY "Org admins can manage wallet utang payments" ON public.wallet_utang_payments
  FOR ALL
  TO authenticated
  USING (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']));

REVOKE ALL ON TABLE public.wallet_utang_payments FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.wallet_utang_payments TO authenticated;
GRANT ALL ON TABLE public.wallet_utang_payments TO service_role;

-- ============================================================================
-- 4. WALLET NOTIFICATIONS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.wallet_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('income_received', 'bill_auto_paid', 'bill_due_prompt', 'utang_overdue')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_url TEXT,
  schedule_run_id UUID REFERENCES public.wallet_schedule_runs(id) ON DELETE CASCADE,
  utang_id UUID REFERENCES public.wallet_utang(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_notifications_user_unread
  ON public.wallet_notifications(user_id, is_read, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_notifications_utang_overdue
  ON public.wallet_notifications(user_id, utang_id, type)
  WHERE utang_id IS NOT NULL;

ALTER TABLE public.wallet_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own wallet notifications" ON public.wallet_notifications;
CREATE POLICY "Users can view own wallet notifications" ON public.wallet_notifications
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update own wallet notifications" ON public.wallet_notifications;
CREATE POLICY "Users can update own wallet notifications" ON public.wallet_notifications
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

REVOKE ALL ON TABLE public.wallet_notifications FROM anon, PUBLIC;
GRANT SELECT, UPDATE, DELETE ON TABLE public.wallet_notifications TO authenticated;
GRANT ALL ON TABLE public.wallet_notifications TO service_role;

-- ============================================================================
-- 5. PURE DATE STEPPING HELPER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.compute_next_schedule_date(
  p_current DATE,
  p_frequency TEXT,
  p_day_of_month SMALLINT DEFAULT NULL,
  p_second_day_of_month SMALLINT DEFAULT NULL,
  p_month_of_year SMALLINT DEFAULT NULL
)
RETURNS DATE
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_year INT;
  v_month INT;
  v_target_day INT;
  v_last_day INT;
  v_d1 INT;
  v_d2 INT;
  v_cur_day INT;
  v_next_month_start DATE;
BEGIN
  IF p_frequency = 'weekly' THEN
    RETURN p_current + 7;
  ELSIF p_frequency = 'biweekly' THEN
    RETURN p_current + 14;
  ELSIF p_frequency = 'monthly' THEN
    v_next_month_start := (DATE_TRUNC('month', p_current) + INTERVAL '1 month')::DATE;
    v_year := EXTRACT(YEAR FROM v_next_month_start)::INT;
    v_month := EXTRACT(MONTH FROM v_next_month_start)::INT;
    v_target_day := COALESCE(p_day_of_month, EXTRACT(DAY FROM p_current)::INT);
    v_last_day := EXTRACT(DAY FROM (v_next_month_start + INTERVAL '1 month - 1 day'))::INT;
    RETURN MAKE_DATE(v_year, v_month, LEAST(v_target_day, v_last_day));
  ELSIF p_frequency = 'semi_monthly' THEN
    v_d1 := LEAST(COALESCE(p_day_of_month, 15), COALESCE(p_second_day_of_month, 30));
    v_d2 := GREATEST(COALESCE(p_day_of_month, 15), COALESCE(p_second_day_of_month, 30));
    IF v_d1 = v_d2 THEN
      v_d2 := LEAST(v_d1 + 15, 31);
    END IF;
    v_cur_day := EXTRACT(DAY FROM p_current)::INT;
    v_year := EXTRACT(YEAR FROM p_current)::INT;
    v_month := EXTRACT(MONTH FROM p_current)::INT;
    v_last_day := EXTRACT(DAY FROM (DATE_TRUNC('month', p_current) + INTERVAL '1 month - 1 day'))::INT;

    IF v_cur_day < LEAST(v_d2, v_last_day) THEN
      RETURN MAKE_DATE(v_year, v_month, LEAST(v_d2, v_last_day));
    ELSE
      v_next_month_start := (DATE_TRUNC('month', p_current) + INTERVAL '1 month')::DATE;
      v_year := EXTRACT(YEAR FROM v_next_month_start)::INT;
      v_month := EXTRACT(MONTH FROM v_next_month_start)::INT;
      v_last_day := EXTRACT(DAY FROM (v_next_month_start + INTERVAL '1 month - 1 day'))::INT;
      RETURN MAKE_DATE(v_year, v_month, LEAST(v_d1, v_last_day));
    END IF;
  ELSIF p_frequency = 'yearly' THEN
    v_year := EXTRACT(YEAR FROM p_current)::INT + 1;
    v_month := COALESCE(p_month_of_year, EXTRACT(MONTH FROM p_current)::INT);
    v_target_day := COALESCE(p_day_of_month, EXTRACT(DAY FROM p_current)::INT);
    v_last_day := EXTRACT(DAY FROM (MAKE_DATE(v_year, v_month, 1) + INTERVAL '1 month - 1 day'))::INT;
    RETURN MAKE_DATE(v_year, v_month, LEAST(v_target_day, v_last_day));
  END IF;

  RETURN p_current + 30;
END;
$$;

-- ============================================================================
-- 6. ATOMIC SCHEDULE & OVERDUE UTANG PROCESSOR RPC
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
  -- 1. Process due active schedules (income & bills)
  FOR r IN
    SELECT s.*
    FROM public.wallet_schedules s
    WHERE s.is_active = true
      AND (p_org_id IS NULL OR s.organization_id = p_org_id)
      AND s.next_due_date <= v_today
    FOR UPDATE SKIP LOCKED
  LOOP
    SELECT wa.linked_org_id, wa.is_active
    INTO v_account_linked, v_account_active
    FROM public.wallet_accounts wa
    WHERE wa.id = r.account_id
      AND wa.organization_id = r.organization_id;

    IF v_account_active IS DISTINCT FROM true OR v_account_linked IS NOT NULL THEN
      CONTINUE;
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
            'bill_due_prompt',
            'Bill due: ' || r.title,
            'Enter the exact amount for ' || TO_CHAR(v_due, 'Mon DD, YYYY') || ' to record payment.',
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

  -- 2. Emit one-time overdue notifications for open/partial Utang with due_date <= today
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

-- ============================================================================
-- 7. CONFIRM VARIABLE BILL RUN RPC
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
  v_run RECORD;
  v_sched RECORD;
  v_acc_linked UUID;
  v_acc_active BOOLEAN;
  v_tx_id UUID;
BEGIN
  IF p_actual_amount IS NULL OR p_actual_amount <= 0 THEN
    RAISE EXCEPTION 'Bill amount must be greater than 0.';
  END IF;

  SELECT * INTO v_run
  FROM public.wallet_schedule_runs
  WHERE id = p_run_id
    AND organization_id = p_org_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Scheduled bill run not found.';
  END IF;

  IF v_run.status <> 'pending_confirmation' THEN
    RAISE EXCEPTION 'This bill run has already been processed.';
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
    RAISE EXCEPTION 'Linked organization sub-accounts cannot be used for direct bill payments.';
  END IF;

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
    p_user_id,
    'expense_personal',
    ROUND(p_actual_amount, 2),
    p_account_id,
    v_sched.category_id,
    COALESCE(NULLIF(TRIM(v_sched.category), ''), 'Bills'),
    COALESCE(NULLIF(TRIM(p_notes), ''), v_sched.title || ' (' || TO_CHAR(v_run.due_date, 'Mon YYYY') || ')'),
    NOW(),
    NOW(),
    'personal',
    p_user_id,
    p_user_id,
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

REVOKE ALL ON FUNCTION public.confirm_variable_bill_run(UUID, UUID, UUID, NUMERIC, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_variable_bill_run(UUID, UUID, UUID, NUMERIC, UUID, TEXT) TO service_role;

-- ============================================================================
-- 8. CREATE WALLET UTANG RPC (ATOMIC OPTIONAL WALLET SYNC)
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
  v_amount NUMERIC(12, 2);
  v_acc_linked UUID;
  v_acc_active BOOLEAN;
  v_tx_id UUID := NULL;
  v_utang_id UUID;
  v_tx_type TEXT;
  v_cat TEXT;
  v_desc TEXT;
BEGIN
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
      p_user_id,
      v_tx_type,
      v_amount,
      p_account_id,
      v_cat,
      v_desc,
      NOW(),
      ((COALESCE(p_occurred_date, (NOW() AT TIME ZONE 'Asia/Manila')::DATE)::TIMESTAMP + TIME '12:00:00') AT TIME ZONE 'Asia/Manila'),
      CASE WHEN v_tx_type = 'expense_personal' THEN 'personal' ELSE 'business' END,
      p_user_id,
      p_user_id,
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
    p_user_id,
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

REVOKE ALL ON FUNCTION public.create_wallet_utang(UUID, UUID, TEXT, TEXT, NUMERIC, DATE, DATE, BOOLEAN, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_wallet_utang(UUID, UUID, TEXT, TEXT, NUMERIC, DATE, DATE, BOOLEAN, UUID, TEXT) TO service_role;

-- ============================================================================
-- 9. RECORD UTANG PAYMENT RPC (ATOMIC PARTIAL / FULL REPAYMENT)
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
      p_user_id,
      v_tx_type,
      v_amount,
      p_account_id,
      v_cat,
      v_desc,
      NOW(),
      NOW(),
      CASE WHEN v_tx_type = 'expense_personal' THEN 'personal' ELSE 'business' END,
      p_user_id,
      p_user_id,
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

REVOKE ALL ON FUNCTION public.record_utang_payment(UUID, UUID, UUID, NUMERIC, BOOLEAN, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_utang_payment(UUID, UUID, UUID, NUMERIC, BOOLEAN, UUID, TEXT) TO service_role;
