-- Hands On AI Phase 1 schema. Apply with `supabase db push` after linking the project.
create extension if not exists pgcrypto;

create type public.app_role as enum ('STUDENT', 'ADMIN', 'SUPER_ADMIN');
create type public.enrollment_state as enum ('ACTIVE', 'COMPLETED', 'CANCELLED');
create type public.booking_state as enum ('NEW', 'CONTACTED', 'CONFIRMED', 'CANCELLED');
create type public.question_state as enum ('NEW', 'IN_PROGRESS', 'ANSWERED');
create type public.content_state as enum ('DRAFT', 'PUBLISHED');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.user_roles (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'STUDENT', created_at timestamptz not null default now(), unique(user_id, role)
);
create index user_roles_user_id_idx on public.user_roles(user_id);

create table public.courses (
  id uuid primary key default gen_random_uuid(), title text not null, slug text not null unique,
  description text not null default '', duration_days smallint not null check (duration_days in (1,3)),
  is_active boolean not null default false, publication_state public.content_state not null default 'DRAFT',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
insert into public.courses(title,slug,description,duration_days,is_active,publication_state) values
('1-Day Hands On AI','1-day-hands-on-ai','A practical one-day introduction to creating with AI.',1,true,'PUBLISHED'),
('3-Day Hands On AI','3-day-hands-on-ai','A deeper three-day hands-on AI workshop.',3,true,'PUBLISHED') on conflict(slug) do nothing;

create table public.modules (
  id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id) on delete cascade,
  title text not null, description text not null default '', module_order integer not null check(module_order >= 0),
  publication_state public.content_state not null default 'DRAFT', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(course_id,module_order)
);
create index modules_course_idx on public.modules(course_id,module_order);
create table public.module_pages (
  id uuid primary key default gen_random_uuid(), module_id uuid not null references public.modules(id) on delete cascade,
  title text not null, page_type text not null check(page_type in ('INTRODUCTION','EXPLANATION','MCQ','IMAGE_SELECTION','MATCHING','DISCUSSION','PRACTICAL_ACTIVITY','NOTES','GROUP_PLANNING','GROUP_SUBMISSION')),
  content jsonb not null default '{}'::jsonb, page_order integer not null check(page_order >= 0), is_required boolean not null default true,
  publication_state public.content_state not null default 'DRAFT', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(module_id,page_order)
);
create index module_pages_module_idx on public.module_pages(module_id,page_order);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id), enrollment_status public.enrollment_state not null default 'ACTIVE',
  enrolled_at timestamptz not null default now(), completed_at timestamptz
);
create unique index one_active_enrollment_per_course on public.enrollments(student_id,course_id) where enrollment_status='ACTIVE';
create index enrollments_course_idx on public.enrollments(course_id,enrollment_status);
create table public.student_module_progress (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references auth.users(id) on delete cascade,
  enrollment_id uuid not null references public.enrollments(id) on delete cascade, module_id uuid not null references public.modules(id) on delete cascade,
  current_page_id uuid references public.module_pages(id) on delete set null, completed_pages uuid[] not null default '{}', is_completed boolean not null default false,
  started_at timestamptz, completed_at timestamptz, updated_at timestamptz not null default now(), unique(enrollment_id,module_id)
);

create table public.student_notes (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references auth.users(id) on delete cascade,
  enrollment_id uuid not null references public.enrollments(id) on delete cascade, module_id uuid not null references public.modules(id) on delete cascade,
  note_content text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(enrollment_id,module_id)
);
create index student_notes_module_idx on public.student_notes(module_id);
create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(), actor_id uuid references auth.users(id) on delete set null,
  action text not null, record_type text not null, record_id uuid, metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index admin_audit_log_created_idx on public.admin_audit_log(created_at desc);

