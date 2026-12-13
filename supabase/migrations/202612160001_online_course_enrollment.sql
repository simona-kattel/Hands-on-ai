alter table public.courses add column if not exists online_class_url text;

alter table public.enrollments
  add column if not exists enrollment_type text not null default 'PHYSICAL',
  add column if not exists assessment_unlocked boolean not null default false;

alter table public.enrollments add constraint enrollments_type_check
  check (enrollment_type in ('PHYSICAL', 'ONLINE'));

create table public.online_course_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  request_status text not null default 'PENDING' check (request_status in ('PENDING', 'APPROVED', 'REJECTED')),
  enrollment_id uuid references public.enrollments(id) on delete set null,
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);
create unique index online_course_one_pending_request
  on public.online_course_requests(student_id, course_id) where request_status='PENDING';
create index online_course_requests_status_idx on public.online_course_requests(request_status, requested_at desc);
alter table public.online_course_requests enable row level security;
create policy "students read own online course requests" on public.online_course_requests for select using(student_id=auth.uid() or public.is_admin());
create policy "admins manage online course requests" on public.online_course_requests for all using(public.is_admin()) with check(public.is_admin());

create or replace function public.review_online_course_request(p_request_id uuid, p_decision text, p_admin_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_request public.online_course_requests%rowtype; v_enrollment public.enrollments%rowtype;
begin
  if p_decision not in ('APPROVED','REJECTED') then raise exception 'Invalid decision'; end if;
  if not exists(select 1 from public.user_roles where user_id=p_admin_id and role in ('ADMIN','SUPER_ADMIN')) then raise exception 'Administrator role required'; end if;
  select * into v_request from public.online_course_requests where id=p_request_id for update;
  if not found then raise exception 'Enrollment request not found'; end if;
  if v_request.request_status <> 'PENDING' then raise exception 'This request has already been reviewed'; end if;
  if p_decision='APPROVED' then
    if not exists(select 1 from public.courses where id=v_request.course_id and is_active and publication_state='PUBLISHED' and online_class_url is not null) then raise exception 'This course needs an online class link before access can be approved'; end if;
    select * into v_enrollment from public.enrollments where student_id=v_request.student_id and course_id=v_request.course_id and enrollment_status in ('ACTIVE','COMPLETED') limit 1;
    if not found then
      insert into public.enrollments(student_id,course_id,enrollment_status,enrollment_type,assessment_unlocked)
        values(v_request.student_id,v_request.course_id,'ACTIVE','ONLINE',false) returning * into v_enrollment;
    elsif v_enrollment.enrollment_type <> 'ONLINE' then
      raise exception 'This student already has a physical enrollment for the course';
    end if;
    update public.online_course_requests set request_status='APPROVED', enrollment_id=v_enrollment.id, reviewed_at=now(), reviewed_by=p_admin_id where id=p_request_id;
    insert into public.admin_audit_log(actor_id,action,record_type,record_id) values(p_admin_id,'ONLINE_COURSE_REQUEST_APPROVED','online_course_requests',p_request_id);
    return jsonb_build_object('status','APPROVED','enrollment_id',v_enrollment.id);
  end if;
  update public.online_course_requests set request_status='REJECTED', reviewed_at=now(), reviewed_by=p_admin_id where id=p_request_id;
  insert into public.admin_audit_log(actor_id,action,record_type,record_id) values(p_admin_id,'ONLINE_COURSE_REQUEST_REJECTED','online_course_requests',p_request_id);
  return jsonb_build_object('status','REJECTED');
end;
$$;
revoke all on function public.review_online_course_request(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.review_online_course_request(uuid,text,uuid) to service_role;
