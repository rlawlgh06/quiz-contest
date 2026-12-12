/**
 * 채점용 계정 5개가 비밀번호로 실제 로그인되는지 확인한다.
 *
 *   node scripts/check-graders-login.mjs
 *
 * 비밀번호는 secrets/채점계정.md 에서 읽고 화면에 찍지 않는다.
 * publishable 키로 붙으므로 채점 프로그램이 하는 것과 같은 경로다.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = {};
for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

const graders = [];
for (const line of readFileSync("secrets/채점계정.md", "utf8").split(/\r?\n/)) {
  if (!line.trim().startsWith("|")) continue;
  const c = line.split("|").slice(1, -1).map((x) => x.trim());
  if (c.length < 5 || !c[1].includes("@")) continue;
  graders.push({ email: c[1], role: c[3], password: c[4] });
}

let failed = 0;
for (const g of graders) {
  const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.signInWithPassword({
    email: g.email,
    password: g.password,
  });
  if (error) {
    console.log(`실패  ${g.email}  ${error.message}`);
    failed += 1;
    continue;
  }
  // 로그인한 본인으로 프로필을 읽는다. RLS 가 본인 행만 돌려줘야 한다.
  const { data: rows, error: readError } = await supabase
    .from("qz_profiles")
    .select("display_name, role");
  const names = (rows ?? []).map((r) => `${r.display_name}/${r.role}`).join(", ");
  console.log(
    `성공  ${g.email.padEnd(30)} 세션=${data.session ? "받음" : "없음"}  ` +
      `내가 읽은 프로필 ${rows?.length ?? 0}건: ${names}${readError ? ` (오류 ${readError.message})` : ""}`,
  );
  if ((rows ?? []).length !== 1) failed += 1;
  await supabase.auth.signOut();
}

console.log(failed === 0 ? "\n5개 모두 로그인되고, 각자 자기 프로필 1건만 읽습니다." : `\n문제 ${failed}건.`);
process.exit(failed === 0 ? 0 : 1);
