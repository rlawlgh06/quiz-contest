import { redirect } from "next/navigation";
import RoleForm from "@/components/RoleForm";
import { currentUser } from "@/lib/supabase/server";

export default async function RolePage() {
  const { user, profile } = await currentUser();
  if (!user) redirect("/login");
  // 이미 정했으면 다시 정할 수 없다.
  if (profile) redirect("/");
  return (
    <>
      <h2>역할 정하기</h2>
      <RoleForm />
    </>
  );
}
