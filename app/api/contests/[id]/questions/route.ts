import { guardSetter } from "@/lib/setter";
import { supabaseServer } from "@/lib/supabase/server";

/** 문항을 초안으로 저장한다. 저장만으로는 대회에 쓰이지 않는다(공고 2.2절 2번). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guard = await guardSetter(id);
  if (!guard.ok) return Response.json({ error: guard.error }, { status: guard.status });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "본문을 읽을 수 없습니다" }, { status: 400 });
  }

  const text = (v: unknown) => String(v ?? "").trim();
  const questionBody = text(body.body);
  const choices = Array.isArray(body.choices) ? body.choices.map(text) : [];
  const correct = Number(body.correct);

  if (!questionBody) return Response.json({ error: "본문을 적어야 합니다" }, { status: 400 });
  if (choices.length !== 4 || choices.some((c) => !c)) {
    return Response.json({ error: "선택지 4개를 모두 적어야 합니다" }, { status: 400 });
  }
  if (new Set(choices).size !== 4) {
    return Response.json({ error: "선택지 4개는 서로 달라야 합니다" }, { status: 400 });
  }
  if (!Number.isInteger(correct) || correct < 1 || correct > 4) {
    return Response.json({ error: "정답은 1~4 중 하나여야 합니다" }, { status: 400 });
  }

  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from("qz_questions")
    .insert({
      contest_id: id,
      body: questionBody,
      choices,
      correct_choice: correct,
      criterion: text(body.criterion),
      evidence: text(body.evidence),
      evidence_source: text(body.evidenceSource),
      // approved 는 기본값 false 다. 승인은 따로 거친다.
    })
    .select("id")
    .single();

  if (error) return Response.json({ error: error.message }, { status: 400 });
  return Response.json({ id: data.id });
}
