"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * 첫 로그인 뒤 역할을 한 번 정한다(공고 2.1절).
 * 한 번 정하면 바꿀 수 없다. 화면에서 숨기는 것으로 끝내지 않고
 * qz_profiles 에 UPDATE 정책을 두지 않아 DB 에서도 막는다.
 */
export default function RoleForm() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<"setter" | "player">("player");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const response = await fetch("/api/profile/role", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName, role }),
    });
    setBusy(false);
    if (!response.ok) {
      const body = await response.json().catch(() => ({ error: "알 수 없는 오류" }));
      setMessage(`저장하지 못했습니다: ${body.error}`);
      return;
    }
    router.refresh();
    router.push("/");
  }

  return (
    <form onSubmit={save}>
      <p>역할은 한 번 정하면 바꿀 수 없습니다.</p>
      <label>
        순위표에 보일 이름
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
      </label>
      <fieldset>
        <legend>역할</legend>
        <label>
          <input
            type="radio"
            name="role"
            value="player"
            checked={role === "player"}
            onChange={() => setRole("player")}
          />
          응시자 — 대회에 응시하고 내 답안과 점수를 봅니다
        </label>
        <label>
          <input
            type="radio"
            name="role"
            value="setter"
            checked={role === "setter"}
            onChange={() => setRole("setter")}
          />
          출제자 — 대회를 열고 문항과 정답을 등록합니다
        </label>
      </fieldset>
      <button type="submit" disabled={busy}>
        정하기
      </button>
      {message ? <p role="status">{message}</p> : null}
    </form>
  );
}
