import Link from "next/link";
import { notFound } from "next/navigation";
import SetterPanel, { type Question } from "@/components/SetterPanel";
import { currentUser, supabaseServer } from "@/lib/supabase/server";
import { kstText, phaseOf } from "@/lib/format";

type Row = {
  id: string;
  setter_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
};

export default async function ContestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await currentUser();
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

      <p>
        <Link href="/">대회 목록으로</Link>
      </p>
    </>
  );
}
