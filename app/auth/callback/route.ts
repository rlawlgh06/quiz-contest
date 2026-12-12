import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** 깃허브 인증을 마치고 돌아오는 자리. 받은 코드를 세션으로 바꾼다. */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    const reason = searchParams.get("error_description") ?? "코드가 없습니다";
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(reason)}`);
  }

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.message)}`);
  }

  // 역할을 아직 안 정했으면 역할 화면으로 보낸다.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const { data: profile } = await supabase
      .from("qz_profiles")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!profile) return NextResponse.redirect(`${origin}/role`);
  }

  return NextResponse.redirect(origin);
}
