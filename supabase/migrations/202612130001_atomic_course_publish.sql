create or replace function public.publish_course_draft(p_course_id uuid, p_actor_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_content jsonb;
  v_course jsonb;
  v_module jsonb;
  v_page jsonb;
  v_question jsonb;
  v_module_id uuid;
  v_page_id uuid;
  v_question_id uuid;
  v_module_index integer;
  v_page_index integer;
  v_question_index integer;
  v_offset integer;
begin
  if not exists (select 1 from public.user_roles where user_id=p_actor_id and role='SUPER_ADMIN') then
    raise exception 'Only a SUPER_ADMIN can publish course content';
  end if;
  select content into v_content from public.course_drafts where course_id=p_course_id for update;
  if v_content is null then raise exception 'No saved course draft exists'; end if;
  if jsonb_typeof(v_content->'course') <> 'object'
     or jsonb_typeof(v_content->'modules') <> 'array'
     or jsonb_typeof(v_content->'assessment') <> 'array' then
    raise exception 'Course draft structure is invalid';
  end if;
  if jsonb_array_length(v_content->'modules')=0 then raise exception 'A course must have at least one module'; end if;
  select to_jsonb(c) into v_course from public.courses c where c.id=p_course_id for update;
  if v_course is null then raise exception 'Course not found'; end if;

  -- Move current ordering out of the way before applying the draft order.
  select coalesce(max(module_order),0)+count(*)+100 into v_offset from public.modules where course_id=p_course_id;
  update public.modules set module_order=module_order+v_offset where course_id=p_course_id;
  update public.module_pages p set page_order=p.page_order+v_offset
    from public.modules m where p.module_id=m.id and m.course_id=p_course_id;
  update public.modules set publication_state='DRAFT' where course_id=p_course_id;
  update public.module_pages p set publication_state='DRAFT'
    from public.modules m where p.module_id=m.id and m.course_id=p_course_id;
  update public.quiz_questions set is_active=false where course_id=p_course_id and module_id is null;

  update public.courses set title=v_content#>>'{course,title}',
    description=coalesce(v_content#>>'{course,description}',''),
    duration_days=(v_content#>>'{course,duration_days}')::smallint,
    is_active=coalesce((v_content#>>'{course,is_active}')::boolean,true),
    assessment_config=coalesce(v_content#>'{course,assessment_config}',assessment_config),
    publication_state='PUBLISHED', updated_at=now()
    where id=p_course_id;

  v_module_index := 0;
  for v_module in select value from jsonb_array_elements(v_content->'modules') loop
    if nullif(v_module->>'title','') is null then raise exception 'Module title is required'; end if;
    if v_module ? 'id' and nullif(v_module->>'id','') is not null then
      v_module_id := (v_module->>'id')::uuid;
      update public.modules set title=v_module->>'title',description=coalesce(v_module->>'description',''),
        module_order=v_module_index,day_number=coalesce(nullif(v_module->>'day_number','')::smallint,1),
        publication_state='PUBLISHED',updated_at=now()
        where id=v_module_id and course_id=p_course_id;
      if not found then raise exception 'Draft references a module outside this course'; end if;
    else
      insert into public.modules(course_id,title,description,module_order,day_number,publication_state)
        values(p_course_id,v_module->>'title',coalesce(v_module->>'description',''),v_module_index,
          coalesce(nullif(v_module->>'day_number','')::smallint,1),'PUBLISHED') returning id into v_module_id;
    end if;
    if jsonb_typeof(v_module->'module_pages') <> 'array' then raise exception 'Module pages must be an array'; end if;
    v_page_index := 0;
    for v_page in select value from jsonb_array_elements(v_module->'module_pages') loop
      if nullif(v_page->>'title','') is null then raise exception 'Page title is required'; end if;
      if v_page ? 'id' and nullif(v_page->>'id','') is not null then
        v_page_id := (v_page->>'id')::uuid;
        update public.module_pages set module_id=v_module_id,title=v_page->>'title',
          page_type=v_page->>'page_type',content=coalesce(v_page->'content','{}'::jsonb),page_order=v_page_index,
          is_required=coalesce((v_page->>'is_required')::boolean,true),publication_state='PUBLISHED',updated_at=now()
          where id=v_page_id and module_id=v_module_id;
        if not found then raise exception 'Draft references a page outside its module'; end if;
      else
        insert into public.module_pages(module_id,title,page_type,content,page_order,is_required,publication_state)
          values(v_module_id,v_page->>'title',v_page->>'page_type',coalesce(v_page->'content','{}'::jsonb),v_page_index,
            coalesce((v_page->>'is_required')::boolean,true),'PUBLISHED');
      end if;
      v_page_index := v_page_index+1;
    end loop;
    v_module_index := v_module_index+1;
  end loop;

  v_question_index := 0;
  for v_question in select value from jsonb_array_elements(v_content->'assessment') loop
    if jsonb_typeof(v_question->'options') <> 'array' or jsonb_array_length(v_question->'options') <> 4
       or (v_question->>'correct_answer')::integer not between 0 and 3 then
      raise exception 'Every assessment question needs four options and one correct answer';
    end if;
    if v_question ? 'id' and nullif(v_question->>'id','') is not null then
      v_question_id := (v_question->>'id')::uuid;
      update public.quiz_questions set question_text=v_question->>'question_text',options=v_question->'options',
        correct_answer=(v_question->>'correct_answer')::integer,explanation=coalesce(v_question->>'explanation',''),
        question_order=v_question_index,is_active=true
        where id=v_question_id and course_id=p_course_id and module_id is null;
      if not found then raise exception 'Draft references a question outside this course assessment'; end if;
    else
      insert into public.quiz_questions(course_id,module_id,question_text,options,correct_answer,explanation,question_order,is_active)
        values(p_course_id,null,v_question->>'question_text',v_question->'options',(v_question->>'correct_answer')::integer,
          coalesce(v_question->>'explanation',''),v_question_index,true);
    end if;
    v_question_index := v_question_index+1;
  end loop;
  if v_question_index=0 then raise exception 'A course assessment must have at least one question'; end if;

  delete from public.course_drafts where course_id=p_course_id;
  insert into public.admin_audit_log(actor_id,action,record_type,record_id)
    values(p_actor_id,'COURSE_PUBLISHED','courses',p_course_id);
end;
$$;

revoke all on function public.publish_course_draft(uuid,uuid) from public,anon,authenticated;
grant execute on function public.publish_course_draft(uuid,uuid) to service_role;
