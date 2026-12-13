create table if not exists public.course_ratings (
  course_id uuid not null references public.courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (course_id, user_id)
);

alter table public.course_ratings enable row level security;
revoke all on public.course_ratings from anon, authenticated;
grant select, insert, update, delete on public.course_ratings to service_role;