import { guardSetter } from "@/lib/setter";
import { supabaseServer } from "@/lib/supabase/server";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guard = await guardSetter(id);
  if (!guard.ok) return Response.json({ error: guard.error }, { status: guard.status });

  let body: { sourceText?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "본문을 읽을 수 없습니다" }, { status: 400 });
  }

  const sourceText = String(body.sourceText ?? "");
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from("qz_contests")
    .update({ source_text: sourceText })
    .eq("id", id);

  if (error) return Response.json({ error: error.message }, { status: 400 });
  return Response.json({ ok: true });
}
