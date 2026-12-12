import Link from "next/link";
import { notFound } from "next/navigation";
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
  const mine = user?.id === contest.setter_id;

  return (
    <>
      <h1>{contest.title}</h1>
      <dl>
        <dt>상태</dt>
        <dd>{phaseOf(contest.starts_at, contest.ends_at, now)}</dd>
        <dt>시작 시각</dt>
        <dd>{kstText(contest.starts_at)}</dd>
        <dt>종료 시각</dt>
        <dd>{kstText(contest.ends_at)}</dd>
      </dl>
      {mine ? <p>내가 개최한 대회입니다.</p> : null}
      <p>
        <Link href="/">대회 목록으로</Link>
      </p>
    </>
  );
}
