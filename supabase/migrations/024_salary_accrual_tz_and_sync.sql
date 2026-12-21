-- Migration 024: Consistent Asia/Manila Date for Salary Accruals & Ledger Amount Sync Trigger
-- Description:
--   1. Updates `process_due_salary_accruals` to evaluate pay_day against Asia/Manila business date
--      (shortcut: default org timezone until an organizations.timezone column is needed).
--   2. Adds an AFTER UPDATE OF amount trigger on `transactions` so editing a salary payout
--      transaction keeps `salary_ledger.amount` in sync even if updated outside app code.

CREATE OR REPLACE FUNCTION public.process_due_salary_accruals(
  p_org_id UUID DEFAULT NULL
)
RETURNS TABLE(accrued_count INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_business_date DATE := (NOW() AT TIME ZONE 'Asia/Manila')::DATE;
  v_current_month TEXT := TO_CHAR(v_business_date, 'YYYY-MM');
  v_current_day INT := EXTRACT(DAY FROM v_business_date)::INT;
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

CREATE OR REPLACE FUNCTION public.sync_salary_ledger_on_tx_amount_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.amount IS DISTINCT FROM OLD.amount AND NEW.amount > 0 THEN
    UPDATE public.salary_ledger
    SET amount = NEW.amount
    WHERE transaction_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_salary_ledger_amount ON public.transactions;
CREATE TRIGGER trg_sync_salary_ledger_amount
  AFTER UPDATE OF amount ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_salary_ledger_on_tx_amount_update();
