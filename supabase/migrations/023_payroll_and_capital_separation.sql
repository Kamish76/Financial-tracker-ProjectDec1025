-- Migration 023: Capital Separation, Dedicated Payroll Ledger & Monthly Salary Accruals
-- Description:
--   1. Adds explicit `is_capital` flag on `transactions` so partner capital purchases
--      preserve itemized categories (e.g., Filament, Equipment) while being excluded
--      from reimbursable member debt and operating expenses.
--   2. Adds `salary_schedules` (toggleable monthly salary accrual schedules per member).
--   3. Adds `salary_ledger` (unified idempotent accrual & payout audit trail; deleting a
--      payout transaction cascades cleanly to restore accrued reserve balance).
--   4. Updates `get_organization_financial_totals` and `process_member_refund` to honor `is_capital`.
--   5. Adds atomic RPCs `process_due_salary_accruals` and `record_salary_payout`.

-- ============================================================================
-- 1. EXPLICIT CAPITAL FLAG ON TRANSACTIONS
-- ============================================================================

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS is_capital BOOLEAN NOT NULL DEFAULT false;

UPDATE public.transactions
SET is_capital = true
WHERE is_capital = false
  AND TRIM(LOWER(COALESCE(category, ''))) = 'capital';

CREATE INDEX IF NOT EXISTS idx_transactions_org_capital
  ON public.transactions(organization_id, funded_by_user_id)
  WHERE is_capital = true;

-- ============================================================================
-- 2. SALARY SCHEDULES TABLE (TOGGLEABLE MONTHLY ACCRUALS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.salary_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  member_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  monthly_amount NUMERIC(12, 2) NOT NULL CHECK (monthly_amount > 0),
  pay_day SMALLINT NOT NULL DEFAULT 1 CHECK (pay_day BETWEEN 1 AND 28),
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_accrued_month TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_salary_schedule_org_member UNIQUE (organization_id, member_user_id)
);

CREATE INDEX IF NOT EXISTS idx_salary_schedules_active
  ON public.salary_schedules(organization_id, is_active)
  WHERE is_active = true;

ALTER TABLE public.salary_schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members can view salary schedules" ON public.salary_schedules;
CREATE POLICY "Org members can view salary schedules" ON public.salary_schedules
  FOR SELECT
  TO authenticated
  USING (public.fn_is_org_member(organization_id));

DROP POLICY IF EXISTS "Org admins can manage salary schedules" ON public.salary_schedules;
CREATE POLICY "Org admins can manage salary schedules" ON public.salary_schedules
  FOR ALL
  TO authenticated
  USING (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']));

REVOKE ALL ON TABLE public.salary_schedules FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.salary_schedules TO authenticated;
GRANT ALL ON TABLE public.salary_schedules TO service_role;

-- ============================================================================
-- 3. SALARY LEDGER TABLE (ACCRUALS & PAYOUTS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.salary_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('accrual', 'payout')),
  recipient_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  recipient_name TEXT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  period_month TEXT,
  schedule_id UUID REFERENCES public.salary_schedules(id) ON DELETE SET NULL,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE CASCADE,
  applies_to_accrual BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_salary_ledger_recipient CHECK (
    recipient_user_id IS NOT NULL OR NULLIF(TRIM(COALESCE(recipient_name, '')), '') IS NOT NULL
  )
);

-- Guarantees idempotent monthly accrual per schedule
CREATE UNIQUE INDEX IF NOT EXISTS idx_salary_ledger_unique_schedule_month
  ON public.salary_ledger(schedule_id, period_month)
  WHERE entry_type = 'accrual' AND schedule_id IS NOT NULL AND period_month IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_salary_ledger_org_recipient
  ON public.salary_ledger(organization_id, recipient_user_id, entry_type);

CREATE INDEX IF NOT EXISTS idx_salary_ledger_tx
  ON public.salary_ledger(transaction_id)
  WHERE transaction_id IS NOT NULL;

ALTER TABLE public.salary_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members can view salary ledger" ON public.salary_ledger;
CREATE POLICY "Org members can view salary ledger" ON public.salary_ledger
  FOR SELECT
  TO authenticated
  USING (public.fn_is_org_member(organization_id));

