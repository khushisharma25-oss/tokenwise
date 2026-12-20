-- Stage 5: Backend & Lead Capture
-- Creates:
--   1. public.leads            (lead capture records, strictly protected by RLS)
--   2. public.llm_daily_usage  (atomic daily UTC spend tracking for $5/day LLM hard cap)
--   3. public.reserve_llm_budget / public.settle_llm_budget RPC functions
--
-- Security model:
--   - All reads and writes go through a trusted server-side endpoint using the
--     Supabase service_role key (never exposed in browser code).
--   - Anonymous (anon) and authenticated client roles have NO SELECT, INSERT,
--     UPDATE, or DELETE privileges on either table.
--   - Row Level Security (RLS) is enabled on both tables with deny-all default
--     behavior for public client keys as defense-in-depth.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Leads Table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  company_name TEXT NULL,
  job_role TEXT NULL,
  monthly_llm_spend_band TEXT NULL,
  report_url TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT leads_email_not_empty CHECK (char_length(btrim(email)) > 0),
  CONSTRAINT leads_email_max_length CHECK (char_length(email) <= 254),
  CONSTRAINT leads_email_format CHECK (email ~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$'),
  CONSTRAINT leads_email_normalized CHECK (email = lower(btrim(email))),

  CONSTRAINT leads_company_name_max_length CHECK (
    company_name IS NULL OR char_length(company_name) <= 120
  ),
  CONSTRAINT leads_job_role_max_length CHECK (
    job_role IS NULL OR char_length(job_role) <= 120
  ),
  CONSTRAINT leads_spend_band_allowed CHECK (
    monthly_llm_spend_band IS NULL OR monthly_llm_spend_band IN (
      'under_500',
      '500_2500',
      '2500_10000',
      '10000_50000',
      'over_50000',
      'not_sure'
    )
  ),
  CONSTRAINT leads_report_url_max_length CHECK (
    report_url IS NULL OR char_length(report_url) <= 500
  ),
  CONSTRAINT leads_report_url_safe CHECK (
    report_url IS NULL OR report_url ~* '^(https?://|/[^/])'
  )
);

-- Prevent duplicate lead submissions for the same email (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS leads_email_unique_idx
  ON public.leads (lower(email));

CREATE INDEX IF NOT EXISTS leads_created_at_idx
  ON public.leads (created_at DESC);

-- Enable Row Level Security (default-deny for anon & authenticated)
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads FORCE ROW LEVEL SECURITY;

-- Remove all table privileges from client-facing roles (defense-in-depth alongside RLS)
REVOKE ALL ON TABLE public.leads FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.leads TO service_role;

-- Explicit policies documenting deny-all posture for visitors.
-- (In Postgres, omitting permissive policies already denies access when RLS is enabled;
--  these restrictive policies ensure even future accidental permissive rules cannot leak rows.)
DROP POLICY IF EXISTS "leads_deny_anon_select" ON public.leads;
CREATE POLICY "leads_deny_anon_select"
  ON public.leads
  AS RESTRICTIVE
  FOR SELECT
  TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "leads_deny_anon_insert" ON public.leads;
CREATE POLICY "leads_deny_anon_insert"
  ON public.leads
  AS RESTRICTIVE
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "leads_deny_anon_update" ON public.leads;
CREATE POLICY "leads_deny_anon_update"
  ON public.leads
  AS RESTRICTIVE
  FOR UPDATE
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "leads_deny_anon_delete" ON public.leads;
CREATE POLICY "leads_deny_anon_delete"
  ON public.leads
  AS RESTRICTIVE
  FOR DELETE
  TO anon, authenticated
  USING (false);

-- ---------------------------------------------------------------------------
-- 2. Daily LLM Spend Protection Table ($5.00 USD hard daily cap)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.llm_daily_usage (
  usage_date DATE PRIMARY KEY,
  reserved_usd NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (reserved_usd >= 0),
  spent_usd NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (spent_usd >= 0),
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.llm_daily_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.llm_daily_usage FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.llm_daily_usage FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.llm_daily_usage TO service_role;

-- Atomically reserve estimated worst-case spend before invoking an LLM provider API.
-- Enforces a hard $5.00 USD ceiling inside the database regardless of caller input.
CREATE OR REPLACE FUNCTION public.reserve_llm_budget(
  p_usage_date DATE,
  p_estimated_cost_usd NUMERIC,
  p_daily_limit_usd NUMERIC DEFAULT 5.0
)
RETURNS TABLE (
  allowed BOOLEAN,
  effective_limit_usd NUMERIC,
  total_committed_usd NUMERIC,
  remaining_usd NUMERIC,
  request_count INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hard_cap CONSTANT NUMERIC := 5.0;
  v_limit NUMERIC;
  v_row public.llm_daily_usage%ROWTYPE;
BEGIN
  -- Never allow caller to raise daily limit above $5.00 USD
  v_limit := LEAST(GREATEST(COALESCE(p_daily_limit_usd, v_hard_cap), 0), v_hard_cap);

  IF p_estimated_cost_usd IS NULL OR p_estimated_cost_usd < 0 THEN
    RAISE EXCEPTION 'Estimated cost must be a non-negative number';
  END IF;

  INSERT INTO public.llm_daily_usage (usage_date, reserved_usd, spent_usd, request_count, updated_at)
  VALUES (p_usage_date, 0, 0, 0, now())
  ON CONFLICT (usage_date) DO NOTHING;

  -- Row-level lock prevents concurrent requests from exceeding the daily cap
  SELECT * INTO v_row
  FROM public.llm_daily_usage
  WHERE usage_date = p_usage_date
  FOR UPDATE;

  IF (v_row.reserved_usd + v_row.spent_usd + p_estimated_cost_usd) > v_limit THEN
    RETURN QUERY SELECT
      false,
      v_limit,
      (v_row.reserved_usd + v_row.spent_usd),
      GREATEST(v_limit - (v_row.reserved_usd + v_row.spent_usd), 0),
      v_row.request_count;
    RETURN;
  END IF;

  UPDATE public.llm_daily_usage
  SET
    reserved_usd = v_row.reserved_usd + p_estimated_cost_usd,
    request_count = v_row.request_count + 1,
    updated_at = now()
  WHERE usage_date = p_usage_date
  RETURNING * INTO v_row;

  RETURN QUERY SELECT
    true,
    v_limit,
    (v_row.reserved_usd + v_row.spent_usd),
    GREATEST(v_limit - (v_row.reserved_usd + v_row.spent_usd), 0),
    v_row.request_count;
END;
$$;

-- Settle a prior reservation to the actual provider cost (or 0 if the call failed before billing).
CREATE OR REPLACE FUNCTION public.settle_llm_budget(
  p_usage_date DATE,
  p_reserved_cost_usd NUMERIC,
  p_actual_cost_usd NUMERIC
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.llm_daily_usage
  SET
    reserved_usd = GREATEST(reserved_usd - GREATEST(COALESCE(p_reserved_cost_usd, 0), 0), 0),
    spent_usd = spent_usd + GREATEST(COALESCE(p_actual_cost_usd, 0), 0),
    updated_at = now()
  WHERE usage_date = p_usage_date;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_llm_budget(DATE, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.settle_llm_budget(DATE, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_llm_budget(DATE, NUMERIC, NUMERIC) TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_llm_budget(DATE, NUMERIC, NUMERIC) TO service_role;
