-- Extend the existing group system to include workshop guests. Registered
-- student columns and their RLS policies remain intact.
alter table public.course_groups alter column created_by drop not null;
alter table public.course_groups add column if not exists created_by_guest_id uuid references public.guest_students(id);
alter table public.course_groups drop constraint if exists course_groups_creator_identity;
alter table public.course_groups add constraint course_groups_creator_identity check (
  (created_by is not null and created_by_guest_id is null) or
  (created_by is null and created_by_guest_id is not null)
);

alter table public.group_members alter column student_id drop not null;
alter table public.group_members add column if not exists guest_student_id uuid references public.guest_students(id) on delete cascade;
alter table public.group_members drop constraint if exists group_members_identity;
alter table public.group_members add constraint group_members_identity check (
  (student_id is not null and guest_student_id is null) or
  (student_id is null and guest_student_id is not null)
);
create unique index if not exists group_members_guest_unique on public.group_members(group_id,guest_student_id) where guest_student_id is not null;

alter table public.group_submissions alter column submitted_by drop not null;
alter table public.group_submissions add column if not exists submitted_by_guest_id uuid references public.guest_students(id);
alter table public.group_submissions drop constraint if exists group_submissions_submitter_identity;
alter table public.group_submissions add constraint group_submissions_submitter_identity check (
  (submitted_by is not null and submitted_by_guest_id is null) or
  (submitted_by is null and submitted_by_guest_id is not null)
);
