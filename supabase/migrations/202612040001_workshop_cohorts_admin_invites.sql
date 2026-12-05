-- Add school and cohort identity to enrollments and access codes. Existing
-- enrollments/codes remain intact and are backfilled into isolated cohorts.
create table public.workshop_cohorts (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.school_workshops(id) on delete cascade,
  cohort_code text not null unique,
  created_at timestamptz not null default now(),
  unique(workshop_id, id)
);

alter table public.enrollments
  add column if not exists cohort_id uuid references public.workshop_cohorts(id),
  add column if not exists phone text not null default '';
alter table public.course_access_codes
  add column if not exists cohort_id uuid references public.workshop_cohorts(id),
  add column if not exists workshop_id uuid references public.school_workshops(id),
  add column if not exists student_limit integer not null default 1 check(student_limit between 1 and 10000),
  add column if not exists redeemed_count integer not null default 0 check(redeemed_count >= 0);

-- Convert prior batches to one real school workshop/cohort so old codes remain
-- bounded to a single school after the migration.
do $$
declare b record; w uuid; c uuid; s uuid;
begin
  for b in select distinct batch_id, course_id from public.course_access_codes where cohort_id is null loop
    insert into public.schools(name) values('Legacy workshop '||left(b.batch_id::text,8)) returning id into s;
    insert into public.school_workshops(school_id,course_id,workshop_type,status,student_count)
      select s,b.course_id,case when duration_days=1 then '1-Day' else '3-Day' end,'SCHEDULED',0
      from public.courses where id=b.course_id returning id into w;
    insert into public.workshop_cohorts(workshop_id,cohort_code)
      values(w,'LEGACY-'||upper(left(b.batch_id::text,8))) returning id into c;
    update public.course_access_codes set workshop_id=w,cohort_id=c where batch_id=b.batch_id and course_id=b.course_id;
  end loop;
end $$;

create index if not exists enrollments_cohort_idx on public.enrollments(cohort_id,student_id);
create index if not exists access_codes_cohort_day_idx on public.course_access_codes(cohort_id,day_number,status);
create unique index if not exists enrollment_identity_per_cohort
  on public.enrollments(cohort_id,student_id,course_id) where cohort_id is not null;
update public.course_access_codes c set student_limit=greatest(w.student_count,1)
from public.school_workshops w where w.id=c.workshop_id and c.student_limit=1;

alter table public.workshop_cohorts enable row level security;
create policy "admins manage cohorts" on public.workshop_cohorts for all to authenticated
  using(public.is_admin()) with check(public.is_admin());
revoke all on public.workshop_cohorts from anon,authenticated;
grant all on public.workshop_cohorts to service_role;

