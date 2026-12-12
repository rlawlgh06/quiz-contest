import { shuffleAttempt } from "@/lib/shuffle";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * 응시 시작(공고 2.2절 3번·4번·7번).
 *
 * 여기서 거르는 것은 사람에게 까닭을 알려 주기 위한 것이고,
 * 진짜로 막는 것은 qz_attempts 의 INSERT 정책이다(003_rls.sql).
 * 한 대회에 한 번만 응시하는 것은 unique 제약이 막는다. 요청을 동시에 두 개 보내도
 * 하나만 들어가고, 나머지는 23505 로 떨어진다. 그때는 이미 있는 응시를 돌려준다.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "로그인이 필요합니다" }, { status: 401 });

  // 이미 응시했으면 새로 만들지 않고 그 응시로 보낸다(공고 2.2절 4번).
  const { data: already } = await supabase
    .from("qz_attempts")
    .select("id")
    .eq("contest_id", id)
    .eq("player_id", user.id)
    .maybeSingle();
  if (already) return Response.json({ attemptId: already.id, resumed: true });

  // 응시를 시작할 수 있는 사람에게만 문항 id 가 나온다(005_start_attempt.sql).
  const { data: ids, error: idsError } = await supabase.rpc("qz_startable_questions", {
    p_contest: id,
  });
  if (idsError) return Response.json({ error: idsError.message }, { status: 400 });

  const questionIds = (ids ?? []) as string[];
  if (questionIds.length === 0) {
    return Response.json(
      { error: "지금 응시할 수 없는 대회입니다" },
      { status: 403 },
    );
  }
  if (questionIds.length < 5 || questionIds.length > 20) {
    return Response.json(
      { error: `승인한 문항이 ${questionIds.length}개입니다. 5개 이상 20개 이하일 때만 응시할 수 있습니다` },
      { status: 400 },
    );
  }

  // 섞은 순서를 응시 행에 적어 둔다. 새로 고쳐도 같은 순서가 나와야 하기 때문이다.
  const seed = Math.floor(Math.random() * 2 ** 31);
  const { questionOrder, choiceOrder } = shuffleAttempt(questionIds, seed);

  const { data, error } = await supabase
    .from("qz_attempts")
    .insert({
      contest_id: id,
      player_id: user.id,
      question_order: questionOrder,
      choice_order: choiceOrder,
    })
    .select("id")
    .single();

  if (error) {
    // 23505 = unique 제약. 같은 순간에 두 번 눌렀다는 뜻이다.
    if (error.code === "23505") {
      const { data: mine } = await supabase
        .from("qz_attempts")
        .select("id")
        .eq("contest_id", id)
        .eq("player_id", user.id)
        .maybeSingle();
      if (mine) return Response.json({ attemptId: mine.id, resumed: true });
    }
    return Response.json({ error: error.message }, { status: 403 });
  }

  return Response.json({ attemptId: data.id, resumed: false });
}
