import { toOriginalChoice, type ChoiceOrder } from "@/lib/shuffle";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * 고른 선택지 하나를 저장한다.
 *
 * 화면은 「몇 번째 자리를 골랐는지」만 보낸다. 섞기 전 번호로 되돌리는 일은 여기서 한다
 * (공고 2.7.3항: qz_responses.choice 는 섞기 전 번호).
 * 되돌리는 표는 응시 행에 있고, 그 행은 본인만 읽는다.
 *
 * 제출한 뒤에는 저장되지 않는다. qz_responses 의 정책이 submitted_at is null 을 본다.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();

  const body = await request.json().catch(() => null);
  const questionId = String(body?.questionId ?? "");
  const position = Number(body?.position);
  if (!questionId || !Number.isInteger(position) || position < 1 || position > 4) {
    return Response.json({ error: "고른 자리가 올바르지 않습니다" }, { status: 400 });
  }

  const { data: attempt } = await supabase
    .from("qz_attempts")
    .select("id, choice_order, submitted_at")
    .eq("id", id)
    .maybeSingle();
  if (!attempt) return Response.json({ error: "내 응시가 아닙니다" }, { status: 403 });
  if (attempt.submitted_at) {
    return Response.json({ error: "이미 제출한 응시입니다" }, { status: 403 });
  }

  let choice: number;
  try {
    choice = toOriginalChoice(attempt.choice_order as ChoiceOrder, questionId, position);
  } catch {
    return Response.json({ error: "이 응시의 문항이 아닙니다" }, { status: 400 });
  }

  const { error } = await supabase
    .from("qz_responses")
    .upsert({ attempt_id: id, question_id: questionId, choice }, { onConflict: "attempt_id,question_id" });

  if (error) return Response.json({ error: error.message }, { status: 403 });
  return Response.json({ saved: true });
}