DROP POLICY IF EXISTS "Org admins can manage salary ledger" ON public.salary_ledger;
CREATE POLICY "Org admins can manage salary ledger" ON public.salary_ledger
  FOR ALL
  TO authenticated
  USING (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']));

REVOKE ALL ON TABLE public.salary_ledger FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.salary_ledger TO authenticated;
GRANT ALL ON TABLE public.salary_ledger TO service_role;

-- ============================================================================
-- 4. UPDATE ORGANIZATION FINANCIAL TOTALS RPC TO HONOR `is_capital`
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_organization_financial_totals(p_org_id UUID)
RETURNS TABLE (
  total_income NUMERIC,
  total_expenses_business NUMERIC,
  total_expenses_personal NUMERIC,
  expenses_capital NUMERIC,
  total_refund_withdrawals NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS total_income,
    COALESCE(SUM(CASE WHEN t.type = 'expense_business' THEN t.amount ELSE 0 END), 0) AS total_expenses_business,
    COALESCE(SUM(CASE WHEN t.type = 'expense_personal' THEN t.amount ELSE 0 END), 0) AS total_expenses_personal,
    COALESCE(SUM(CASE
      WHEN COALESCE(t.is_capital, false) = true
        OR TRIM(LOWER(COALESCE(t.category, tc.normalized_name, ''))) = 'capital'
      THEN t.amount ELSE 0 END), 0) AS expenses_capital,
    COALESCE(SUM(CASE
      WHEN t.type = 'held_return'
        AND TRIM(LOWER(COALESCE(t.category, tc.normalized_name, ''))) = 'refund'
      THEN t.amount ELSE 0 END), 0) AS total_refund_withdrawals
  FROM public.transactions t
  LEFT JOIN public.transaction_categories tc ON tc.id = t.category_id
  WHERE t.organization_id = p_org_id;
$$;

REVOKE ALL ON FUNCTION public.get_organization_financial_totals(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_organization_financial_totals(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_organization_financial_totals(UUID) TO authenticated, service_role;

-- ============================================================================
-- 5. UPDATE MEMBER REFUND RPC TO PROTECT CAPITAL SHARES
-- ============================================================================

CREATE OR REPLACE FUNCTION public.process_member_refund(
  p_org_id UUID,
  p_user_id UUID,
  p_amount NUMERIC,
  p_description TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contributed NUMERIC := 0;
  v_reimbursed NUMERIC := 0;
  v_outstanding NUMERIC := 0;
  v_reimbursement_id UUID;
  v_tx_id UUID;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT (
    EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org_id AND owner_id = auth.uid()) OR
    EXISTS (
      SELECT 1 FROM public.organization_members
      WHERE organization_id = p_org_id
        AND user_id = auth.uid()
        AND role IN ('owner', 'admin')
        AND is_active = true
    )
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions to issue refund');
  END IF;

  IF p_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Refund amount must be greater than zero');
  END IF;

  PERFORM 1 FROM public.organizations WHERE id = p_org_id FOR UPDATE;
  PERFORM 1 FROM public.profiles WHERE id = p_user_id FOR UPDATE;

  -- Only non-capital personal expenses are reimbursable; partner capital shares are protected
  SELECT COALESCE(SUM(amount), 0) INTO v_contributed
  FROM public.transactions
  WHERE organization_id = p_org_id
    AND funded_by_user_id = p_user_id
    AND funded_by_type = 'personal'
    AND type = 'expense_personal'
    AND COALESCE(is_capital, false) = false
    AND TRIM(LOWER(COALESCE(category, ''))) <> 'capital';

  SELECT COALESCE(SUM(amount), 0) INTO v_reimbursed
  FROM public.reimbursement_requests
  WHERE organization_id = p_org_id
    AND from_user_id = p_user_id
    AND status = 'paid';

  v_outstanding := GREATEST(v_contributed - v_reimbursed, 0);

  IF p_amount > v_outstanding THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Amount exceeds outstanding reimbursable balance (partner capital cannot be refunded here)'
    );
  END IF;

  INSERT INTO public.reimbursement_requests (
    organization_id, from_user_id, amount, status, approval_required, notes
  ) VALUES (
    p_org_id, p_user_id, p_amount, 'paid', false, p_description
  ) RETURNING id INTO v_reimbursement_id;

  INSERT INTO public.transactions (
    organization_id, user_id, type, amount, description, category,
    occurred_at, funded_by_type, funded_by_user_id, updated_by_user_id, is_initial
  ) VALUES (
    p_org_id, p_user_id, 'held_return', p_amount,
    COALESCE(p_description, 'Refund withdrawal'), 'Refund',
    NOW(), 'business', p_user_id, p_user_id, false
  ) RETURNING id INTO v_tx_id;

  RETURN jsonb_build_object(
    'success', true,
    'reimbursement_id', v_reimbursement_id,
    'transaction_id', v_tx_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_member_refund(UUID, UUID, NUMERIC, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.process_member_refund(UUID, UUID, NUMERIC, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.process_member_refund(UUID, UUID, NUMERIC, TEXT) TO authenticated, service_role;

-- ============================================================================
-- 6. IDEMPOTENT MONTHLY SALARY ACCRUAL PROCESSOR
-- ============================================================================

CREATE OR REPLACE FUNCTION public.process_due_salary_accruals(
  p_org_id UUID DEFAULT NULL
)
RETURNS TABLE(accrued_count INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_month TEXT := TO_CHAR(CURRENT_DATE, 'YYYY-MM');
  v_current_day INT := EXTRACT(DAY FROM CURRENT_DATE)::INT;
  v_count INT := 0;
  v_inserted_id UUID;
  r RECORD;
BEGIN
  FOR r IN
    SELECT s.id, s.organization_id, s.member_user_id, s.monthly_amount, s.pay_day
    FROM public.salary_schedules s
    WHERE s.is_active = true
      AND (p_org_id IS NULL OR s.organization_id = p_org_id)
      AND s.pay_day <= v_current_day
      AND (s.last_accrued_month IS NULL OR s.last_accrued_month < v_current_month)
    FOR UPDATE SKIP LOCKED
  LOOP
    v_inserted_id := NULL;

    INSERT INTO public.salary_ledger (
      organization_id,
      entry_type,
      recipient_user_id,
      amount,
      period_month,
      schedule_id,
      applies_to_accrual,
      notes
    ) VALUES (
      r.organization_id,
      'accrual',
      r.member_user_id,
      r.monthly_amount,
      v_current_month,
      r.id,
      false,
      'Monthly scheduled salary accrual (' || v_current_month || ')'
    )
    ON CONFLICT (schedule_id, period_month)
      WHERE entry_type = 'accrual' AND schedule_id IS NOT NULL AND period_month IS NOT NULL
    DO NOTHING
    RETURNING id INTO v_inserted_id;

    UPDATE public.salary_schedules
    SET last_accrued_month = v_current_month,
        updated_at = NOW()
    WHERE id = r.id;

    IF v_inserted_id IS NOT NULL THEN
      v_count := v_count + 1;
    END IF;
  END LOOP;

  RETURN QUERY SELECT v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.process_due_salary_accruals(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.process_due_salary_accruals(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.process_due_salary_accruals(UUID) TO authenticated, service_role;

-- ============================================================================
-- 7. ATOMIC SALARY PAYOUT RPC (MEMBER OR ONE-OFF EXTERNAL HIRE)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.record_salary_payout(
  p_org_id UUID,
  p_actor_user_id UUID,
  p_funded_by_user_id UUID,
  p_recipient_user_id UUID,
  p_recipient_name TEXT,
  p_amount NUMERIC,
  p_occurred_at TIMESTAMPTZ,
  p_category_id UUID,
  p_applies_to_accrual BOOLEAN DEFAULT false,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_name TEXT := NULLIF(TRIM(COALESCE(p_recipient_name, '')), '');
  v_display_recipient TEXT;
  v_description TEXT;
  v_accrued NUMERIC := 0;
  v_paid_against_accrual NUMERIC := 0;
  v_available_accrual NUMERIC := 0;
  v_tx_id UUID;
  v_ledger_id UUID;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT (
    EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org_id AND owner_id = auth.uid()) OR
    EXISTS (
      SELECT 1 FROM public.organization_members
      WHERE organization_id = p_org_id
        AND user_id = auth.uid()
        AND role IN ('owner', 'admin')
        AND is_active = true
    )
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions to record salary');
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Salary amount must be greater than zero');
  END IF;

  IF p_recipient_user_id IS NULL AND v_clean_name IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Select a member or enter a recipient name');
  END IF;

  IF p_applies_to_accrual AND p_recipient_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Accrued salary payouts require an organization member');
  END IF;

  PERFORM 1 FROM public.organizations WHERE id = p_org_id FOR UPDATE;

  IF p_applies_to_accrual THEN
    SELECT
      COALESCE(SUM(CASE WHEN entry_type = 'accrual' THEN amount ELSE 0 END), 0),
      COALESCE(SUM(CASE WHEN entry_type = 'payout' AND applies_to_accrual = true THEN amount ELSE 0 END), 0)
    INTO v_accrued, v_paid_against_accrual
    FROM public.salary_ledger
    WHERE organization_id = p_org_id
      AND recipient_user_id = p_recipient_user_id;

    v_available_accrual := GREATEST(v_accrued - v_paid_against_accrual, 0);

    IF p_amount > v_available_accrual THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'Amount exceeds available accrued salary reserve'
      );
    END IF;
  END IF;

  IF p_recipient_user_id IS NOT NULL THEN
    SELECT COALESCE(NULLIF(TRIM(full_name), ''), v_clean_name, 'Member')
    INTO v_display_recipient
    FROM public.profiles
    WHERE id = p_recipient_user_id;
  ELSE
    v_display_recipient := v_clean_name;
  END IF;

  v_description := CASE
    WHEN NULLIF(TRIM(COALESCE(p_notes, '')), '') IS NOT NULL
      THEN 'Salary: ' || v_display_recipient || ' — ' || TRIM(p_notes)
    ELSE 'Salary: ' || v_display_recipient
  END;

  INSERT INTO public.transactions (
    organization_id,
    user_id,
    type,
    amount,
    description,
    category,
    category_id,
    occurred_at,
    funded_by_type,
    funded_by_user_id,
    updated_by_user_id,
    is_initial,
    is_capital
  ) VALUES (
    p_org_id,
    p_actor_user_id,
    'expense_business',
    p_amount,
    v_description,
    'Salary',
    p_category_id,
    COALESCE(p_occurred_at, NOW()),
    'business',
    p_funded_by_user_id,
    p_actor_user_id,
    false,
    false
  ) RETURNING id INTO v_tx_id;

  INSERT INTO public.salary_ledger (
    organization_id,
    entry_type,
    recipient_user_id,
    recipient_name,
    amount,
    transaction_id,
    applies_to_accrual,
    notes,
    created_by
  ) VALUES (
    p_org_id,
    'payout',
    p_recipient_user_id,
    CASE WHEN p_recipient_user_id IS NULL THEN v_clean_name ELSE NULL END,
    p_amount,
    v_tx_id,
    p_applies_to_accrual,
    NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    p_actor_user_id
  ) RETURNING id INTO v_ledger_id;

  RETURN jsonb_build_object(
    'success', true,
    'transaction_id', v_tx_id,
    'ledger_id', v_ledger_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_salary_payout(UUID, UUID, UUID, UUID, TEXT, NUMERIC, TIMESTAMPTZ, UUID, BOOLEAN, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_salary_payout(UUID, UUID, UUID, UUID, TEXT, NUMERIC, TIMESTAMPTZ, UUID, BOOLEAN, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.record_salary_payout(UUID, UUID, UUID, UUID, TEXT, NUMERIC, TIMESTAMPTZ, UUID, BOOLEAN, TEXT) TO authenticated, service_role;
