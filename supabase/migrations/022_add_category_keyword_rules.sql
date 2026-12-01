-- Migration 022: Add Category Keyword Rules for Zero-AI Bulk Transaction Itemizer
-- Description: Stores per-organization keyword -> category mapping rules with org-scoped RLS.

CREATE TABLE IF NOT EXISTS public.category_keyword_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    keyword TEXT NOT NULL,
    category_name TEXT NOT NULL,
    tx_type TEXT NOT NULL DEFAULT 'expense' CHECK (tx_type IN ('income', 'expense')),
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, tx_type, keyword)
);

CREATE INDEX IF NOT EXISTS idx_category_keyword_rules_org
    ON public.category_keyword_rules(organization_id);

ALTER TABLE public.category_keyword_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view category keyword rules for their organizations" ON public.category_keyword_rules;
CREATE POLICY "Users can view category keyword rules for their organizations"
    ON public.category_keyword_rules
    FOR SELECT
    USING (
        public.fn_is_org_member(organization_id)
    );

DROP POLICY IF EXISTS "Admins and owners can insert category keyword rules" ON public.category_keyword_rules;
CREATE POLICY "Admins and owners can insert category keyword rules"
    ON public.category_keyword_rules
    FOR INSERT
    WITH CHECK (
        public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']::text[])
    );

DROP POLICY IF EXISTS "Admins and owners can update category keyword rules" ON public.category_keyword_rules;
CREATE POLICY "Admins and owners can update category keyword rules"
    ON public.category_keyword_rules
    FOR UPDATE
    USING (
        public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']::text[])
    )
    WITH CHECK (
        public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']::text[])
    );

DROP POLICY IF EXISTS "Admins and owners can delete category keyword rules" ON public.category_keyword_rules;
CREATE POLICY "Admins and owners can delete category keyword rules"
    ON public.category_keyword_rules
    FOR DELETE
    USING (
        public.fn_has_org_role(organization_id, ARRAY['owner', 'admin']::text[])
    );
