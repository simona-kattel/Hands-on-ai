-- Store guest workshop certificates in the existing certificates table while
-- keeping the existing registered-student identity model intact.
alter table public.certificates alter column student_id drop not null;
alter table public.certificates add column if not exists guest_student_id uuid references public.guest_students(id) on delete cascade;
alter table public.certificates drop constraint if exists certificates_owner_identity;
alter table public.certificates add constraint certificates_owner_identity check (
  (student_id is not null and guest_student_id is null) or
  (student_id is null and guest_student_id is not null)
);
