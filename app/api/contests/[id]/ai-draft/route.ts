import { draftQuestions } from "@/lib/openrouter";
import { guardSetter } from "@/lib/setter";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * 자료로 문항 초안을 만든다(공고 2.5절 1번).
 *
 * 만들어진 초안도 approved = false 로 들어간다. 손으로 넣은 초안과 똑같이 승인 4조건을 거친다.
 * AI 가 실패해도 앱은 멈추지 않는다. 부르는 쪽이 「실패」를 보여 주고 손으로 넣는 칸을 안내한다.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guard = await guardSetter(id);
  if (!guard.ok) return Response.json({ error: guard.error }, { status: guard.status });

  if (!guard.sourceText.trim()) {
    return Response.json({ error: "먼저 대회의 자료를 저장해야 합니다" }, { status: 400 });
  }

  let drafts;
  try {
    drafts = await draftQuestions(guard.sourceText);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }

  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from("qz_questions")
    .insert(
      drafts.map((d) => ({
        contest_id: id,
        body: d.body,
        choices: d.choices,
        correct_choice: d.correct,
        criterion: d.criterion,
        evidence: d.evidence,
        evidence_source: d.evidenceSource,
        // approved 는 기본값 false. AI 초안도 승인을 거쳐야 쓰인다.
      })),
    )
    .select("id");

  if (error) return Response.json({ error: error.message }, { status: 400 });
  return Response.json({ count: data.length });
}
