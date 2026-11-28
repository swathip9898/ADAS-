-- ADAS Excellence Awards – Jury Evaluation Portal
-- Production PostgreSQL / Supabase Schema with Row Level Security (RLS) and Audit Trail

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users (linked to auth.users in Supabase)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'jury')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Jury Members
CREATE TABLE IF NOT EXISTS public.jury_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  organization TEXT NOT NULL DEFAULT '',
  designation TEXT NOT NULL DEFAULT '',
  expertise TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Award Tracks
CREATE TABLE IF NOT EXISTS public.award_tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- 4. Award Categories
CREATE TABLE IF NOT EXISTS public.award_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  track_id UUID NOT NULL REFERENCES public.award_tracks(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  block_key TEXT NOT NULL,
  question_prefix TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (track_id, name)
);

-- 5. Nominees
CREATE TABLE IF NOT EXISTS public.nominees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL UNIQUE,
  nomination_reference_id TEXT NOT NULL,
  track_id UUID NOT NULL REFERENCES public.award_tracks(id),
  category_id UUID NOT NULL REFERENCES public.award_categories(id),
  company_name TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  contact_number TEXT NOT NULL DEFAULT '',
  designation TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  submitted_at TEXT NOT NULL DEFAULT '',
  last_updated_at TEXT NOT NULL DEFAULT '',
  fillout_status TEXT NOT NULL DEFAULT '',
  fillout_url TEXT NOT NULL DEFAULT '',
  network_id TEXT NOT NULL DEFAULT '',
  raw_csv_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Nomination Questions
CREATE TABLE IF NOT EXISTS public.nomination_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.award_categories(id) ON DELETE CASCADE,
  question_code TEXT NOT NULL,
  question_title TEXT NOT NULL,
  question_prompt TEXT NOT NULL,
  evidence_guidance TEXT NOT NULL DEFAULT '',
  raw_header TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (category_id, question_code)
);

-- 7. Nomination Answers
CREATE TABLE IF NOT EXISTS public.nomination_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nominee_id UUID NOT NULL REFERENCES public.nominees(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.nomination_questions(id) ON DELETE CASCADE,
  answer_text TEXT NOT NULL DEFAULT '',
  UNIQUE (nominee_id, question_id)
);

-- 8. Evidence Attachments
CREATE TABLE IF NOT EXISTS public.evidence_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nominee_id UUID NOT NULL REFERENCES public.nominees(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_type TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- 9. Jury Category Assignments
CREATE TABLE IF NOT EXISTS public.jury_category_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jury_member_id UUID NOT NULL REFERENCES public.jury_members(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.award_categories(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (jury_member_id, category_id)
);

-- 10. Evaluation Criteria (Configurable by Admin per category)
CREATE TABLE IF NOT EXISTS public.evaluation_criteria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.award_categories(id) ON DELETE CASCADE,
  criterion_number INTEGER NOT NULL CHECK (criterion_number BETWEEN 1 AND 6),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  max_score INTEGER NOT NULL DEFAULT 5,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (category_id, criterion_number)
);

-- 11. Jury Evaluations
CREATE TABLE IF NOT EXISTS public.jury_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nominee_id UUID NOT NULL REFERENCES public.nominees(id) ON DELETE CASCADE,
  jury_member_id UUID NOT NULL REFERENCES public.jury_members(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
  total_score NUMERIC(5,2),
  average_score NUMERIC(4,2),
  overall_comment TEXT NOT NULL DEFAULT '',
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  reopened_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (nominee_id, jury_member_id)
);

-- 12. Jury Evaluation Scores (Per-Question 1-5 Ratings)
CREATE TABLE IF NOT EXISTS public.jury_evaluation_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_id UUID NOT NULL REFERENCES public.jury_evaluations(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.nomination_questions(id) ON DELETE CASCADE,
  score INTEGER CHECK (score BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  UNIQUE (evaluation_id, question_id)
);

-- 13. Evaluation Comments & Audit Trail
CREATE TABLE IF NOT EXISTS public.evaluation_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_id UUID NOT NULL REFERENCES public.jury_evaluations(id) ON DELETE CASCADE,
  author_user_id UUID NOT NULL REFERENCES public.users(id),
  comment_text TEXT NOT NULL,
  comment_type TEXT NOT NULL DEFAULT 'overall',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES public.users(id),
  actor_email TEXT NOT NULL DEFAULT '',
  actor_role TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helper functions for RLS
CREATE OR REPLACE FUNCTION public.current_app_user_id() RETURNS UUID AS $$
  SELECT id FROM public.users WHERE auth_user_id = auth.uid() AND is_active = TRUE LIMIT 1;
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE auth_user_id = auth.uid() AND role = 'admin' AND is_active = TRUE
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.current_jury_member_id() RETURNS UUID AS $$
  SELECT jm.id FROM public.jury_members jm
  JOIN public.users u ON u.id = jm.user_id
  WHERE u.auth_user_id = auth.uid() AND u.is_active = TRUE
  LIMIT 1;
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- Enable RLS on all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jury_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.award_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.award_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nominees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nomination_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nomination_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jury_category_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluation_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jury_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jury_evaluation_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluation_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Policies: Admin full access; Jury strictly scoped to assigned categories & own evaluations
CREATE POLICY "admin_all_users" ON public.users FOR ALL USING (public.is_admin());
CREATE POLICY "self_read_user" ON public.users FOR SELECT USING (auth_user_id = auth.uid());

CREATE POLICY "admin_all_jury" ON public.jury_members FOR ALL USING (public.is_admin());
CREATE POLICY "self_read_jury" ON public.jury_members FOR SELECT USING (user_id = public.current_app_user_id());

CREATE POLICY "authenticated_read_tracks" ON public.award_tracks FOR SELECT USING (public.current_app_user_id() IS NOT NULL);
CREATE POLICY "admin_write_tracks" ON public.award_tracks FOR ALL USING (public.is_admin());

CREATE POLICY "admin_all_categories" ON public.award_categories FOR ALL USING (public.is_admin());
CREATE POLICY "jury_assigned_categories" ON public.award_categories FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.jury_category_assignments jca
    WHERE jca.category_id = award_categories.id
      AND jca.jury_member_id = public.current_jury_member_id()
  )
);

