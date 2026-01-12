import { redirect } from 'next/navigation'
import { createClient } from '@/utils/server'
import { AppHeader } from '@/app/components/AppHeader'
import { TeacherList } from './TeacherList'
import { ToolList } from './ToolList'

export default async function AdminPage() {
  const client = await createClient()
  const {
    data: { user },
  } = await client.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: admin } = await client
    .from('admins')
    .select('id, name, organization_id, organizations ( id, name )')
    .eq('user_id', user.id)
    .maybeSingle()

  if (!admin) {
    redirect('/tools')
  }

  const { data: teachers, error: teachersError } = await client
    .from('teachers')
    .select('id, name, email, active, teacher_grade_levels ( grade_level ), teacher_tools ( tool_id, disabled )')
    .eq('organization_id', admin.organization_id)
    .order('name')

  if (teachersError) {
    redirect('/error')
  }

  // Tools are global (not org-scoped)
  const { data: tools, error: toolsError } = await client
    .from('tools')
    .select('id, name, description, tool_grade_levels ( grade_level )')
    .order('name')

  if (toolsError) {
    redirect('/error')
  }

  const organizationName = admin.organizations?.name ?? 'Your Organization'

  return (
    <>
      <AppHeader isAdmin />
      <ToolList tools={tools ?? []} />
      <TeacherList
        teachers={teachers ?? []}
        organizationName={organizationName}
        allTools={tools ?? []}
      />
    </>
  )
}
