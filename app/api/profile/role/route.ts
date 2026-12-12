import { supabaseServer } from "@/lib/supabase/server";

/**
 * 역할을 한 번만 정한다.
 *
 * 이 라우트는 사용자 토큰으로 질의하므로 qz_profiles 의 RLS 가 그대로 걸린다.
 * 라우트를 지나쳐 DB 로 바로 보내도 같은 정책에 막힌다(공고 2.4절).
 */
export async function POST(request: Request) {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return Response.json({ error: "로그인이 필요합니다" }, { status: 401 });
  }

  let body: { role?: unknown; displayName?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "본문을 읽을 수 없습니다" }, { status: 400 });
  }

  const role = body.role;
  const displayName = String(body.displayName ?? "").trim();

  if (role !== "setter" && role !== "player") {
    return Response.json({ error: "역할은 setter 또는 player 여야 합니다" }, { status: 400 });
  }
  if (!displayName) {
    return Response.json({ error: "이름을 적어야 합니다" }, { status: 400 });
  }

  const { data: already } = await supabase
    .from("qz_profiles")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (already) {
    return Response.json({ error: "역할은 한 번만 정할 수 있습니다" }, { status: 409 });
  }

  const { error } = await supabase
    .from("qz_profiles")
    .insert({ user_id: user.id, display_name: displayName, role });

  if (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }

  return Response.json({ ok: true });
}