CREATE POLICY "admin_all_nominees" ON public.nominees FOR ALL USING (public.is_admin());
CREATE POLICY "jury_assigned_nominees" ON public.nominees FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.jury_category_assignments jca
    WHERE jca.category_id = nominees.category_id
      AND jca.jury_member_id = public.current_jury_member_id()
  )
);

CREATE POLICY "admin_all_questions" ON public.nomination_questions FOR ALL USING (public.is_admin());
CREATE POLICY "jury_assigned_questions" ON public.nomination_questions FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.jury_category_assignments jca
    WHERE jca.category_id = nomination_questions.category_id
      AND jca.jury_member_id = public.current_jury_member_id()
  )
);

CREATE POLICY "admin_all_answers" ON public.nomination_answers FOR ALL USING (public.is_admin());
CREATE POLICY "jury_assigned_answers" ON public.nomination_answers FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.nominees n
    JOIN public.jury_category_assignments jca ON jca.category_id = n.category_id
    WHERE n.id = nomination_answers.nominee_id
      AND jca.jury_member_id = public.current_jury_member_id()
  )
);

CREATE POLICY "admin_all_evidence" ON public.evidence_attachments FOR ALL USING (public.is_admin());
CREATE POLICY "jury_assigned_evidence" ON public.evidence_attachments FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.nominees n
    JOIN public.jury_category_assignments jca ON jca.category_id = n.category_id
    WHERE n.id = evidence_attachments.nominee_id
      AND jca.jury_member_id = public.current_jury_member_id()
  )
);

CREATE POLICY "admin_all_assignments" ON public.jury_category_assignments FOR ALL USING (public.is_admin());
CREATE POLICY "jury_own_assignments" ON public.jury_category_assignments FOR SELECT USING (
  jury_member_id = public.current_jury_member_id()
);

CREATE POLICY "admin_all_criteria" ON public.evaluation_criteria FOR ALL USING (public.is_admin());
CREATE POLICY "jury_assigned_criteria" ON public.evaluation_criteria FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.jury_category_assignments jca
    WHERE jca.category_id = evaluation_criteria.category_id
      AND jca.jury_member_id = public.current_jury_member_id()
  )
);

CREATE POLICY "admin_all_evaluations" ON public.jury_evaluations FOR ALL USING (public.is_admin());
CREATE POLICY "jury_own_evaluations_select" ON public.jury_evaluations FOR SELECT USING (
  jury_member_id = public.current_jury_member_id()
);
CREATE POLICY "jury_own_evaluations_insert" ON public.jury_evaluations FOR INSERT WITH CHECK (
  jury_member_id = public.current_jury_member_id()
);
CREATE POLICY "jury_own_evaluations_update" ON public.jury_evaluations FOR UPDATE USING (
  jury_member_id = public.current_jury_member_id() AND is_locked = FALSE
);

CREATE POLICY "admin_all_scores" ON public.jury_evaluation_scores FOR ALL USING (public.is_admin());
CREATE POLICY "jury_own_scores" ON public.jury_evaluation_scores FOR ALL USING (
  EXISTS (
    SELECT 1 FROM public.jury_evaluations je
    WHERE je.id = jury_evaluation_scores.evaluation_id
      AND je.jury_member_id = public.current_jury_member_id()
  )
);

CREATE POLICY "admin_all_comments" ON public.evaluation_comments FOR ALL USING (public.is_admin());
CREATE POLICY "jury_own_comments" ON public.evaluation_comments FOR ALL USING (
  EXISTS (
    SELECT 1 FROM public.jury_evaluations je
    WHERE je.id = evaluation_comments.evaluation_id
      AND je.jury_member_id = public.current_jury_member_id()
  )
);

CREATE POLICY "admin_read_audit" ON public.audit_logs FOR SELECT USING (public.is_admin());
CREATE POLICY "authenticated_insert_audit" ON public.audit_logs FOR INSERT WITH CHECK (
  public.current_app_user_id() IS NOT NULL
);
