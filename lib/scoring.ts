// 점수와 순위 계산. 공고 2.2절 5~6번, 2.3절 4번.
// 모두 서버에서만 부른다. 클라이언트가 보낸 점수·시각은 쓰지 않는다.

/** 응시 제한 시간. 모든 응시자 공통 (공고 2.2절 5번). */
export const LIMIT_SECONDS = 300;

export type Response = { questionId: string; choice: number };
export type LeaderRow = { displayName: string; score: number; elapsed: number };
export type RankedRow = LeaderRow & { rank: number };

/** 문제 풀이에 걸린 시간. 초 단위, 소수점 아래 버림 (공고 2.2절 6번). */
export function elapsedSeconds(startedAt: Date, submittedAt: Date): number {
  return Math.floor((submittedAt.getTime() - startedAt.getTime()) / 1000);
}

/** 제한 시간을 넘겼는가. 300초 정각은 아직 지각이 아니다. */
export function isLate(elapsed: number): boolean {
  return elapsed > LIMIT_SECONDS;
}

/** 맞힌 문항 수. 지각 제출은 0점 (공고 2.2절 5번). */
export function scoreOf(
  responses: Response[],
  correct: Record<string, number>,
  late: boolean,
): number {
  if (late) return 0;
  let hit = 0;
  for (const r of responses) {
    if (correct[r.questionId] !== undefined && correct[r.questionId] === r.choice) hit += 1;
  }
  return hit;
}

/**
 * 순위표 정렬과 순위 매기기.
 * 점수 내림차순, 같으면 걸린 시간 오름차순.
 * 점수와 시간이 모두 같으면 같은 순위, 다음 순위는 그 인원만큼 건너뛴다(1, 1, 3).
 */
export function rankRows(rows: LeaderRow[]): RankedRow[] {
  const sorted = [...rows].sort((a, b) => b.score - a.score || a.elapsed - b.elapsed);
  const out: RankedRow[] = [];
  sorted.forEach((row, i) => {
    const prev = i > 0 ? sorted[i - 1] : null;
    const tied = prev !== null && prev.score === row.score && prev.elapsed === row.elapsed;
    out.push({ ...row, rank: tied ? out[i - 1].rank : i + 1 });
  });
  return out;
}
