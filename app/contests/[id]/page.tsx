import Link from "next/link";
import { notFound } from "next/navigation";
import SetterPanel, { type Question } from "@/components/SetterPanel";
import StartAttempt from "@/components/StartAttempt";
import AttemptList, { type AttemptRow } from "@/components/AttemptList";
import Leaderboard from "@/components/Leaderboard";
import MyAnswers, { type AnswerRow } from "@/components/MyAnswers";
import type { LeaderRow } from "@/lib/scoring";
import type { ChoiceOrder } from "@/lib/shuffle";
import { currentUser, supabaseServer } from "@/lib/supabase/server";
import { kstText, phaseOf } from "@/lib/format";

type MyAttempt = {
  id: string;
  submitted_at: string | null;
  score: number | null;
  choice_order: ChoiceOrder;
};

type Row = {
  id: string;
  setter_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
};

export default async function ContestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, profile } = await currentUser();
  const supabase = await supabaseServer();

  // 외부인도 보는 화면이다. 자료가 빠진 뷰로 읽는다(공고 2.1절).
  const { data } = await supabase
    .from("qz_contests_public")
    .select("id, setter_id, title, starts_at, ends_at")
    .eq("id", id)
    .maybeSingle();

  if (!data) notFound();
  const contest = data as Row;
  const now = Date.now();
  const phase = phaseOf(contest.starts_at, contest.ends_at, now);
  const mine = user?.id === contest.setter_id;
  const openForEditing = mine && now < Date.parse(contest.starts_at);

  // 자료와 문항은 그 대회의 출제자만 읽는다. RLS 가 그렇게 막아 둔 표다.
  let sourceText = "";
  let questions: Question[] = [];
  if (mine) {
    const [{ data: own }, { data: rows }] = await Promise.all([
      supabase.from("qz_contests").select("source_text").eq("id", id).maybeSingle(),
      supabase
        .from("qz_questions")
        .select("id, body, choices, correct_choice, approved, criterion, evidence, evidence_source")
        .eq("contest_id", id)
        .order("created_at", { ascending: true }),
    ]);
    sourceText = own?.source_text ?? "";
    questions = (rows ?? []) as Question[];
  }

  // 출제자는 자기 대회의 응시 목록을 본다. 뷰 안에서 setter_id 를 보므로 남의 대회는 안 나온다.
  let attemptRows: AttemptRow[] = [];
  if (mine) {
    const { data: rows } = await supabase
      .from("qz_attempt_list")
      .select("id, display_name, leave_count, submitted_at, is_late, score")
      .eq("contest_id", id)
      .order("started_at", { ascending: true });
    attemptRows = (rows ?? []) as AttemptRow[];
  }

  // 내 응시가 있는지 본다. RLS 때문에 남의 응시는 애초에 보이지 않는다.
  let myAttempt: MyAttempt | null = null;
  if (user) {
    const { data: a } = await supabase
      .from("qz_attempts")
      .select("id, submitted_at, score, choice_order")
      .eq("contest_id", id)
      .eq("player_id", user.id)
      .maybeSingle();
    myAttempt = (a as MyAttempt | null) ?? null;
  }

  // 순위표. 뷰가 제한 시간 안에 낸 응시만 돌려준다. 로그인하지 않아도 보인다.
  const { data: board } = await supabase
    .from("qz_leaderboard")
    .select("display_name, score, elapsed")
    .eq("contest_id", id);
  const leaderRows: LeaderRow[] = (board ?? []).map((r) => ({
    displayName: r.display_name,
    score: r.score,
    elapsed: r.elapsed,
  }));

  // 내 답안. 제출한 뒤에만 보여 준다.
  let answerRows: AnswerRow[] = [];
  if (myAttempt?.submitted_at) {
    const [{ data: qs }, { data: mine }, { data: keys }] = await Promise.all([
      supabase.from("qz_questions_public").select("id, body, choices").eq("contest_id", id),
      supabase.from("qz_responses").select("question_id, choice").eq("attempt_id", myAttempt.id),
      // 정답 공개 시각 전에는 이 뷰가 한 행도 돌려주지 않는다.
      supabase.from("qz_answers_public").select("id, correct_choice").eq("contest_id", id),
    ]);

    const correct = new Map((keys ?? []).map((k) => [k.id, k.correct_choice]));
    const picked = new Map((mine ?? []).map((r) => [r.question_id, r.choice]));
    answerRows = (qs ?? []).map((q) => {
      const my = picked.get(q.id);
      const answer = correct.get(q.id);
      return {
        questionId: q.id,
        body: q.body,
        myChoiceText: my ? (q.choices[my - 1] ?? "") : "고르지 않음",
        correctChoiceText: answer ? (q.choices[answer - 1] ?? "") : null,
      };
    });
  }

  // 응시 시작 단추는 응시자에게, 진행 중일 때만, 아직 응시하지 않았을 때만 보인다.
  // 출제자는 자기 대회든 남의 대회든 응시할 수 없다(공고 2.1절).
  const canStart = profile?.role === "player" && phase === "진행 중" && !myAttempt;

  return (
    <>
      <h1>{contest.title}</h1>
      <dl>
        <dt>상태</dt>
        <dd>{phase}</dd>
        <dt>시작 시각</dt>
        <dd>{kstText(contest.starts_at)}</dd>
        <dt>종료 시각</dt>
        <dd>{kstText(contest.ends_at)}</dd>
      </dl>

      {mine && !openForEditing ? (
        <p>
          시작 시각이 지나 이 대회의 자료와 문항은 고칠 수 없습니다. 승인한 문항{" "}
          {questions.filter((q) => q.approved).length}개로 치릅니다.
        </p>
      ) : null}

      {openForEditing ? (
        <SetterPanel contestId={contest.id} initialSource={sourceText} questions={questions} />
      ) : null}

      {mine ? <AttemptList rows={attemptRows} /> : null}

      {canStart ? <StartAttempt contestId={contest.id} /> : null}

      {myAttempt && !myAttempt.submitted_at ? (
        <p>
          {/* 이어 푸는 단추에는 start-attempt 를 붙이지 않는다(공고 2.6.6항). */}
          <Link href={`/contests/${contest.id}/attempt`}>이어 풀기</Link>
        </p>
      ) : null}

      {myAttempt?.submitted_at ? <MyAnswers score={myAttempt.score} rows={answerRows} /> : null}

      <Leaderboard rows={leaderRows} />

      <p>
        <Link href="/">대회 목록으로</Link>
      </p>
    </>
  );
}
