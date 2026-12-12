import { redirect } from "next/navigation";
import ContestForm from "@/components/ContestForm";
import { currentUser } from "@/lib/supabase/server";

export default async function NewContestPage() {
  const { user, profile } = await currentUser();
  if (!user) redirect("/login");
  // 출제자만 개최한다. 화면에서 막고, 라우트와 RLS 에서 또 막는다(공고 2.4절).
  if (profile?.role !== "setter") redirect("/");

  return (
    <>
      <h2>대회 개최</h2>
      <ContestForm />
    </>
  );
}
