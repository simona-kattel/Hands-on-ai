-- Versioned editable course drafts. Published student records remain in the
-- existing courses/modules/module_pages/quiz_questions tables.
create table if not exists public.course_drafts (
  course_id uuid primary key references public.courses(id) on delete restrict,
  content jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.course_drafts enable row level security;
revoke all on public.course_drafts from anon, authenticated;
grant select, insert, update, delete on public.course_drafts to service_role;

-- Editor helpers use the existing admin APIs with server-side role checks.
-- Existing course records are retained; no course or student data is deleted.
