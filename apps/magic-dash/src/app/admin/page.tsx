import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/server";
import { AppHeader } from "@/app/components/AppHeader";
import { TeacherList } from "./TeacherList";

export default async function AdminPage() {
  const client = await createClient();
  const {
    data: { user },
  } = await client.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: admin } = await client
    .from("admins")
    .select("id, name, email, organization_id, organizations ( id, name )")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!admin) {
    return (
      <>
        <AppHeader />
        <div className="mx-auto w-full max-w-5xl px-4 py-10">
          <h1 className="text-2xl font-semibold">Admin access required</h1>
          <p className="mt-2 text-sm text-gray-600">
            This account is not assigned as an admin. If you are a teacher,
            visit your tools dashboard.
          </p>
          <Link className="mt-4 inline-flex text-sm font-semibold underline" href="/tools">
            Go to Tools
          </Link>
        </div>
      </>
    );
  }

  const { data: teachers, error } = await client
    .from("teachers")
    .select("id, name, email, active, organization_id")
    .eq("organization_id", admin.organization_id)
    .order("name");

  if (error) {
    redirect("/error");
  }

  const organizationName = admin.organizations?.name ?? "Your Organization";

  return (
    <>
      <AppHeader />
      <TeacherList
        teachers={teachers ?? []}
        organizationName={organizationName}
      />
    </>
  );
}
