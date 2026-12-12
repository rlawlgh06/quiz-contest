"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export type ShownQuestion = { id: string; body: string; choices: string[] };

/**
 * 응시 화면(공고 2.2절, 2.6.6항).
 *
 * 문항은 전부 한 화면에 둔다. 선택지는 그 문항 요소 안에 둔다.
 * 남은 시간은 보여 주기만 한다. 지각인지 아닌지는 제출할 때 서버 시각으로 정한다.
 */
export default function AttemptForm({
  attemptId,
  questions,
  picks: initialPicks,
  leaveCount: initialLeaveCount,
  startedAt,
  submittedAt,
  limitSeconds,
}: {
  attemptId: string;
  contestId: string;
  questions: ShownQuestion[];
  picks: Record<string, number>;
  leaveCount: number;
  startedAt: string;
  submittedAt: string | null;
  limitSeconds: number;
}) {
  const [picks, setPicks] = useState(initialPicks);
  const [leaveCount, setLeaveCount] = useState(initialLeaveCount);
  const [note, setNote] = useState("");
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const done = submittedAt !== null;

  // 화면을 벗어난 횟수. 숫자를 보내지 않고 「한 번 벗어났다」만 알린다.
  // 세는 일은 DB 의 qz_leave 가 한다.
  //
  // 다른 탭으로 옮기면 visibilitychange, 다른 창이나 다른 프로그램으로 옮기면 blur 가 온다
  // (공고 2.2절 8번은 「다른 탭이나 창」을 모두 센다). 둘 다 듣되, 돌아오기 전에는
  // 여러 번 세지 않는다. 그래서 한 번 나간 것이 두 번으로 적히지 않는다.
  const gone = useRef(false);
  const sending = useRef(false);
  useEffect(() => {
    if (done) return;

    async function left() {
      if (gone.current || sending.current) return;
      gone.current = true;
      sending.current = true;
      try {
        const r = await fetch(`/api/attempts/${attemptId}/leave`, { method: "POST" });
        const d = await r.json().catch(() => ({}));
        if (typeof d.leaveCount === "number") setLeaveCount(d.leaveCount);
      } finally {
        sending.current = false;
      }
    }

    const onVisibility = () => {
      if (document.hidden) void left();
      else gone.current = false;
    };
    const onBlur = () => void left();
    const onFocus = () => {
      gone.current = false;
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, [attemptId, done]);

  // 남은 시간. 보여 주기만 한다.
  useEffect(() => {
    if (done) return;
    const end = Date.parse(startedAt) + limitSeconds * 1000;
    const tick = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [startedAt, limitSeconds, done]);

  async function submit() {
    setBusy(true);
    try {
      const r = await fetch(`/api/attempts/${attemptId}/submit`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setNote(`막힘: ${d.error ?? r.status}`);
        return;
      }
      // 지각인지는 서버가 정한다. 화면의 남은 시간으로 판단하지 않는다.
      setNote(d.late ? "지각: 제한 시간이 지난 뒤 낸 답안입니다. 0점으로 기록했습니다." : "제출");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function pick(questionId: string, position: number) {
    setPicks((p) => ({ ...p, [questionId]: position }));
    const r = await fetch(`/api/attempts/${attemptId}/answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId, position }),
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      setNote(`저장하지 못했습니다: ${d.error ?? r.status}`);
    } else {
      setNote("");
    }
  }

  return (
    <>
      <p>
        {done
          ? "이미 제출한 응시입니다."
          : left === null
            ? "남은 시간을 세는 중입니다."
            : left > 0
              ? `남은 시간 ${Math.floor(left / 60)}분 ${left % 60}초`
              : "제한 시간이 지났습니다. 지금 내면 지각 제출로 기록됩니다."}
      </p>

      <p>
        응시 화면을 {leaveCount}번 벗어났습니다. 이 횟수는 출제자에게 보입니다.
      </p>

      <p data-testid="result">{note}</p>

      <ol>
        {questions.map((q) => (
          <li key={q.id} data-testid="attempt-question">
            <p>{q.body}</p>
            <ul>
              {q.choices.map((text, index) => {
                const position = index + 1;
                return (
                  <li key={position}>
                    <label data-testid="answer-choice">
                      <input
                        type="radio"
                        name={`q-${q.id}`}
                        checked={picks[q.id] === position}
                        disabled={done}
                        onChange={() => pick(q.id, position)}
                      />
                      {text}
                    </label>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>

      {done ? null : (
        <button data-testid="submit-answers" type="button" disabled={busy} onClick={submit}>
          답안 제출
        </button>
      )}
    </>
  );
}
