-- Tighten guest redemption to the two course offerings backed by the current
-- student player. The actual course ID remains the source of truth.
create table public.guest_code_rate_limits (
  key_hash text primary key,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0 check(attempts>=0),
  updated_at timestamptz not null default now()
);
alter table public.guest_code_rate_limits enable row level security;
revoke all on public.guest_code_rate_limits from anon,authenticated;
grant all on public.guest_code_rate_limits to service_role;

create or replace function public.allow_guest_code_attempt(p_ip_hash text,p_email_hash text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_ip_attempts integer; v_email_attempts integer;
begin
  insert into public.guest_code_rate_limits(key_hash,window_started_at,attempts,updated_at)
    values('ip:'||p_ip_hash,now(),1,now())
    on conflict(key_hash) do update set
      window_started_at=case when guest_code_rate_limits.window_started_at<=now()-interval '10 minutes' then now() else guest_code_rate_limits.window_started_at end,
      attempts=case when guest_code_rate_limits.window_started_at<=now()-interval '10 minutes' then 1 else guest_code_rate_limits.attempts+1 end,
      updated_at=now()
    returning attempts into v_ip_attempts;
  if v_ip_attempts>1000 then return false; end if;
  insert into public.guest_code_rate_limits(key_hash,window_started_at,attempts,updated_at)
    values('email:'||p_email_hash,now(),1,now())
    on conflict(key_hash) do update set
      window_started_at=case when guest_code_rate_limits.window_started_at<=now()-interval '10 minutes' then now() else guest_code_rate_limits.window_started_at end,
      attempts=case when guest_code_rate_limits.window_started_at<=now()-interval '10 minutes' then 1 else guest_code_rate_limits.attempts+1 end,
      updated_at=now()
    returning attempts into v_email_attempts;
  return v_email_attempts<=20;
end $$;
revoke all on function public.allow_guest_code_attempt(text,text) from public,anon,authenticated;
grant execute on function public.allow_guest_code_attempt(text,text) to service_role;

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
  v_slug text;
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
  select w.school_id,co.duration_days,co.slug into v_school,v_duration,v_slug
    from public.school_workshops w join public.courses co on co.id=w.course_id
    where w.id=v_code.workshop_id;
  if not exists(
    select 1 from public.workshop_cohorts c
    join public.school_workshops w on w.id=c.workshop_id
    join public.courses co on co.id=w.course_id
    where c.id=v_code.cohort_id and c.workshop_id=v_code.workshop_id
      and co.id=v_code.course_id and w.status<>'CANCELLED'
      and co.is_active and co.publication_state='PUBLISHED'
      and w.workshop_type=co.duration_days::text||'-Day'
      and ((co.slug='1-day-hands-on-ai' and co.duration_days=1)
        or (co.slug='3-day-hands-on-ai' and co.duration_days=3))
      and v_code.day_number between 1 and co.duration_days
  ) then
    raise exception 'Code course, workshop, cohort, or day does not match a supported published student course';
  end if;
  select * into v_student from public.guest_students
    where cohort_id=v_code.cohort_id and normalized_email=v_email for update;
  if not found then
    insert into public.guest_students(cohort_id,workshop_id,school_id,normalized_email,email,full_name,phone)
      values(v_code.cohort_id,v_code.workshop_id,v_school,v_email,trim(p_email),trim(p_full_name),trim(p_phone))
      returning * into v_student;
  else
    update public.guest_students set email=trim(p_email),full_name=trim(p_full_name),phone=trim(p_phone),school_id=v_school,workshop_id=v_code.workshop_id,updated_at=now()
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
    'guest_student_id',v_student.id,'school_id',v_school,'duration_days',v_duration,'course_slug',v_slug);
end $$;

revoke all on function public.redeem_guest_course_access_code(text,text,text,text) from public,anon,authenticated;
grant execute on function public.redeem_guest_course_access_code(text,text,text,text) to service_role;
