/**
 * 내 답안과 점수(공고 2.3절 2~3번, 2.6.7항).
 *
 * 정답 공개 시각 전에는 정답도, 맞고 틀림에 관한 글도 DOM 에 두지 않는다.
 * 화면에서 숨기는 것으로는 안 된다. 열어 보면 보이기 때문이다.
 * 그래서 정답은 공개 시각이 지나야 행이 나오는 뷰에서 받아 온 것만 그린다.
 */
export type AnswerRow = {
  questionId: string;
  body: string;
  myChoiceText: string;
  correctChoiceText: string | null;
};

export default function MyAnswers({ score, rows }: { score: number | null; rows: AnswerRow[] }) {
  return (
    <section data-testid="my-answers">
      <h2>내 답안</h2>
      <p>
        점수 <span data-testid="my-score">{score ?? 0}</span>
      </p>
      <ol>
        {rows.map((r) => (
          <li key={r.questionId} data-testid="my-answer-row">
            <p>{r.body}</p>
            <p>
              내가 고른 것: <span data-testid="my-choice">{r.myChoiceText}</span>
            </p>
            {r.correctChoiceText === null ? null : (
              <p>
                정답: <span data-testid="correct-choice">{r.correctChoiceText}</span>
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