create table public.course_groups (
  id uuid primary key default gen_random_uuid(), enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  group_name text not null check(char_length(group_name) between 1 and 120), created_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create table public.group_members (
  id uuid primary key default gen_random_uuid(), group_id uuid not null references public.course_groups(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade, joined_at timestamptz not null default now(), unique(group_id,student_id)
);
create table public.group_submissions (
  id uuid primary key default gen_random_uuid(), group_id uuid not null references public.course_groups(id) on delete cascade,
  enrollment_id uuid not null references public.enrollments(id) on delete cascade, submitted_by uuid not null references auth.users(id),
  project_title text not null, project_type text not null, ai_tool text, project_description text not null default '', generated_content text,
  file_path text, submission_status text not null default 'SUBMITTED' check(submission_status in ('DRAFT','SUBMITTED','REVIEWED')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id) on delete cascade,
  module_id uuid references public.modules(id) on delete cascade, question_text text not null,
  options jsonb not null check(jsonb_typeof(options)='array' and jsonb_array_length(options)=4), correct_answer integer not null check(correct_answer between 0 and 3),
  explanation text not null default '', question_order integer not null default 0, is_active boolean not null default false, created_at timestamptz not null default now()
);
create index quiz_questions_course_idx on public.quiz_questions(course_id,module_id,question_order) where is_active;
create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references auth.users(id) on delete cascade,
  enrollment_id uuid not null references public.enrollments(id) on delete cascade, course_id uuid not null references public.courses(id),
  total_questions integer not null check(total_questions >= 0), correct_answers integer not null check(correct_answers between 0 and total_questions),
  score_percentage numeric(5,2) not null check(score_percentage between 0 and 100), passed boolean not null, submitted_at timestamptz not null default now()
);
create index quiz_attempts_enrollment_idx on public.quiz_attempts(enrollment_id,submitted_at desc);
create table public.quiz_answers (
  id uuid primary key default gen_random_uuid(), attempt_id uuid not null references public.quiz_attempts(id) on delete cascade,
  question_id uuid not null references public.quiz_questions(id), selected_answer integer not null check(selected_answer between 0 and 3), is_correct boolean not null, created_at timestamptz not null default now(), unique(attempt_id,question_id)
);
create or replace function public.prevent_quiz_answer_mutation() returns trigger language plpgsql as $$
begin
  if current_user='service_role' then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;
  raise exception 'Quiz answers are written only by trusted assessment services';
end $$;
create trigger prevent_quiz_answer_mutation before insert or update or delete on public.quiz_answers for each row execute procedure public.prevent_quiz_answer_mutation();
create or replace function public.prevent_attempt_mutation() returns trigger language plpgsql as $$
begin raise exception 'Assessment attempts are written only by trusted assessment services'; end $$;
create trigger prevent_attempt_mutation before update or delete on public.quiz_attempts for each row execute procedure public.prevent_attempt_mutation();

create table public.certificates (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references auth.users(id) on delete cascade,
  enrollment_id uuid not null unique references public.enrollments(id), course_id uuid not null references public.courses(id),
  certificate_number text not null unique, student_name text not null, score_percentage numeric(5,2) not null check(score_percentage >= 60),
  certificate_file_path text, issued_at timestamptz not null default now()
);

create table public.booking_requests (
  id uuid primary key default gen_random_uuid(), organization_name text not null, contact_person text not null, email text not null,
  phone text not null, requested_course text not null check(requested_course in ('1-Day Hands On AI','3-Day Hands On AI')),
  preferred_date date, student_count integer check(student_count is null or student_count between 1 and 10000), message text not null default '',
  status public.booking_state not null default 'NEW', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index booking_requests_status_idx on public.booking_requests(status,created_at desc);
create table public.feedback (
  id uuid primary key default gen_random_uuid(), student_id uuid references auth.users(id) on delete set null,
  name text, email text, feedback_type text not null default 'GENERAL', rating smallint check(rating is null or rating between 1 and 5),
  message text not null check(char_length(message) between 1 and 5000), status text not null default 'NEW' check(status in ('NEW','REVIEWED','RESOLVED')),
  submission_key text unique, created_at timestamptz not null default now()
);
create index feedback_created_idx on public.feedback(created_at desc);
create table public.student_questions (
  id uuid primary key default gen_random_uuid(), student_id uuid references auth.users(id) on delete set null,
  name text not null, email text not null, subject text not null default 'General question', question text not null check(char_length(question) between 5 and 5000),
  answer text, status public.question_state not null default 'NEW', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index student_questions_status_idx on public.student_questions(status,created_at desc);
create table public.admin_notifications (
  id uuid primary key default gen_random_uuid(), event_type text not null, title text not null, message text not null,
  related_record_id uuid, is_read boolean not null default false, created_at timestamptz not null default now()
);
create index admin_notifications_unread_idx on public.admin_notifications(is_read,created_at desc);

-- Admin role authorization is shared by protected policies and the analytics RPC.
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.user_roles where user_id=auth.uid() and role in ('ADMIN','SUPER_ADMIN'))
$$;
create or replace function public.is_super_admin() returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.user_roles where user_id=auth.uid() and role='SUPER_ADMIN')
$$;
create or replace function public.is_enrolled_in(target_course uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.enrollments where student_id=auth.uid() and course_id=target_course and enrollment_status in ('ACTIVE','COMPLETED'))
$$;
create or replace function public.is_group_member(target_group text) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.group_members where group_id::text=target_group and student_id=auth.uid())
$$;

