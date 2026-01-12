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

  const { data: tools, error } = await client
    .from('tools')
    .select('id, name, description, created_at, updated_at, teacher_tools ( disabled, teacher_id )')

  if (error) {
    redirect('/error')
  }

  // Filter out tools disabled for this teacher (defense-in-depth with RLS)
  const visibleTools =
    tools?.filter((tool) => {
      const disabledEntry = tool.teacher_tools?.find(
        (tt) => tt.teacher_id === teacher.id && tt.disabled,
      )
      return !disabledEntry
    }) ?? []

  const organizationName = teacher.organizations?.name ?? 'Your Organization'

  return (
    <>
      <AppHeader isAdmin={isAdmin} />
      <ToolList
        tools={visibleTools}
        teacherName={teacher.name}
        organizationName={organizationName}
        teacherActive={teacher.active ?? true}
      />
    </>
  )
}