-- A new workshop and cohort are created together, codes are generated server-side.
create or replace function public.create_workshop_cohort(p_school_id uuid,p_course_id uuid,p_date date,p_actor uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare d smallint; w uuid; c uuid; label text;
begin
  select duration_days into d from public.courses where id=p_course_id and is_active and publication_state='PUBLISHED';
  if d is null or d not in (1,3) then raise exception 'Choose a published one or three day course'; end if;
  if not exists(select 1 from public.schools where id=p_school_id) then raise exception 'School not found'; end if;
  insert into public.school_workshops(school_id,course_id,workshop_type,scheduled_date,status,created_by)
    values(p_school_id,p_course_id,case when d=1 then '1-Day' else '3-Day' end,p_date,'SCHEDULED',p_actor) returning id into w;
  label := upper(left(regexp_replace((select name from public.schools where id=p_school_id),'[^A-Za-z0-9]','','g'),1))||'-'||upper(left(replace(w::text,'-',''),8));
  insert into public.workshop_cohorts(workshop_id,cohort_code) values(w,label) returning id into c;
  return jsonb_build_object('workshop_id',w,'cohort_id',c,'cohort_code',label,'duration_days',d);
end $$;
revoke all on function public.create_workshop_cohort(uuid,uuid,date,uuid) from public,anon,authenticated;
grant execute on function public.create_workshop_cohort(uuid,uuid,date,uuid) to service_role;

-- Replaces course-wide redemption with cohort-bound enrollment and reusable
-- workshop codes, safe under concurrent redemption (row is locked).
create or replace function public.redeem_course_access_code(p_student_id uuid,p_code_hash text,p_email text,p_phone text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_code public.course_access_codes%rowtype; v_enrollment public.enrollments%rowtype; v_duration integer; v_email text;
begin
  v_email:=lower(trim(p_email));
  select * into v_code from public.course_access_codes where code_hash=p_code_hash for update;
  if not found or v_code.status<>'UNUSED' or (v_code.expires_at is not null and v_code.expires_at<=now()) or v_code.redeemed_count>=v_code.student_limit then raise exception 'Code is invalid, expired, revoked, or at capacity'; end if;
  select duration_days into v_duration from public.courses where id=v_code.course_id;
  if v_duration not in (1,3) or v_code.day_number>v_duration or v_code.cohort_id is null then raise exception 'Code is not linked to an active cohort'; end if;
  if not exists(select 1 from auth.users where id=p_student_id and lower(email)=v_email) then raise exception 'Verified account email required'; end if;
  select * into v_enrollment from public.enrollments where student_id=p_student_id and course_id=v_code.course_id and cohort_id=v_code.cohort_id and enrollment_status in ('ACTIVE','COMPLETED') for update;
  if not found then
    if v_code.day_number<>1 then raise exception 'Redeem this cohort Day 1 code first'; end if;
    insert into public.enrollments(student_id,course_id,cohort_id,phone,enrollment_status) values(p_student_id,v_code.course_id,v_code.cohort_id,left(trim(p_phone),40),'ACTIVE') returning * into v_enrollment;
  else
    update public.enrollments set phone=left(trim(p_phone),40) where id=v_enrollment.id;
  end if;
  if v_code.day_number>1 and not exists(select 1 from public.modules m join public.student_module_progress p on p.module_id=m.id and p.enrollment_id=v_enrollment.id where m.course_id=v_code.course_id and m.module_order=v_code.day_number-1 and p.is_completed) then raise exception 'Complete the previous course day before redeeming this code'; end if;
  update public.course_access_codes set redeemed_count=redeemed_count+1,status=case when redeemed_count+1>=student_limit then 'REDEEMED'::public.code_state else 'UNUSED'::public.code_state end,redeemed_by=p_student_id,enrollment_id=v_enrollment.id,redeemed_at=now() where id=v_code.id;
  insert into public.admin_notifications(event_type,title,message,related_record_id) values('access_code_redeemed','Course access code redeemed','A student redeemed a code for cohort '||(select cohort_code from public.workshop_cohorts where id=v_code.cohort_id)||'.',v_enrollment.id);
  return jsonb_build_object('enrollment_id',v_enrollment.id,'course_id',v_code.course_id,'day_number',v_code.day_number,'cohort_id',v_code.cohort_id);
end $$;
revoke all on function public.redeem_course_access_code(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.redeem_course_access_code(uuid,text,text,text) to service_role;

-- Admin invitation state is authoritative for immediate lockout, while Auth
-- confirmation/invitation is handled by the Admin API.
create table public.admin_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  deactivated_at timestamptz
);
alter table public.admin_accounts enable row level security;
create policy "super admins manage admin accounts" on public.admin_accounts for all to authenticated
  using(public.is_super_admin()) with check(public.is_super_admin());
revoke all on public.admin_accounts from anon,authenticated;
grant all on public.admin_accounts to service_role;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.user_roles r left join public.admin_accounts a on a.user_id=r.user_id where r.user_id=auth.uid() and r.role in ('ADMIN','SUPER_ADMIN') and (r.role='SUPER_ADMIN' or coalesce(a.is_active,true)))
$$;
