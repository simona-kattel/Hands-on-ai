-- Guest workshop enrollments already use quiz_attempts and quiz_answers. Allow
-- their attempt to identify the enrollment without inventing a fake auth user.
alter table public.quiz_attempts alter column student_id drop not null;
