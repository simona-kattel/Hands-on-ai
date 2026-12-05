-- Extend the existing registered-student module progress records so the
-- shared course renderer can preserve its activity answers and position.
alter table public.student_module_progress
  add column if not exists responses jsonb not null default '{}'::jsonb,
  add column if not exists state jsonb not null default '{}'::jsonb;
