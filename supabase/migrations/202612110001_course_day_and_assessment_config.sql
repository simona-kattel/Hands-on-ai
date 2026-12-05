-- Additive course structure fields for explicit day grouping and configurable
-- assessment rules. Existing course/module IDs and learner records are kept.
alter table public.modules
  add column if not exists day_number smallint;

alter table public.modules
  drop constraint if exists modules_day_number_check;

alter table public.modules
  add constraint modules_day_number_check
  check (day_number is null or day_number between 1 and 3);

alter table public.courses
  add column if not exists assessment_config jsonb not null
  default '{"passingPercentage":60,"instructions":""}'::jsonb;

comment on column public.modules.day_number is
  'Explicit course day grouping; null retains legacy ordering behavior until content is migrated.';

comment on column public.courses.assessment_config is
  'Flexible assessment settings, including passingPercentage and student-facing instructions.';
