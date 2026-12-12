"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * 대회 개최 칸(공고 2.6.3항).
 *
 * 시각 칸은 datetime-local 이다. 채점 프로그램은 여기에 `2026-12-15T09:00` 형식으로
 * 한국 시각을 넣는다(공고 2.6.10항). 브라우저가 어느 시간대에 있든 글자 그대로 서버에 보내고,
 * 한국 시각으로 읽는 일은 서버의 parseKst 가 한다.
 */
export default function ContestForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setResult("");

    const response = await fetch("/api/contests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, starts, ends }),
    });
    const body = await response.json().catch(() => ({ error: "응답을 읽을 수 없습니다" }));
    setBusy(false);

    if (!response.ok) {
      setResult(`막힘: ${body.error}`);
      return;
    }
    router.push(`/contests/${body.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={save}>
      <label>
        대회 이름
        <input
          data-testid="contest-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
      </label>
      <label>
        시작 시각 (한국 시각)
        <input
          data-testid="contest-starts"
          type="datetime-local"
          value={starts}
          onChange={(e) => setStarts(e.target.value)}
          required
        />
      </label>
      <label>
        종료 시각 (한국 시각)
        <input
          data-testid="contest-ends"
          type="datetime-local"
          value={ends}
          onChange={(e) => setEnds(e.target.value)}
          required
        />
      </label>
      <p>대회 길이는 6분 이상 24시간 이하여야 합니다.</p>
      <button data-testid="contest-save" type="submit" disabled={busy}>
        저장
      </button>
      {result ? (
        <p data-testid="result" role="status">
          {result}
        </p>
      ) : null}
    </form>
  );
}
