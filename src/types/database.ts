export type AppRole = 'STUDENT' | 'ADMIN' | 'SUPER_ADMIN'
export type CourseDuration = 1 | 3
export type ContentState = 'DRAFT' | 'PUBLISHED'
export type PageType = 'INTRODUCTION' | 'EXPLANATION' | 'MCQ' | 'IMAGE_SELECTION' | 'MATCHING' | 'DISCUSSION' | 'PRACTICAL_ACTIVITY' | 'NOTES' | 'GROUP_PLANNING' | 'GROUP_SUBMISSION'

export interface CourseRecord {
  id: string
  title: string
  slug: string
  description: string
  duration_days: CourseDuration
  is_active: boolean
  publication_state: ContentState
  created_at: string
  updated_at: string
}

export interface CourseModuleRecord {
  id: string
  course_id: string
  title: string
  description: string
  module_order: number
  publication_state: ContentState
}

export interface ModulePageRecord {
  id: string
  module_id: string
  title: string
  page_type: PageType
  content: Record<string, unknown>
  page_order: number
  is_required: boolean
  publication_state: ContentState
}

export interface ApiErrorResponse { error: string; code?: string }
