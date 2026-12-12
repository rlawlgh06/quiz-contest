"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

/** 공고 2.6.2항. 표지 이름을 바꾸지 않는다. */
export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const supabase = supabaseBrowser();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      setMessage(`로그인하지 못했습니다: ${error.message}`);
      return;
    }
    router.refresh();
  }

  async function signInWithGithub() {
    const supabase = supabaseBrowser();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "github",
      // 인증 뒤 이 앱으로 돌아온다(공고 2.6.2항).
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setMessage(`깃허브 로그인을 열지 못했습니다: ${error.message}`);
  }

  return (
    <section>
      <h2>로그인</h2>
      <form onSubmit={signIn}>
        <label>
          이메일
          <input
            data-testid="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label>
          비밀번호
          <input
            data-testid="login-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        <button data-testid="login-submit" type="submit" disabled={busy}>
          로그인
        </button>
      </form>
      <button data-testid="login-github" type="button" onClick={signInWithGithub}>
        깃허브로 로그인
      </button>
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}
