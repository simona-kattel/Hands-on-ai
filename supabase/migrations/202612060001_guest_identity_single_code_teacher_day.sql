-- Guest identity is scoped to a cohort and its allocated code. Existing
-- enrollments/progress stay in place; legacy guest rows are backfilled when
-- they have a recorded code redemption.
alter table public.school_workshops
  add column if not exists current_day smallint not null default 1
    check (current_day between 1 and 3);

alter table public.guest_students
  alter column email drop not null,
  alter column normalized_email drop not null,
  add column if not exists normalized_name text,
  add column if not exists normalized_phone text,
  add column if not exists identity_code_id uuid references public.course_access_codes(id);

alter table public.guest_students
  drop constraint if exists guest_students_cohort_id_normalized_email_key;
create index if not exists guest_students_email_lookup_idx
  on public.guest_students(cohort_id, normalized_email) where normalized_email is not null;
update public.guest_students
set normalized_name=lower(regexp_replace(trim(full_name), '\s+', ' ', 'g')),
    normalized_phone=regexp_replace(phone, '\D', '', 'g')
where normalized_name is null or normalized_phone is null;
update public.guest_students s
set identity_code_id=(select r.code_id from public.guest_code_redemptions r
                      where r.guest_student_id=s.id order by r.redeemed_at limit 1)
where identity_code_id is null;
create index if not exists guest_student_identity_code_idx
  on public.guest_students(cohort_id, normalized_name, normalized_phone, identity_code_id)
  where identity_code_id is not null;

create or replace function public.redeem_guest_course_access_code(
  p_code_hash text,p_full_name text,p_email text,p_phone text
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_code public.course_access_codes%rowtype;
  v_student public.guest_students%rowtype;
  v_enrollment public.enrollments%rowtype;
  v_email text;
  v_name text;
  v_phone text;
  v_school uuid;
  v_duration integer;
  v_slug text;
  v_workshop_day integer;
  v_new_redemption integer;
begin
  v_name:=lower(regexp_replace(trim(coalesce(p_full_name,'')), '\s+', ' ', 'g'));
  v_phone:=regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
  v_email:=nullif(lower(trim(coalesce(p_email,''))), '');
  if length(v_name)<2 or length(v_name)>120 then raise exception 'Enter a valid full name'; end if;
  if v_phone !~ '^9[78][0-9]{8}$' then raise exception 'Enter a valid Nepal mobile number'; end if;
  if v_email is not null and (length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
    raise exception 'Enter a valid email address or leave it blank';
  end if;

  select * into v_code from public.course_access_codes where code_hash=p_code_hash for update;
  if not found then raise exception 'Invalid code'; end if;
  if v_code.status='REVOKED' then raise exception 'Code has been revoked'; end if;
  if v_code.expires_at is not null and v_code.expires_at<=now() then raise exception 'Code has expired'; end if;
  if v_code.cohort_id is null or v_code.workshop_id is null then raise exception 'Code is not linked to a workshop cohort'; end if;

  select w.school_id,co.duration_days,co.slug,w.current_day into v_school,v_duration,v_slug,v_workshop_day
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
  ) then raise exception 'Code course, workshop, cohort, or day does not match a supported published student course'; end if;

  select * into v_student from public.guest_students
  where cohort_id=v_code.cohort_id and normalized_name=v_name
    and normalized_phone=v_phone and identity_code_id=v_code.id for update;
  if not found then
    if v_code.status='REDEEMED' or v_code.redeemed_count>=v_code.student_limit then
      raise exception 'Code has reached its redemption capacity';
    end if;
    insert into public.guest_students(cohort_id,workshop_id,school_id,normalized_email,email,
      full_name,phone,normalized_name,normalized_phone,identity_code_id)
    values(v_code.cohort_id,v_code.workshop_id,v_school,v_email,p_email,
      trim(p_full_name),v_phone,v_name,v_phone,v_code.id) returning * into v_student;
  else
    update public.guest_students set email=coalesce(nullif(trim(coalesce(p_email,'')),''),email),
      normalized_email=coalesce(v_email,normalized_email),full_name=trim(p_full_name),phone=v_phone,
      updated_at=now() where id=v_student.id returning * into v_student;
  end if;

  select * into v_enrollment from public.enrollments
  where guest_student_id=v_student.id and cohort_id=v_code.cohort_id and course_id=v_code.course_id
    and enrollment_status in ('ACTIVE','COMPLETED') for update;
  if not found then
    insert into public.enrollments(student_id,guest_student_id,course_id,cohort_id,phone,current_course_day,enrollment_status)
    values(null,v_student.id,v_code.course_id,v_code.cohort_id,v_phone,v_workshop_day,'ACTIVE') returning * into v_enrollment;
  else
    update public.enrollments set current_course_day=v_workshop_day,phone=v_phone
    where id=v_enrollment.id returning * into v_enrollment;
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
    'day_number',v_workshop_day,'cohort_id',v_code.cohort_id,'guest_student_id',v_student.id,
    'school_id',v_school,'duration_days',v_duration,'course_slug',v_slug);
end $$;
revoke all on function public.redeem_guest_course_access_code(text,text,text,text) from public,anon,authenticated;
grant execute on function public.redeem_guest_course_access_code(text,text,text,text) to service_role;
