import { redirect } from 'next/navigation'
import { createClient } from '@/utils/server'
import { AppHeader } from '@/app/components/AppHeader'
import { TeacherList } from './TeacherList'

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

  const { data: teachers, error } = await client
    .from('teachers')
    .select('id, name, email, active, organization_id')
    .eq('organization_id', admin.organization_id)
    .order('name')

  if (error) {
    redirect('/error')
  }

  const organizationName = admin.organizations?.name ?? 'Your Organization'

  return (
    <>
      <AppHeader isAdmin />
      <TeacherList teachers={teachers ?? []} organizationName={organizationName} />
    </>
  )
}
