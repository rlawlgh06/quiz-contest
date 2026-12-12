import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AttemptForm, { type ShownQuestion } from "@/components/AttemptForm";
import { LIMIT_SECONDS } from "@/lib/scoring";
import type { ChoiceOrder } from "@/lib/shuffle";
import { currentUser, supabaseServer } from "@/lib/supabase/server";

type QuestionRow = { id: string; body: string; choices: string[] };

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await currentUser();
  if (!user) redirect(`/contests/${id}`);

  const supabase = await supabaseServer();

  // 본인 응시만 보인다. RLS 가 그렇게 돼 있다.
  const { data: attempt } = await supabase
    .from("qz_attempts")
    .select("id, started_at, submitted_at, leave_count, question_order, choice_order")
    .eq("contest_id", id)
    .eq("player_id", user.id)
    .maybeSingle();

  // 응시를 시작하지 않았으면 대회 화면으로 돌려보낸다. 여기서 새 응시를 만들지 않는다.
  if (!attempt) redirect(`/contests/${id}`);

  const { data: contest } = await supabase
    .from("qz_contests_public")
    .select("id, title")
    .eq("id", id)
    .maybeSingle();
  if (!contest) notFound();

  // 응시를 시작한 사람에게만 보이는 뷰다. 정답은 들어 있지 않다.
  const { data: rows } = await supabase
    .from("qz_questions_public")
    .select("id, body, choices")
    .eq("contest_id", id);

  const byId = new Map((rows ?? []).map((q) => [q.id, q as QuestionRow]));
  const choiceOrder = attempt.choice_order as ChoiceOrder;

  // 응시 행에 적어 둔 순서대로 늘어놓는다. 새로 고쳐도 같은 순서가 나온다.
  const questions: ShownQuestion[] = (attempt.question_order as string[])
    .map((qid) => {
      const q = byId.get(qid);
      if (!q) return null;
      const order = choiceOrder[qid] ?? [1, 2, 3, 4];
      return {
        id: qid,
        body: q.body,
        // 자리 p 에 보여 줄 글은 섞기 전 order[p-1] 번 선택지다.
        choices: order.map((original) => q.choices[original - 1] ?? ""),
      };
    })
    .filter((q): q is ShownQuestion => q !== null);

  // 이어 풀 때 고른 것을 되살린다. 저장된 값은 섞기 전 번호라 자리로 되돌린다.
  const { data: saved } = await supabase
    .from("qz_responses")
    .select("question_id, choice")
    .eq("attempt_id", attempt.id);

  const picks: Record<string, number> = {};
  for (const r of saved ?? []) {
    const order = choiceOrder[r.question_id];
    const position = order ? order.indexOf(r.choice) + 1 : 0;
    if (position > 0) picks[r.question_id] = position;
  }

  return (
    <>
      <h1>{contest.title}</h1>
      <AttemptForm
        attemptId={attempt.id}
        contestId={id}
        questions={questions}
        picks={picks}
        leaveCount={attempt.leave_count}
        startedAt={attempt.started_at}
        submittedAt={attempt.submitted_at}
        limitSeconds={LIMIT_SECONDS}
      />
      <p>
        <Link href={`/contests/${id}`}>대회 화면으로</Link>
      </p>
    </>
  );
}