-- Identity provisioning only grants STUDENT. Public metadata cannot assign elevated roles.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,full_name,email) values(new.id,coalesce(nullif(new.raw_user_meta_data->>'full_name',''),'Student'),new.email)
  on conflict(id) do update set email=excluded.email,updated_at=now();
  insert into public.user_roles(user_id,role) values(new.id,'STUDENT') on conflict(user_id,role) do nothing;
  insert into public.admin_notifications(event_type,title,message,related_record_id) values('student_registered','New student registered','A new student account was created.',new.id);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.notify_enrollment_event() returns trigger language plpgsql security definer set search_path=public as $$
declare course_title text;
begin
  select title into course_title from public.courses where id=new.course_id;
  if tg_op='INSERT' then
    insert into public.admin_notifications(event_type,title,message,related_record_id) values('course_enrollment','New course enrollment',coalesce(course_title,'A course')||' enrollment was created.',new.id);
  elsif old.enrollment_status is distinct from new.enrollment_status and new.enrollment_status='COMPLETED' then
    insert into public.admin_notifications(event_type,title,message,related_record_id) values('course_completed','Student completed a course',coalesce(course_title,'A course')||' was completed.',new.id);
  end if;
  return new;
end $$;
create trigger enrollment_created_notification after insert on public.enrollments for each row execute procedure public.notify_enrollment_event();
create trigger enrollment_completed_notification after update of enrollment_status on public.enrollments for each row execute procedure public.notify_enrollment_event();

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.courses enable row level security;
alter table public.modules enable row level security;
alter table public.module_pages enable row level security;
alter table public.enrollments enable row level security;
alter table public.student_module_progress enable row level security;
alter table public.student_notes enable row level security;
alter table public.admin_audit_log enable row level security;
alter table public.course_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_submissions enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.quiz_answers enable row level security;
alter table public.certificates enable row level security;
alter table public.booking_requests enable row level security;
alter table public.feedback enable row level security;
alter table public.student_questions enable row level security;
alter table public.admin_notifications enable row level security;

