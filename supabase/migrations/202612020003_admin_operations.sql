-- Additive Phase 2 operations for school workshops, payments, and secure access codes.
-- Apply only after reviewing against the linked project's current schema.
create extension if not exists pgcrypto;

create type public.workshop_state as enum ('SCHEDULED','COMPLETED','CANCELLED');
create type public.payment_state as enum ('PENDING','PAID','PARTIALLY_PAID','REFUNDED','CANCELLED');
create type public.code_state as enum ('UNUSED','REDEEMED','REVOKED');

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check(char_length(name) between 2 and 180),
  address text not null default '', city_district text not null default '',
  contact_name text, contact_phone text, contact_email text,
  internal_notes text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index schools_name_idx on public.schools(name);

create table public.school_workshops (
  id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id),
  booking_id uuid references public.booking_requests(id) on delete set null,
  course_id uuid references public.courses(id), workshop_type text not null check(workshop_type in ('1-Day','3-Day')),
  scheduled_date date, status public.workshop_state not null default 'SCHEDULED',
  student_count integer not null default 0 check(student_count between 0 and 10000),
  school_feedback text not null default '', internal_notes text not null default '',
  created_by uuid references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index school_workshops_school_date_idx on public.school_workshops(school_id,scheduled_date desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(), school_id uuid references public.schools(id),
  booking_id uuid references public.booking_requests(id) on delete set null,
  enrollment_id uuid references public.enrollments(id) on delete set null,
  workshop_id uuid references public.school_workshops(id) on delete set null,
  course_type text not null check(course_type in ('1-Day','3-Day')),
  amount numeric(12,2) not null check(amount >= 0), payment_date date,
  payment_method text not null default 'MANUAL', status public.payment_state not null default 'PENDING',
  reference_number text, internal_notes text not null default '', created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create index payments_date_idx on public.payments(payment_date desc);
create index payments_school_idx on public.payments(school_id);

create table public.course_access_codes (
  id uuid primary key default gen_random_uuid(), batch_id uuid not null,
  course_id uuid not null references public.courses(id), day_number smallint not null check(day_number between 1 and 3),
  code_hash text not null unique, code_hint text not null, status public.code_state not null default 'UNUSED',
  expires_at timestamptz, redeemed_by uuid references auth.users(id), enrollment_id uuid references public.enrollments(id),
  redeemed_at timestamptz, created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create index access_codes_batch_idx on public.course_access_codes(batch_id);
create index access_codes_status_idx on public.course_access_codes(status,created_at desc);

alter table public.schools enable row level security;
alter table public.school_workshops enable row level security;
alter table public.payments enable row level security;
alter table public.course_access_codes enable row level security;
create policy "admins manage schools" on public.schools for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "admins manage workshops" on public.school_workshops for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "admins manage payments" on public.payments for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "admins manage access codes" on public.course_access_codes for all to authenticated using(public.is_admin()) with check(public.is_admin());

revoke all on public.schools,public.school_workshops,public.payments,public.course_access_codes from anon,authenticated;
grant select,insert,update,delete on public.schools,public.school_workshops,public.payments,public.course_access_codes to authenticated;
grant all on public.schools,public.school_workshops,public.payments,public.course_access_codes to service_role;

-- Store only SHA-256 digests. The supplied plaintext codes are shown once by the API.
create or replace function public.redeem_course_access_code(p_student_id uuid,p_code_hash text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_code public.course_access_codes%rowtype; v_enrollment public.enrollments%rowtype; v_duration integer;
begin
  select * into v_code from public.course_access_codes where code_hash=p_code_hash for update;
  if not found or v_code.status<>'UNUSED' or (v_code.expires_at is not null and v_code.expires_at<=now()) then
    raise exception 'Code is invalid, expired, or already used';
  end if;
  select duration_days into v_duration from public.courses where id=v_code.course_id;
  if v_duration is null or v_code.day_number>v_duration then raise exception 'Code does not match a supported course day'; end if;
  select * into v_enrollment from public.enrollments where student_id=p_student_id and course_id=v_code.course_id and enrollment_status in ('ACTIVE','COMPLETED') limit 1;
  if not found then
    insert into public.enrollments(student_id,course_id,enrollment_status) values(p_student_id,v_code.course_id,'ACTIVE') returning * into v_enrollment;
  end if;
  if v_code.day_number>1 and not exists(
    select 1 from public.modules m join public.student_module_progress p on p.module_id=m.id and p.enrollment_id=v_enrollment.id
    where m.course_id=v_code.course_id and m.module_order=v_code.day_number-1 and p.is_completed
  ) then raise exception 'Complete the previous course day before redeeming this code'; end if;
  update public.course_access_codes set status='REDEEMED',redeemed_by=p_student_id,enrollment_id=v_enrollment.id,redeemed_at=now() where id=v_code.id;
  return jsonb_build_object('enrollment_id',v_enrollment.id,'course_id',v_code.course_id,'day_number',v_code.day_number);
end $$;
revoke all on function public.redeem_course_access_code(uuid,text) from public,anon,authenticated;
grant execute on function public.redeem_course_access_code(uuid,text) to service_role;
