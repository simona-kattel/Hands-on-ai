alter table public.courses
  add column if not exists payment_qr_path text,
  add column if not exists online_terms text not null default '';

alter table public.online_course_requests
  add column if not exists accepted_terms_at timestamptz,
  add column if not exists payment_reference text;

comment on column public.courses.payment_qr_path is 'Private course-assets bucket path for the course payment QR.';
comment on column public.courses.online_terms is 'Course-specific terms shown before online enrollment approval requests.';