create policy "profiles read self or admins" on public.profiles for select using(id=auth.uid() or public.is_admin());
create policy "profiles update self" on public.profiles for update using(id=auth.uid()) with check(id=auth.uid());
create policy "roles read self or admins" on public.user_roles for select using(user_id=auth.uid() or public.is_admin());
create policy "super admins manage roles" on public.user_roles for all using(public.is_super_admin()) with check(public.is_super_admin());
create policy "active courses readable" on public.courses for select using(public.is_admin() or (is_active and publication_state='PUBLISHED'));
create policy "admins manage courses" on public.courses for all using(public.is_admin()) with check(public.is_admin());
create policy "published modules for enrolled students" on public.modules for select using(public.is_admin() or (publication_state='PUBLISHED' and exists(select 1 from public.courses c where c.id=modules.course_id and c.is_active and c.publication_state='PUBLISHED' and public.is_enrolled_in(c.id))));
create policy "admins manage modules" on public.modules for all using(public.is_admin()) with check(public.is_admin());
create policy "published pages for enrolled students" on public.module_pages for select using(public.is_admin() or (publication_state='PUBLISHED' and exists(select 1 from public.modules m join public.courses c on c.id=m.course_id where m.id=module_id and m.publication_state='PUBLISHED' and c.is_active and c.publication_state='PUBLISHED' and public.is_enrolled_in(c.id))));
create policy "admins manage pages" on public.module_pages for all using(public.is_admin()) with check(public.is_admin());
create policy "enrollments self or admins" on public.enrollments for select using(student_id=auth.uid() or public.is_admin());
create policy "students create self enrollment" on public.enrollments for insert with check(student_id=auth.uid() and enrollment_status='ACTIVE');
create policy "admins manage enrollments" on public.enrollments for all using(public.is_admin()) with check(public.is_admin());
create policy "progress self or admins" on public.student_module_progress for select using(student_id=auth.uid() or public.is_admin());
create policy "progress self insert" on public.student_module_progress for insert with check(student_id=auth.uid() and exists(select 1 from public.enrollments e join public.modules m on m.course_id=e.course_id where e.id=student_module_progress.enrollment_id and e.student_id=auth.uid() and m.id=student_module_progress.module_id));
create policy "progress self update" on public.student_module_progress for update using(student_id=auth.uid()) with check(student_id=auth.uid() and exists(select 1 from public.enrollments e join public.modules m on m.course_id=e.course_id where e.id=student_module_progress.enrollment_id and e.student_id=auth.uid() and m.id=student_module_progress.module_id));
create policy "notes self read" on public.student_notes for select using(student_id=auth.uid());
create policy "notes self insert" on public.student_notes for insert with check(student_id=auth.uid() and exists(select 1 from public.enrollments e join public.modules m on m.course_id=e.course_id where e.id=student_notes.enrollment_id and e.student_id=auth.uid() and m.id=student_notes.module_id));
create policy "notes self update" on public.student_notes for update using(student_id=auth.uid() and exists(select 1 from public.enrollments e join public.modules m on m.course_id=e.course_id where e.id=student_notes.enrollment_id and e.student_id=auth.uid() and m.id=student_notes.module_id)) with check(student_id=auth.uid() and exists(select 1 from public.enrollments e join public.modules m on m.course_id=e.course_id where e.id=student_notes.enrollment_id and e.student_id=auth.uid() and m.id=student_notes.module_id));
create policy "audit log admin read" on public.admin_audit_log for select using(public.is_admin());
create policy "groups visible to members" on public.course_groups for select using(public.is_admin() or public.is_group_member(course_groups.id::text));
create policy "enrolled students create groups" on public.course_groups for insert with check(created_by=auth.uid() and exists(select 1 from public.enrollments e where e.id=course_groups.enrollment_id and e.student_id=auth.uid() and e.enrollment_status='ACTIVE'));
create policy "admins manage groups" on public.course_groups for all using(public.is_admin()) with check(public.is_admin());
create policy "members read group members" on public.group_members for select using(public.is_admin() or public.is_group_member(group_members.group_id::text));
create policy "enrolled students add self to group" on public.group_members for insert with check(student_id=auth.uid() and exists(select 1 from public.course_groups cg join public.enrollments group_enrollment on group_enrollment.id=cg.enrollment_id join public.enrollments own_enrollment on own_enrollment.course_id=group_enrollment.course_id and own_enrollment.student_id=auth.uid() where cg.id=group_members.group_id and own_enrollment.enrollment_status='ACTIVE'));
create policy "group members add enrolled students" on public.group_members for insert with check(public.is_group_member(group_members.group_id::text) and exists(select 1 from public.course_groups cg join public.enrollments group_enrollment on group_enrollment.id=cg.enrollment_id join public.enrollments target_enrollment on target_enrollment.course_id=group_enrollment.course_id and target_enrollment.student_id=group_members.student_id where cg.id=group_members.group_id and target_enrollment.enrollment_status='ACTIVE'));
create policy "students leave own groups" on public.group_members for delete using(student_id=auth.uid());
create policy "admins manage group members" on public.group_members for all using(public.is_admin()) with check(public.is_admin());
create policy "group members read submissions" on public.group_submissions for select using(public.is_admin() or public.is_group_member(group_submissions.group_id::text));
create policy "group members submit" on public.group_submissions for insert with check(submitted_by=auth.uid() and public.is_group_member(group_submissions.group_id::text) and exists(select 1 from public.course_groups cg join public.enrollments group_enrollment on group_enrollment.id=cg.enrollment_id join public.enrollments submitter_enrollment on submitter_enrollment.id=group_submissions.enrollment_id and submitter_enrollment.student_id=auth.uid() and submitter_enrollment.course_id=group_enrollment.course_id where cg.id=group_submissions.group_id));
create policy "admins manage submissions" on public.group_submissions for all using(public.is_admin()) with check(public.is_admin());
create policy "questions public safe columns" on public.quiz_questions for select using(is_active and exists(select 1 from public.enrollments e where e.student_id=auth.uid() and e.course_id=quiz_questions.course_id and e.enrollment_status in ('ACTIVE','COMPLETED')));
create policy "admins manage questions" on public.quiz_questions for all using(public.is_admin()) with check(public.is_admin());
revoke select on public.quiz_questions from anon, authenticated;
grant select(id,course_id,module_id,question_text,options,question_order,is_active,created_at) on public.quiz_questions to authenticated;
revoke all on public.quiz_attempts,public.quiz_answers,public.certificates from anon,authenticated;
grant select(id,student_id,enrollment_id,course_id,total_questions,correct_answers,score_percentage,passed,submitted_at) on public.quiz_attempts to authenticated;
grant select(id,student_id,enrollment_id,course_id,certificate_number,student_name,score_percentage,certificate_file_path,issued_at) on public.certificates to authenticated;
create policy "attempts self read" on public.quiz_attempts for select using(student_id=auth.uid() or public.is_admin());
create policy "admins create attempts" on public.quiz_attempts for insert with check(public.is_admin());
create policy "answers self read" on public.quiz_answers for select using(exists(select 1 from public.quiz_attempts a where a.id=attempt_id and a.student_id=auth.uid()) or public.is_admin());
create policy "admins create answers" on public.quiz_answers for insert with check(public.is_admin());
create policy "certificates self read" on public.certificates for select using(student_id=auth.uid() or public.is_admin());
create policy "admins issue certificates" on public.certificates for insert with check(public.is_admin());
create policy "admins access bookings" on public.booking_requests for all using(public.is_admin()) with check(public.is_admin());
create policy "admins access feedback" on public.feedback for all using(public.is_admin()) with check(public.is_admin());
create policy "admins access questions" on public.student_questions for all using(public.is_admin()) with check(public.is_admin());
create policy "admins access notifications" on public.admin_notifications for all using(public.is_admin()) with check(public.is_admin());

