/**
 * 채점용 계정 5개를 DB 에 만든다(공고 4.2절 1번).
 *
 *   node scripts/seed-graders.mjs
 *
 * 비밀번호는 secrets/채점계정.md 에서만 읽는다. 이 파일에 적지 않는다.
 * secret 키를 쓰므로 RLS 를 지나친다. 그래서 scripts/ 에만 두고 앱 코드에서는 부르지 않는다.
 * 가입 확인 메일을 기다리지 않도록 email_confirm 을 켜서 만든다.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function readEnv(path) {
  const out = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

function readGraders(path) {
  const rows = [];
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    if (!line.trim().startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length < 5) continue;
    const [, email, displayName, role, password] = cells;
    if (!email.includes("@") || (role !== "setter" && role !== "player")) continue;
    rows.push({ email, displayName, role, password });
  }
  return rows;
}

const env = readEnv(".env.local");
const graders = readGraders("secrets/채점계정.md");

if (graders.length !== 5) {
  console.error(`계정이 5개가 아닙니다: ${graders.length}개를 읽었습니다`);
  process.exit(1);
}

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// 이미 있는 계정은 비밀번호만 맞춘다. 여러 번 돌려도 같은 결과가 된다.
const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 200 });
if (listError) {
  console.error("사용자 목록을 읽지 못했습니다:", listError.message);
  process.exit(1);
}
const byEmail = new Map(list.users.map((u) => [u.email, u]));

let failed = 0;

for (const g of graders) {
  const existing = byEmail.get(g.email);
  let userId;

  if (existing) {
    const { error } = await admin.auth.admin.updateUserById(existing.id, {
      password: g.password,
      email_confirm: true,
    });
    if (error) {
      console.error(`${g.email} 비밀번호를 맞추지 못했습니다: ${error.message}`);
      failed += 1;
      continue;
    }
    userId = existing.id;
    console.log(`이미 있음 → 비밀번호 맞춤  ${g.email}`);
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: g.email,
      password: g.password,
      email_confirm: true,
    });
    if (error) {
      console.error(`${g.email} 을 만들지 못했습니다: ${error.message}`);
      failed += 1;
      continue;
    }
    userId = data.user.id;
    console.log(`새로 만듦                ${g.email}`);
  }

  // 역할은 처음 정한 뒤 바꿀 수 없으므로(공고 2.1절) 이미 있으면 그대로 둔다.
  const { data: profile } = await admin
    .from("qz_profiles")
    .select("display_name, role")
    .eq("user_id", userId)
    .maybeSingle();

  if (profile) {
    const same = profile.role === g.role && profile.display_name === g.displayName;
    console.log(`  프로필 있음  ${profile.display_name} / ${profile.role}${same ? "" : "  ← 쪽지와 다름"}`);
    if (!same) failed += 1;
    continue;
  }

  const { error } = await admin
    .from("qz_profiles")
    .insert({ user_id: userId, display_name: g.displayName, role: g.role });
  if (error) {
    console.error(`  프로필을 넣지 못했습니다: ${error.message}`);
    failed += 1;
    continue;
  }
  console.log(`  프로필 넣음  ${g.displayName} / ${g.role}`);
}

console.log(failed === 0 ? "\n5개 모두 준비됐습니다." : `\n실패 ${failed}건.`);
process.exit(failed === 0 ? 0 : 1);
