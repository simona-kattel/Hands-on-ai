-- Add an interactive knowledge check and completion page to each existing
-- 3-Day module. This touches only the existing 3-Day course record.
do $$
declare
  three_id uuid;
  m record;
  q jsonb;
  questions jsonb[] := array[
    '{"question":"What is the safest way to decide whether an image was made by AI?","options":["Check its source and context, and treat visual clues as hints","Assume every smooth picture is AI","Trust the first guess","Look only at the colors"],"correctAnswer":0,"explanation":"Appearance can offer clues, but source information and context are more dependable."}'::jsonb,
    '{"question":"How do many AI systems learn to recognize patterns?","options":["By learning from examples and data","By understanding every situation like a person","By using a screen color","By avoiding practice examples"],"correctAnswer":0,"explanation":"Examples help an AI system find patterns, but missing or unfair examples can cause problems."}'::jsonb,
    '{"question":"Which prompt is most likely to produce a useful study explanation?","options":["Explain photosynthesis to a Grade 7 student in five steps with one example","Tell me science","Write anything","Give me all facts"],"correctAnswer":0,"explanation":"A clear task, audience, details, and format help guide the result."}'::jsonb,
    '{"question":"What should a team do before comparing its prompt results?","options":["Agree on what success means and share the work","Let one person decide everything","Change the goal after seeing each answer","Choose the longest response"],"correctAnswer":0,"explanation":"Shared goals and roles help teams compare results fairly and explain their choices."}'::jsonb,
    '{"question":"After an AI tool creates something, what is a responsible next step?","options":["Check it, improve it, and explain your choices","Assume it is correct because it sounds confident","Hide mistakes","Copy it without reading"],"correctAnswer":0,"explanation":"People remain responsible for checking and improving AI-assisted work."}'::jsonb,
    '{"question":"Which prompt detail can help guide an image generator?","options":["Subject, setting, style, lighting, and composition","A private password","Several unrelated tasks","No description"],"correctAnswer":0,"explanation":"Specific visual details give the tool clearer direction. You may still need to iterate."}'::jsonb,
    '{"question":"What helps keep an AI advertisement responsible?","options":["Use honest claims that fit the audience","Promise a fictional product can do anything","Hide who the message is for","Add details the team cannot support"],"correctAnswer":0,"explanation":"Advertising should be clear and honest, even when the product is fictional."}'::jsonb,
    '{"question":"Which feedback is most useful to another team?","options":["Name a specific choice and explain its effect","Say only ‘good job’","Make fun of the presenter","Give no reason"],"correctAnswer":0,"explanation":"Kind, specific feedback tells creators what is clear and what they can improve."}'::jsonb,
    '{"question":"What should you do with an important AI-generated claim?","options":["Check it using a reliable source and keep private details out of prompts","Share it immediately","Trust confident wording","Upload a friend’s private messages"],"correctAnswer":0,"explanation":"AI can make mistakes. Protect privacy and check important claims with reliable sources."}'::jsonb,
    '{"question":"Why test an AI-assisted program after it looks finished?","options":["To find problems and improve how it works","To prove it can never fail","To avoid listening to users","To make it look longer"],"correctAnswer":0,"explanation":"Testing with examples reveals bugs and helps guide improvements."}'::jsonb,
    '{"question":"What is a good starting point for a mini project?","options":["Choose a small problem, an audience, and a way to test the idea","Add as many features as possible","Start without a goal","Use classmates’ personal details"],"correctAnswer":0,"explanation":"A clear audience and small goal make a prototype easier to build and test."}'::jsonb,
    '{"question":"Which human skill remains important when using AI at work?","options":["Communication, creativity, and careful judgment","Copying without checking","Sharing private information","Ignoring other people"],"correctAnswer":0,"explanation":"People use human skills to make thoughtful decisions and work well with others."}'::jsonb
  ];
begin
  select id into three_id from public.courses where slug='3-day-hands-on-ai';
  if three_id is null then raise exception 'Existing 3-Day course was not found'; end if;
  for m in select id,module_order,title from public.modules where course_id=three_id order by module_order loop
    q := questions[m.module_order + 1];
    if q is null then raise exception '3-Day course module ordering is incomplete'; end if;
    insert into public.module_pages(module_id,title,page_type,content,page_order,is_required,publication_state)
    values(m.id,'Knowledge Check','MCQ',q,3,true,'PUBLISHED')
    on conflict(module_id,page_order) do update set title=excluded.title,page_type=excluded.page_type,content=excluded.content,is_required=true,publication_state='PUBLISHED',updated_at=now();
    insert into public.module_pages(module_id,title,page_type,content,page_order,is_required,publication_state)
    values(m.id,'Module Complete','INTRODUCTION',jsonb_build_object('body','You completed this module. Take a moment to think about what you learned and how you could use it.'),4,true,'PUBLISHED')
    on conflict(module_id,page_order) do update set title=excluded.title,page_type=excluded.page_type,content=excluded.content,is_required=true,publication_state='PUBLISHED',updated_at=now();
  end loop;
end $$;