-- Public form writes are performed through server-only service-role routes; no anonymous table access.
revoke all on public.booking_requests,public.feedback,public.student_questions,public.admin_notifications,public.admin_audit_log from anon;

create or replace function public.get_admin_analytics(p_admin_user_id uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
  if not exists(select 1 from public.user_roles where user_id=p_admin_user_id and role in ('ADMIN','SUPER_ADMIN')) then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  return jsonb_build_object(
    'total_students',(select count(*) from public.profiles),
    'total_enrollments',(select count(*) from public.enrollments),
    'one_day_enrollments',(select count(*) from public.enrollments e join public.courses c on c.id=e.course_id where c.duration_days=1),
    'three_day_enrollments',(select count(*) from public.enrollments e join public.courses c on c.id=e.course_id where c.duration_days=3),
    'active_students',(select count(distinct student_id) from public.enrollments where enrollment_status='ACTIVE'),
    'completed_courses',(select count(*) from public.enrollments where enrollment_status='COMPLETED'),
    'passing_rate',(select coalesce(avg((passed::int)*100),0)::numeric(5,2) from public.quiz_attempts),
    'average_quiz_score',(select coalesce(avg(score_percentage),0)::numeric(5,2) from public.quiz_attempts),
    'passed_attempts',(select count(*) from public.quiz_attempts where passed),
    'failed_attempts',(select count(*) from public.quiz_attempts where not passed),
    'notes_count',(select count(*) from public.student_notes),
    'students_with_notes',(select count(distinct student_id) from public.student_notes),
    'notes_by_module',(select coalesce(jsonb_agg(jsonb_build_object('module_id',module_id,'notes_count',note_count) order by module_id),'[]'::jsonb) from (select module_id,count(*) as note_count from public.student_notes group by module_id) note_summary),
    'total_feedback',(select count(*) from public.feedback),
    'average_rating',(select coalesce(avg(rating),0)::numeric(3,2) from public.feedback),
    'unresolved_feedback',(select count(*) from public.feedback where status<>'RESOLVED'),
    'total_questions',(select count(*) from public.student_questions),
    'answered_questions',(select count(*) from public.student_questions where status='ANSWERED'),
    'unanswered_questions',(select count(*) from public.student_questions where status<>'ANSWERED'),
    'pending_questions',(select count(*) from public.student_questions where status in ('NEW','IN_PROGRESS')),
    'total_bookings',(select count(*) from public.booking_requests),
    'pending_bookings',(select count(*) from public.booking_requests where status='NEW'),
    'confirmed_bookings',(select count(*) from public.booking_requests where status='CONFIRMED')
  );
end $$;
revoke all on function public.get_admin_analytics(uuid) from public,anon,authenticated;
grant execute on function public.get_admin_analytics(uuid) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('student-submissions','student-submissions',false,10485760,array['image/png','image/jpeg','image/webp','application/pdf','text/plain']),
('certificates','certificates',false,5242880,array['application/pdf']),
('course-assets','course-assets',false,10485760,array['image/png','image/jpeg','image/webp','application/pdf','video/mp4'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy "students upload own submission files" on storage.objects for insert to authenticated with check(bucket_id='student-submissions' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.group_members gm where gm.group_id::text=(storage.foldername(name))[2] and gm.student_id=auth.uid()));
create policy "students read own submission files" on storage.objects for select to authenticated using(bucket_id='student-submissions' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "admins read submissions" on storage.objects for select to authenticated using(bucket_id='student-submissions' and public.is_admin());
create policy "students read own certificates" on storage.objects for select to authenticated using(bucket_id='certificates' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "admins read certificates" on storage.objects for select to authenticated using(bucket_id='certificates' and public.is_admin());
create policy "service manages certificates" on storage.objects for all to service_role using(bucket_id='certificates') with check(bucket_id='certificates');
create policy "admins manage course assets" on storage.objects for all to authenticated using(bucket_id='course-assets' and public.is_admin()) with check(bucket_id='course-assets' and public.is_admin());
create policy "group members read group submission files" on storage.objects for select to authenticated using(bucket_id='student-submissions' and public.is_group_member((storage.foldername(name))[2]));

-- API routes use the server-only service role after validating the cookie session and ownership.
revoke all on all tables in schema public from anon,authenticated;
grant all on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;

do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='admin_notifications') then
    alter publication supabase_realtime add table public.admin_notifications;
  end if;
end $$;
