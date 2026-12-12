"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * 응시 시작 단추(공고 2.6.6항).
 *
 * `start-attempt` 는 새 응시를 시작하는 단추에만 붙인다.
 * 이미 시작한 응시를 이어 푸는 단추에는 붙이지 않는다.
 */
export default function StartAttempt({ contestId }: { contestId: string }) {
  const router = useRouter();
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    setResult("");
    try {
      const r = await fetch(`/api/contests/${contestId}/attempt`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setResult(`막힘: ${d.error ?? r.status}`);
        return;
      }
      router.push(`/contests/${contestId}/attempt`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button data-testid="start-attempt" type="button" disabled={busy} onClick={start}>
        응시 시작
      </button>
      <p data-testid="result">{result}</p>
    </>
  );
}
