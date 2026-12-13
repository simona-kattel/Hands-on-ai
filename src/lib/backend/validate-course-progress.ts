import type { SupabaseClient } from '@supabase/supabase-js'

type Identity = { studentId?: string; guestStudentId?: string }
type ModulePage = { id: string; title?: string; page_type: string; content: Record<string, any>; is_required: boolean }
type CourseModule = { id: string; module_pages: ModulePage[] }

export async function validateCompletedModules(
  db: SupabaseClient,
  enrollmentId: string,
  modules: CourseModule[],
  completedModules: number[],
  responses: Record<string, string>,
  state: Record<string, any>,
  identity: Identity,
): Promise<boolean> {
  for (const index of completedModules) {
    const module = modules[index]
    if (!module) return false
    for (const page of module.module_pages || []) {
      if (!page.is_required) continue
      const key = page.id
      if (page.page_type === 'IMAGE_SELECTION' && (!Array.isArray(page.content?.options) || /human.*ai|ai.*human/i.test(page.title || ''))) continue
      if (page.page_type === 'MCQ' || page.page_type === 'IMAGE_SELECTION') {
        const selected = Number(state[`${key}:selection`])
        if (selected !== Number(page.content?.correctAnswer) || state[`${key}:answered`] !== true) return false
      } else if (page.page_type === 'FILL_BLANKS') {
        if (state[`${key}:answered`] !== true || state[`${key}:correct`] !== true) return false
      } else if (page.page_type === 'MATCHING') {
        const pairs = Array.isArray(page.content?.pairs) ? page.content.pairs : []
        const matches = state[`${key}:matches`] || {}
        if (Object.keys(matches).length !== pairs.length || pairs.some((pair: Record<string, string>, pairIndex: number) => matches[pairIndex] !== pair.right)) return false
      } else if (page.page_type === 'DISCUSSION' || page.page_type === 'PRACTICAL_ACTIVITY') {
        if (!String(responses[key] || '').trim()) return false
      } else if (page.page_type === 'GROUP_PLANNING') {
        const groupId = state.groupId
        const submissionId = state.groupPlanSubmissionId
        if (typeof groupId !== 'string' || typeof submissionId !== 'string') return false
        let membershipQuery = db.from('group_members').select('id').eq('group_id', groupId)
        let submissionQuery = db.from('group_submissions').select('id').eq('id', submissionId).eq('group_id', groupId).eq('enrollment_id', enrollmentId).eq('submission_status', 'DRAFT')
        if (identity.guestStudentId) {
          membershipQuery = membershipQuery.eq('guest_student_id', identity.guestStudentId)
          submissionQuery = submissionQuery.eq('submitted_by_guest_id', identity.guestStudentId)
        } else if (identity.studentId) {
          membershipQuery = membershipQuery.eq('student_id', identity.studentId)
          submissionQuery = submissionQuery.eq('submitted_by', identity.studentId)
        } else return false
        const [{ data: membership }, { data: submission }] = await Promise.all([membershipQuery.maybeSingle(), submissionQuery.maybeSingle()])
        if (!membership || !submission) return false
      } else if (page.page_type === 'GROUP_SUBMISSION') {
        if (typeof state.groupId !== 'string') return false
        let membershipQuery = db.from('group_members').select('id').eq('group_id', state.groupId)
        if (identity.guestStudentId) membershipQuery = membershipQuery.eq('guest_student_id', identity.guestStudentId)
        else if (identity.studentId) membershipQuery = membershipQuery.eq('student_id', identity.studentId)
        else return false
        const [{ data: membership }, { data: submitted }] = await Promise.all([
          membershipQuery.maybeSingle(),
          db.from('group_submissions').select('id').eq('group_id', state.groupId).eq('enrollment_id', enrollmentId).eq('submission_status', 'SUBMITTED').limit(1).maybeSingle(),
        ])
        if (!membership || !submitted) return false
      }
    }
  }
  return true
}
