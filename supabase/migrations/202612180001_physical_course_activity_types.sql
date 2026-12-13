alter table public.module_pages
  drop constraint if exists module_pages_page_type_check;

alter table public.module_pages
  add constraint module_pages_page_type_check
  check (page_type in (
    'INTRODUCTION', 'EXPLANATION', 'MCQ', 'IMAGE_SELECTION', 'FILL_BLANKS',
    'MATCHING', 'DISCUSSION', 'PRACTICAL_ACTIVITY', 'NOTES',
    'GROUP_PLANNING', 'GROUP_SUBMISSION'
  ));
