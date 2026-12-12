import Link from "next/link";
import LoginForm from "@/components/LoginForm";
import LogoutButton from "@/components/LogoutButton";
import { currentUser, supabaseServer } from "@/lib/supabase/server";
import { kstText, phaseOf } from "@/lib/format";

const ROLE_LABEL = { setter: "출제자", player: "응시자" } as const;

type Row = { id: string; title: string; starts_at: string; ends_at: string };

export default async function Home() {
  const { user, profile } = await currentUser();
  const supabase = await supabaseServer();

  // 대회 목록은 외부인도 본다. 자료가 빠진 뷰로 읽는다.
  // 쪽 나누기도 개수 제한도 두지 않는다(공고 2.6.1항).
  const { data, error } = await supabase
    .from("qz_contests_public")
    .select("id, title, starts_at, ends_at")
    .order("starts_at", { ascending: false });

  const contests = (data ?? []) as Row[];
  const now = Date.now();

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

        {/* 개최 칸은 이 화면에 없으므로 그 화면으로 가는 링크를 둔다(공고 2.6.3항). */}
        {profile?.role === "setter" ? (
          <p>
            <Link data-testid="contest-new" href="/contests/new">
              대회 개최
            </Link>
          </p>
        ) : null}

        {error ? <p>대회 목록을 읽지 못했습니다: {error.message}</p> : null}

        {contests.length === 0 ? (
          <p>아직 열린 대회가 없습니다.</p>
        ) : (
          <ul>
            {contests.map((c) => (
              <li key={c.id}>
                <Link data-testid="contest-link" href={`/contests/${c.id}`}>
                  {c.title}
                </Link>{" "}
                <span>
                  {phaseOf(c.starts_at, c.ends_at, now)} · {kstText(c.starts_at)} ~{" "}
                  {kstText(c.ends_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
