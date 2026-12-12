import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

/**
 * 서버에서 쓰는 Supabase 클라이언트.
 *
 * 요청을 보낸 사용자의 토큰(쿠키)으로 만든다. secret 키를 쓰지 않는다.
 * 그래야 서버 코드에도 RLS 가 그대로 걸린다(docs/DESIGN.md 1.1).
 * secret 키로 붙으면 RLS 가 통째로 무시되어 「7장과 8장을 함께 쓴다」가 거짓이 된다.
 */
export async function supabaseServer() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            for (const { name, value, options } of toSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. proxy.ts 가 세션을 새로 고친다.
          }
        },
      },
    },
  );
}

export type Profile = { user_id: string; display_name: string; role: "setter" | "player" };

/** 지금 로그인한 사용자와 그 프로필. 둘 다 없을 수 있다. */
export async function currentUser() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { user: null, profile: null as Profile | null };

  const { data: profile } = await supabase
    .from("qz_profiles")
    .select("user_id, display_name, role")
    .eq("user_id", user.id)
    .maybeSingle();

  return { user, profile: (profile as Profile) ?? null };
}
