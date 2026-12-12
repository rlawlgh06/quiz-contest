/**
 * 출제자가 보는 응시 목록(공고 2.2절 8번).
 *
 * 응시마다 화면을 벗어난 횟수를 보여 준다. 앱은 이탈을 막지 않고 기록만 한다.
 */
export type AttemptRow = {
  id: string;
  display_name: string;
  leave_count: number;
  submitted_at: string | null;
  is_late: boolean;
  score: number | null;
};

export default function AttemptList({ rows }: { rows: AttemptRow[] }) {
  return (
    <section>
      <h2>응시 목록 {rows.length}건</h2>
      {rows.length === 0 ? (
        <p>아직 응시한 사람이 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>응시자</th>
              <th>상태</th>
              <th>화면을 벗어난 횟수</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.display_name}</td>
                <td>
                  {r.submitted_at ? (r.is_late ? "지각 제출" : "제출함") : "푸는 중"}
                </td>
                <td data-testid="leave-count">{r.leave_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
