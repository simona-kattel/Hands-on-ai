alter table public.courses
  add column if not exists available_online boolean not null default true,
  add column if not exists available_physical boolean not null default true;

comment on column public.courses.available_online is 'Show this course in the online course catalog and allow online checkout.';
comment on column public.courses.available_physical is 'Allow this course to be assigned to live physical workshop access codes.';
