-- Dashboard counts are derived from real records and only STUDENT role
-- profiles count as registered students. Existing records and roles persist.
create or replace function public.get_admin_analytics(p_admin_user_id uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
  if not exists(select 1 from public.user_roles where user_id=p_admin_user_id and role in ('ADMIN','SUPER_ADMIN')) then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  return jsonb_build_object(
    'total_students',(select count(*) from public.profiles p join public.user_roles r on r.user_id=p.id and r.role='STUDENT' where not exists(select 1 from public.user_roles a where a.user_id=p.id and a.role in ('ADMIN','SUPER_ADMIN'))),
    'total_enrollments',(select count(*) from public.enrollments),
    'active_enrollments',(select count(*) from public.enrollments where enrollment_status='ACTIVE'),
    'one_day_enrollments',(select count(*) from public.enrollments e join public.courses c on c.id=e.course_id where c.duration_days=1),
    'three_day_enrollments',(select count(*) from public.enrollments e join public.courses c on c.id=e.course_id where c.duration_days=3),
    'active_students',(select count(distinct student_id) from public.enrollments where enrollment_status='ACTIVE'),
    'completed_courses',(select count(*) from public.enrollments where enrollment_status='COMPLETED'),
    'completed_enrollments',(select count(*) from public.enrollments where enrollment_status='COMPLETED'),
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
    'pending_bookings',(select count(*) from public.booking_requests where status in ('NEW','CONTACTED')),
    'confirmed_bookings',(select count(*) from public.booking_requests where status='CONFIRMED'),
    'booking_requests',(select count(*) from public.booking_requests),
    'certificates_issued',(select count(*) from public.certificates),
    'active_workshops',(select count(*) from public.school_workshops where status='SCHEDULED'),
    'total_workshops',(select count(*) from public.school_workshops),
    'completed_workshops',(select count(*) from public.school_workshops where status='COMPLETED'),
    'school_visits',(select count(distinct school_id) from public.school_workshops where status='COMPLETED')
  );
end $$;
revoke all on function public.get_admin_analytics(uuid) from public,anon,authenticated;
grant execute on function public.get_admin_analytics(uuid) to service_role;

-- Finance is superadmin-only even if an administrator uses an authenticated
-- Supabase client directly instead of the application API.
drop policy if exists "admins manage payments" on public.payments;
do $$
begin
  if exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'payments'
      and policyname = 'super admins manage payments'
  ) then
    alter policy "super admins manage payments" on public.payments
      to authenticated
      using (public.is_super_admin())
      with check (public.is_super_admin());
  else
    create policy "super admins manage payments" on public.payments
      for all to authenticated
      using (public.is_super_admin())
      with check (public.is_super_admin());
  end if;
end $$;
