import { supabaseServer } from "@/lib/supabase/server";

/**
 * 응시 화면을 벗어난 횟수 1 더하기(공고 2.2절 8번).
 *
 * 브라우저가 보낸 숫자를 쓰지 않는다. 본문을 아예 읽지 않는다.
 * 숫자를 받으면 응시자가 0 을 보내 기록을 지울 수 있다.
 * 더하는 일은 qz_leave 함수가 한다. qz_attempts 에는 UPDATE 정책이 없어서
 * 응시자가 이 표를 직접 고칠 수는 없다(003_rls.sql).
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();

  const { error } = await supabase.rpc("qz_leave", { p_attempt: id });
  if (error) return Response.json({ error: error.message }, { status: 400 });

  // 더해진 값을 다시 읽어 돌려준다. 화면이 제 숫자를 세지 않게 한다.
  const { data } = await supabase
    .from("qz_attempts")
    .select("leave_count")
    .eq("id", id)
    .maybeSingle();

  return Response.json({ leaveCount: data?.leave_count ?? null });
}
