import { checkApproval } from "@/lib/approval";
import { guardSetter } from "@/lib/setter";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * 초안을 승인한다.
 *
 * 조건 검사는 클라이언트가 보낸 값이 아니라 DB 에 저장된 문항과 그 대회의 자료로 한다.
 * 여기를 지나도 qz_questions 의 트리거가 같은 조건을 한 번 더 본다(공고 2.4절).
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();

  const { data: question } = await supabase
    .from("qz_questions")
    .select("id, contest_id, body, choices, approved, criterion, evidence, evidence_source")
    .eq("id", id)
    .maybeSingle();

  if (!question) return Response.json({ error: "내 대회의 문항이 아닙니다" }, { status: 403 });
  if (question.approved) {
    return Response.json({ error: "이미 승인한 문항입니다" }, { status: 409 });
  }

  const guard = await guardSetter(question.contest_id);
  if (!guard.ok) return Response.json({ error: guard.error }, { status: guard.status });

  const verdict = checkApproval(
    {
      body: question.body,
      choices: question.choices,
      criterion: question.criterion,
      evidence: question.evidence,
      evidenceSource: question.evidence_source,
    },
    guard.sourceText,
  );

  if (!verdict.ok) return Response.json({ error: verdict.reason }, { status: 400 });

  const { error } = await supabase.from("qz_questions").update({ approved: true }).eq("id", id);
  if (error) return Response.json({ error: error.message }, { status: 400 });

  return Response.json({ ok: true });
}
