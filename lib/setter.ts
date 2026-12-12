import { supabaseServer } from "@/lib/supabase/server";

export type Guard =
  | { ok: false; status: number; error: string }
  | { ok: true; userId: string; sourceText: string };

/**
 * 출제자 본인이고, 아직 시작 시각 전인지 본다.
 *
 * 시작 시각이 지나면 문항·정답·시각을 고칠 수 없고 추가·삭제·승인·승인 취소도 못 한다
 * (공고 2.2절 3번). 이 판정은 서버 시각으로 한다.
 * 여기를 지나도 RLS 의 같은 조건이 한 번 더 걸린다.
 */
export async function guardSetter(contestId: string): Promise<Guard> {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, status: 401, error: "로그인이 필요합니다" };

  // qz_contests 는 그 대회의 출제자에게만 보인다. 안 보이면 남의 대회다.
  const { data: contest } = await supabase
    .from("qz_contests")
    .select("id, starts_at, source_text")
    .eq("id", contestId)
    .maybeSingle();

  if (!contest) return { ok: false, status: 403, error: "내가 연 대회가 아닙니다" };

  if (Date.parse(contest.starts_at) <= Date.now()) {
    return { ok: false, status: 403, error: "시작 시각이 지난 대회는 고칠 수 없습니다" };
  }

  return { ok: true, userId: user.id, sourceText: contest.source_text ?? "" };
}
