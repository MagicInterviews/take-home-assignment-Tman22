import { AppHeader } from '@/app/components/AppHeader'
import { createClient } from '@/utils/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ToolList } from './ToolList'

export default async function ToolsPage() {
  const client = await createClient()
  const {
    data: { user },
  } = await client.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // Check if user is also an admin (for consistent nav)
  const { data: admin } = await client
    .from('admins')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle()

  const isAdmin = !!admin

  const result = await client
    .from('teachers')
    .select('id, name, active, organization_id, organizations ( name )')
    .eq('user_id', user.id)
    .maybeSingle()

  const { data: teacher } = result

  if (!teacher) {
    return (
      <>
        <AppHeader isAdmin={isAdmin} />
        <div className="mx-auto w-full max-w-5xl px-4 py-10">
          <h1 className="text-2xl font-semibold">Teacher access required</h1>
          <p className="mt-2 text-sm text-gray-600">
            This account is not assigned as a teacher. If you are an admin, visit the admin
            dashboard.
          </p>
          <Link className="mt-4 inline-flex text-sm font-semibold underline" href="/admin">
            Go to Admin
          </Link>
        </div>
      </>
    )
  }

  // Fetch tools with grade levels
  const { data: tools, error: toolsError } = await client
    .from('tools')
    .select('id, name, description, teacher_tools ( disabled, teacher_id ), tool_grade_levels ( grade_level )')

  if (toolsError) {
    redirect('/error')
  }

  // Fetch teacher's assigned grade levels
  const { data: teacherGrades } = await client
    .from('teacher_grade_levels')
    .select('grade_level')
    .eq('teacher_id', teacher.id)

  const teacherGradeSet = new Set(teacherGrades?.map((g) => g.grade_level) ?? [])

  // Filter out tools disabled for this teacher (defense-in-depth with RLS)
  const enabledTools =
    tools?.filter((tool) => {
      const disabledEntry = tool.teacher_tools?.find(
        (tt) => tt.teacher_id === teacher.id && tt.disabled,
      )
      return !disabledEntry
    }) ?? []

  // Filter by grade-level ACCESS (exclusive model)
  const accessibleTools = enabledTools.filter((tool) => {
    const toolGrades = tool.tool_grade_levels?.map((g) => g.grade_level) ?? []

    // Tool has no grades assigned = visible to all (fallback)
    if (toolGrades.length === 0) return true

    // Teacher has no grades assigned = sees all tools (fallback)
    if (teacherGradeSet.size === 0) return true

    // Must have at least one matching grade
    return toolGrades.some((grade) => teacherGradeSet.has(grade))
  })

  const organizationName = teacher.organizations?.name ?? 'Your Organization'

  return (
    <>
      <AppHeader isAdmin={isAdmin} />
      <ToolList
        tools={accessibleTools}
        teacherName={teacher.name}
        organizationName={organizationName}
        teacherActive={teacher.active ?? true}
        teacherGrades={[...teacherGradeSet]}
      />
    </>
  )
}
