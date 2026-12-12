import Link from "next/link";
import LoginForm from "@/components/LoginForm";
import LogoutButton from "@/components/LogoutButton";
import { currentUser } from "@/lib/supabase/server";

const ROLE_LABEL = { setter: "출제자", player: "응시자" } as const;

export default async function Home() {
  const { user, profile } = await currentUser();

  return (
    <>
      <h1>퀴즈 대회</h1>

      {user ? (
        <section>
          <p>
            {profile ? (
              <>
                {profile.display_name} ({ROLE_LABEL[profile.role]}) 으로 로그인했습니다.
              </>
            ) : (
              <>
                역할을 아직 정하지 않았습니다. <Link href="/role">역할 정하기</Link>
              </>
            )}
          </p>
          <LogoutButton />
        </section>
      ) : (
        <LoginForm />
      )}

      <section>
        <h2>대회 목록</h2>
        <p>아직 열린 대회가 없습니다.</p>
      </section>
    </>
  );
}
