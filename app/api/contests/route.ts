import { parseKst } from "@/lib/kst";
import { supabaseServer } from "@/lib/supabase/server";

const MIN_MS = 6 * 60 * 1000;
const MAX_MS = 24 * 60 * 60 * 1000;

/**
 * 대회를 만든다.
 *
 * 시각은 브라우저가 보낸 글자를 한국 시각으로 읽는다. 브라우저의 시간대나
 * 브라우저가 계산한 UTC 값을 믿지 않는다(공고 2.2절 5번, 2.6.10항).
 * 역할과 길이 검사는 여기서 한 번, qz_contests 의 정책과 제약에서 또 한 번 걸린다.
 */
export async function POST(request: Request) {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "로그인이 필요합니다" }, { status: 401 });

  const { data: profile } = await supabase
    .from("qz_profiles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profile?.role !== "setter") {
    return Response.json({ error: "출제자만 대회를 열 수 있습니다" }, { status: 403 });
  }

  let body: { title?: unknown; starts?: unknown; ends?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "본문을 읽을 수 없습니다" }, { status: 400 });
  }

  const title = String(body.title ?? "").trim();
  if (!title) return Response.json({ error: "대회 이름을 적어야 합니다" }, { status: 400 });

  let startsAt: Date;
  let endsAt: Date;
  try {
    startsAt = parseKst(String(body.starts ?? ""));
    endsAt = parseKst(String(body.ends ?? ""));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }

  const length = endsAt.getTime() - startsAt.getTime();
  if (length < MIN_MS || length > MAX_MS) {
    return Response.json(
      { error: "대회 길이는 6분 이상 24시간 이하여야 합니다" },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from("qz_contests")
    .insert({
      setter_id: user.id,
      title,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    })
    .select("id")
    .single();

  if (error) return Response.json({ error: error.message }, { status: 400 });

  return Response.json({ id: data.id });
}
