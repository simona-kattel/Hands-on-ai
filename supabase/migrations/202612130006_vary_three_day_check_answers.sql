-- Keep knowledge-check questions balanced so students cannot use a fixed
-- answer-position pattern.
with answers(module_order, options, correct_answer) as (
  values
    (0, '["Assume every smooth picture is AI","Trust the first guess","Check its source and context, and treat visual clues as hints","Look only at the colors"]'::jsonb, 2),
    (1, '["By understanding every situation like a person","By learning from examples and data","By using a screen color","By avoiding practice examples"]'::jsonb, 1),
    (2, '["Tell me science","Write anything","Give me all facts","Explain photosynthesis to a Grade 7 student in five steps with one example"]'::jsonb, 3),
    (3, '["Let one person decide everything","Agree on what success means and share the work","Change the goal after seeing each answer","Choose the longest response"]'::jsonb, 1),
    (6, '["Promise a fictional product can do anything","Hide who the message is for","Use honest claims that fit the audience","Add details the team cannot support"]'::jsonb, 2),
    (9, '["Prove it can never fail","To find problems and improve how it works","To avoid listening to users","To make it look longer"]'::jsonb, 1),
    (10, '["Add as many features as possible","Start without a goal","Choose a small problem, an audience, and a way to test the idea","Use classmates’ personal details"]'::jsonb, 2),
    (11, '["Copying without checking","Sharing private information","Ignoring other people","Communication, creativity, and careful judgment"]'::jsonb, 3)
)
update public.module_pages p
set content=jsonb_set(jsonb_set(p.content,'{options}',answers.options),'{correctAnswer}',to_jsonb(answers.correct_answer)),
    updated_at=now()
from public.modules m, public.courses c, answers
where p.module_id=m.id and m.course_id=c.id and c.slug='3-day-hands-on-ai'
  and m.module_order=answers.module_order and p.page_order=3 and p.title='Knowledge Check';
