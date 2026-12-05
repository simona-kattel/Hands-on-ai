-- Guest workshop participants are scoped to a cohort and normalized email.
-- Existing Auth-backed enrollments and records remain unchanged.
create table public.guest_students (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.workshop_cohorts(id),
  workshop_id uuid not null references public.school_workshops(id),
  school_id uuid not null references public.schools(id),
  normalized_email text not null,
  email text not null,
  full_name text not null,
  phone text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(cohort_id, normalized_email)
);

alter table public.enrollments alter column student_id drop not null;
alter table public.enrollments add column guest_student_id uuid references public.guest_students(id);
alter table public.enrollments add column current_course_day smallint not null default 1 check(current_course_day between 1 and 3);
alter table public.enrollments add constraint enrollments_one_identity check (
  (student_id is not null and guest_student_id is null) or
  (student_id is null and guest_student_id is not null)
);
create unique index guest_enrollment_identity_per_cohort
  on public.enrollments(cohort_id,guest_student_id,course_id) where guest_student_id is not null;

create table public.guest_course_sessions (
  token_hash text primary key,
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  guest_student_id uuid not null references public.guest_students(id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index guest_course_sessions_enrollment_idx on public.guest_course_sessions(enrollment_id);

create table public.guest_code_redemptions (
  code_id uuid not null references public.course_access_codes(id),
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  guest_student_id uuid not null references public.guest_students(id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  primary key(code_id,enrollment_id)
);

create table public.guest_day_completions (
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  day_number smallint not null check(day_number between 1 and 3),
  completed_at timestamptz not null default now(),
  primary key(enrollment_id,day_number)
);

create table public.guest_course_progress (
  enrollment_id uuid primary key references public.enrollments(id) on delete cascade,
  completed_modules integer[] not null default '{}',
  responses jsonb not null default '{}'::jsonb,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.guest_students enable row level security;
alter table public.guest_course_sessions enable row level security;
alter table public.guest_code_redemptions enable row level security;
alter table public.guest_day_completions enable row level security;
alter table public.guest_course_progress enable row level security;
revoke all on public.guest_students,public.guest_course_sessions,public.guest_code_redemptions,public.guest_day_completions,public.guest_course_progress from anon,authenticated;
grant all on public.guest_students,public.guest_course_sessions,public.guest_code_redemptions,public.guest_day_completions,public.guest_course_progress to service_role;

create or replace function public.redeem_guest_course_access_code(
  p_code_hash text,p_full_name text,p_email text,p_phone text
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_code public.course_access_codes%rowtype;
  v_student public.guest_students%rowtype;
  v_enrollment public.enrollments%rowtype;
  v_email text;
  v_school uuid;
  v_duration integer;
  v_new_redemption integer;
begin
  v_email:=lower(trim(p_email));
  if length(trim(p_full_name))<2 or length(v_email)<5 or length(trim(p_phone))<5 then
    raise exception 'Enter a valid full name, email, and phone number';
  end if;
  select * into v_code from public.course_access_codes where code_hash=p_code_hash for update;
  if not found then raise exception 'Invalid code'; end if;
  if v_code.status='REVOKED' then raise exception 'Code has been revoked'; end if;
  if v_code.expires_at is not null and v_code.expires_at<=now() then raise exception 'Code has expired'; end if;
  if v_code.cohort_id is null or v_code.workshop_id is null then raise exception 'Code is not linked to a workshop cohort'; end if;
  if not exists(
    select 1 from public.workshop_cohorts c
    join public.school_workshops w on w.id=c.workshop_id
    join public.courses co on co.id=w.course_id
    where c.id=v_code.cohort_id and c.workshop_id=v_code.workshop_id
      and co.id=v_code.course_id and w.status<>'CANCELLED'
      and w.workshop_type=co.duration_days||'-Day'
      and v_code.day_number between 1 and co.duration_days
  ) then raise exception 'Code course, workshop, cohort, or day does not match'; end if;

  select w.school_id,co.duration_days into v_school,v_duration
    from public.school_workshops w join public.courses co on co.id=w.course_id
    where w.id=v_code.workshop_id;
  select * into v_student from public.guest_students
    where cohort_id=v_code.cohort_id and normalized_email=v_email for update;
  if not found then
    insert into public.guest_students(cohort_id,workshop_id,school_id,normalized_email,email,full_name,phone)
      values(v_code.cohort_id,v_code.workshop_id,v_school,v_email,v_email,trim(p_full_name),trim(p_phone))
      returning * into v_student;
  else
    update public.guest_students set email=v_email,full_name=trim(p_full_name),phone=trim(p_phone),school_id=v_school,workshop_id=v_code.workshop_id,updated_at=now()
      where id=v_student.id returning * into v_student;
  end if;
  select * into v_enrollment from public.enrollments
    where guest_student_id=v_student.id and cohort_id=v_code.cohort_id and course_id=v_code.course_id
      and enrollment_status in ('ACTIVE','COMPLETED') for update;
  if not found then
    if v_code.day_number<>1 then raise exception 'Redeem this workshop Day 1 code first'; end if;
    if v_code.status='REDEEMED' or v_code.redeemed_count>=v_code.student_limit then raise exception 'Code has reached its redemption capacity'; end if;
    insert into public.enrollments(student_id,guest_student_id,course_id,cohort_id,phone,current_course_day,enrollment_status)
      values(null,v_student.id,v_code.course_id,v_code.cohort_id,trim(p_phone),1,'ACTIVE') returning * into v_enrollment;
  end if;
  if v_code.day_number>1 then
    if not exists(select 1 from public.guest_day_completions where enrollment_id=v_enrollment.id and day_number=v_code.day_number-1) then
      raise exception 'Complete the previous course day before redeeming this code';
    end if;
    update public.enrollments set current_course_day=greatest(current_course_day,v_code.day_number),phone=trim(p_phone)
      where id=v_enrollment.id returning * into v_enrollment;
  end if;
  if not exists(select 1 from public.guest_code_redemptions where code_id=v_code.id and enrollment_id=v_enrollment.id)
    and v_code.redeemed_count>=v_code.student_limit then
    raise exception 'Code has reached its redemption capacity';
  end if;
  insert into public.guest_code_redemptions(code_id,enrollment_id,guest_student_id)
    values(v_code.id,v_enrollment.id,v_student.id) on conflict do nothing;
  get diagnostics v_new_redemption = row_count;
  if v_new_redemption=1 then
    update public.course_access_codes set redeemed_count=redeemed_count+1,
      status=case when redeemed_count+1>=student_limit then 'REDEEMED'::public.code_state else 'UNUSED'::public.code_state end,
      redeemed_by=null,enrollment_id=v_enrollment.id,redeemed_at=now() where id=v_code.id;
  end if;
  return jsonb_build_object('enrollment_id',v_enrollment.id,'course_id',v_code.course_id,
    'day_number',v_enrollment.current_course_day,'cohort_id',v_code.cohort_id,
    'guest_student_id',v_student.id,'school_id',v_school,'duration_days',v_duration);
end $$;
revoke all on function public.redeem_guest_course_access_code(text,text,text,text) from public,anon,authenticated;
grant execute on function public.redeem_guest_course_access_code(text,text,text,text) to service_role;
