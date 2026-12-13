alter table public.courses
  add column if not exists thumbnail_path text,
  add column if not exists category text not null default 'AI & Technology',
  add column if not exists level text not null default 'Beginner',
  add column if not exists target_audience text not null default 'Students',
  add column if not exists price_npr integer,
  add column if not exists compare_at_price_npr integer,
  add column if not exists learning_outcomes jsonb not null default '[]'::jsonb,
  add column if not exists includes jsonb not null default '[]'::jsonb,
  add column if not exists prerequisites text not null default '';

alter table public.courses
  add constraint courses_price_nonnegative check (price_npr is null or price_npr >= 0),
  add constraint courses_compare_price_nonnegative check (compare_at_price_npr is null or compare_at_price_npr >= 0);

comment on column public.courses.thumbnail_path is 'Private course-assets bucket path; public listings receive short-lived signed URLs.';
comment on column public.courses.learning_outcomes is 'Ordered list of learner outcomes shown in the course marketplace.';
