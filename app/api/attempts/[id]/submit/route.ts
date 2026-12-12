import { supabaseServer } from "@/lib/supabase/server";

/**
 * 답안 제출(공고 2.2절 5번).
 *
 * 점수도 지각 여부도 브라우저가 보낸 값을 쓰지 않는다. 본문을 읽지 않는다.
 * 계산은 전부 qz_submit 안에서 서버 시각(now())으로 한다.
 * 제한 시간이 지난 뒤 낸 답안도 접수하되 지각으로 기록한다.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();

  const { data, error } = await supabase.rpc("qz_submit", { p_attempt: id });
  if (error) return Response.json({ error: error.message }, { status: 403 });

  const attempt = data as { score: number; is_late: boolean };
  return Response.json({ score: attempt.score, late: attempt.is_late });
}
