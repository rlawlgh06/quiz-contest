"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type Question = {
  id: string;
  body: string;
  choices: string[];
  correct_choice: number;
  approved: boolean;
  criterion: string;
  evidence: string;
  evidence_source: string;
};

const EMPTY = {
  body: "",
  choices: ["", "", "", ""],
  correct: "1",
  criterion: "",
  evidence: "",
  evidenceSource: "",
};

/**
 * 출제자가 대회 화면에서 쓰는 칸 전부.
 *
 * `result` 표지는 이 화면에 하나만 둔다. 자료 저장·문항 저장·승인의 결과가 모두 여기 나온다.
 * 여러 개 두면 채점 프로그램이 어느 것을 읽을지 알 수 없다.
 */
export default function SetterPanel({
  contestId,
  initialSource,
  questions,
}: {
  contestId: string;
  initialSource: string;
  questions: Question[];
}) {
  const router = useRouter();
  const [source, setSource] = useState(initialSource);
  const [form, setForm] = useState(EMPTY);
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(url: string, payload?: unknown) {
    setBusy(true);
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload ?? {}),
    });
    const data = await response.json().catch(() => ({ error: "응답을 읽을 수 없습니다" }));
    setBusy(false);
    return { ok: response.ok, data };
  }

  async function saveSource(event: React.FormEvent) {
    event.preventDefault();
    const { ok, data } = await send(`/api/contests/${contestId}/source`, { sourceText: source });
    setResult(ok ? "저장: 자료를 저장했습니다" : `막힘: ${data.error}`);
    if (ok) router.refresh();
  }

  async function aiDraft() {
    setResult("");
    const { ok, data } = await send(`/api/contests/${contestId}/ai-draft`);
    if (!ok) {
      // 공고 2.5절 2번: 실패해도 앱은 멈추지 않고, 손으로 넣는 칸을 안내한다.
      setResult(`실패: ${data.error}. 아래 「문항 넣기」 칸으로 직접 등록하세요.`);
      return;
    }
    setResult(`저장: AI 초안 ${data.count}개를 만들었습니다. 승인 전에는 대회에 쓰이지 않습니다.`);
    router.refresh();
  }

  async function saveQuestion(event: React.FormEvent) {
    event.preventDefault();
    const { ok, data } = await send(`/api/contests/${contestId}/questions`, {
      body: form.body,
      choices: form.choices,
      correct: Number(form.correct),
      criterion: form.criterion,
      evidence: form.evidence,
      evidenceSource: form.evidenceSource,
    });
    if (!ok) {
      setResult(`막힘: ${data.error}`);
      return;
    }
    setForm(EMPTY);
    setResult("저장: 초안으로 저장했습니다");
    router.refresh();
  }

  async function approve(questionId: string) {
    const { ok, data } = await send(`/api/questions/${questionId}/approve`);
    setResult(ok ? "승인: 문항을 승인했습니다" : `막힘: ${data.error}`);
    if (ok) router.refresh();
  }

  const drafts = questions.filter((q) => !q.approved);
  const approved = questions.filter((q) => q.approved);

  return (
    <>
      {/* 결과 안내는 이 화면에 하나뿐이다(공고 2.6.6항). */}
      {result ? (
        <p data-testid="result" role="status">
          {result}
        </p>
      ) : null}

      <section>
        <h2>대회의 자료</h2>
        <form onSubmit={saveSource}>
          <textarea
            data-testid="source-text"
            rows={8}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="문항의 근거가 될 글을 붙여 넣습니다."
          />
          <button data-testid="source-save" type="submit" disabled={busy}>
            자료 저장
          </button>
        </form>
        <button data-testid="ai-draft" type="button" disabled={busy} onClick={aiDraft}>
          AI 로 초안 만들기
        </button>
      </section>

      <section>
        <h2>문항 넣기</h2>
        <form onSubmit={saveQuestion}>
          <label>
            본문
            <textarea
              data-testid="question-body"
              rows={3}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              required
            />
          </label>

          {[0, 1, 2, 3].map((i) => (
            <label key={i}>
              선택지 {i + 1}
              <input
                data-testid={`question-choice-${i + 1}`}
                value={form.choices[i]}
                onChange={(e) => {
                  const choices = [...form.choices];
                  choices[i] = e.target.value;
                  setForm({ ...form, choices });
                }}
                required
              />
            </label>
          ))}

          <label>
            정답 (1~4)
            <input
              data-testid="question-correct"
              type="number"
              min={1}
              max={4}
              value={form.correct}
              onChange={(e) => setForm({ ...form, correct: e.target.value })}
              required
            />
          </label>

          <label>
            판단 기준
            <input
              data-testid="question-criterion"
              value={form.criterion}
              onChange={(e) => setForm({ ...form, criterion: e.target.value })}
              placeholder="최상급 표현을 쓴 문항은 비워 두면 승인되지 않습니다."
            />
          </label>

          <label>
            근거 문장
            <textarea
              data-testid="question-evidence"
              rows={2}
              value={form.evidence}
              onChange={(e) => setForm({ ...form, evidence: e.target.value })}
              placeholder="위 자료에서 그대로 따온 문장이어야 합니다."
            />
          </label>

          <label>
            근거의 출처
            <input
              data-testid="question-evidence-source"
              value={form.evidenceSource}
              onChange={(e) => setForm({ ...form, evidenceSource: e.target.value })}
            />
          </label>

          <button data-testid="question-save" type="submit" disabled={busy}>
            문항 저장
          </button>
        </form>
      </section>

      <section>
        <h2>초안 {drafts.length}개</h2>
        {drafts.length === 0 ? (
          <p>초안이 없습니다.</p>
        ) : (
          <ul>
            {drafts.map((q) => (
              <li key={q.id}>
                <p>{q.body}</p>
                <ol>
                  {q.choices.map((c, i) => (
                    <li key={i}>
                      {c}
                      {q.correct_choice === i + 1 ? " (정답)" : ""}
                    </li>
                  ))}
                </ol>
                {/* 승인 단추는 초안마다 1개. 승인된 문항에는 두지 않는다(공고 2.6.5항). */}
                <button
                  data-testid="question-approve"
                  type="button"
                  disabled={busy}
                  onClick={() => approve(q.id)}
                >
                  승인
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>승인한 문항 {approved.length}개</h2>
        <p>응시를 시작하려면 승인한 문항이 5개 이상 20개 이하여야 합니다.</p>
        {approved.length === 0 ? (
          <p>승인한 문항이 없습니다.</p>
        ) : (
          <ul>
            {approved.map((q) => (
              <li key={q.id}>{q.body}</li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
