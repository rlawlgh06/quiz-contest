import { rankRows, type LeaderRow } from "@/lib/scoring";

/**
 * 순위표(공고 2.3절 4번, 2.6.8항).
 *
 * rank·score·elapsed 에는 숫자만 쓴다. 「3점」이나 「3/5」로 쓰면 채점 프로그램이 못 읽는다.
 * 제한 시간 안에 낸 응시만 들어 있다. 거르는 일은 qz_leaderboard 뷰가 한다.
 * 로그인하지 않은 사람도 본다.
 */
export default function Leaderboard({ rows }: { rows: LeaderRow[] }) {
  const ranked = rankRows(rows);

  return (
    <section>
      <h2>순위표</h2>
      {ranked.length === 0 ? (
        <p>아직 제한 시간 안에 제출한 사람이 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>순위</th>
              <th>이름</th>
              <th>점수</th>
              <th>걸린 시간(초)</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((r, i) => (
              <tr key={`${r.displayName}-${i}`} data-testid="leaderboard-row">
                <td data-testid="rank">{r.rank}</td>
                <td data-testid="name">{r.displayName}</td>
                <td data-testid="score">{r.score}</td>
                <td data-testid="elapsed">{r.elapsed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
