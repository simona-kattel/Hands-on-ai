-- Grant the minimum table privileges needed for RLS policies to govern PostgREST access.
-- Public forms continue to write only through validated server routes using service_role.
revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.profiles to authenticated;
grant update(full_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.user_roles to authenticated;
grant select, insert, update, delete on public.courses, public.modules, public.module_pages to authenticated;
grant select, insert, update, delete on public.enrollments to authenticated;
grant select, insert, update on public.student_module_progress, public.student_notes to authenticated;
grant select on public.admin_audit_log to authenticated;
grant select, insert, update, delete on public.course_groups to authenticated;
grant select, insert, delete on public.group_members to authenticated;
grant select, insert, update, delete on public.group_submissions to authenticated;

-- Correct answers and explanations remain server-only even for administrators using PostgREST.
grant select(id, course_id, module_id, question_text, options, question_order, is_active, created_at)
  on public.quiz_questions to authenticated;
grant select on public.quiz_attempts to authenticated;
grant select(id, attempt_id, question_id, selected_answer, is_correct, created_at)
  on public.quiz_answers to authenticated;
grant select on public.certificates to authenticated;

grant select, update on public.booking_requests, public.feedback, public.student_questions, public.admin_notifications to authenticated;

-- Enrollment rows can only be created for currently published courses.
drop policy if exists "students create self enrollment" on public.enrollments;
create policy "students create self enrollment" on public.enrollments for insert
  with check(
    student_id=auth.uid() and enrollment_status='ACTIVE'
    and exists(select 1 from public.courses c where c.id=enrollments.course_id and c.is_active and c.publication_state='PUBLISHED')
  );
