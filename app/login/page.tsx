import { redirect } from "next/navigation";
import LoginForm from "@/components/LoginForm";
import { currentUser } from "@/lib/supabase/server";

// 공고 2.6.1항: 로그인 칸은 첫 화면이나 /login 화면에 둔다. 둘 다 둔다.
export default async function LoginPage() {
  const { user } = await currentUser();
  if (user) redirect("/");
  return <LoginForm />;
}
