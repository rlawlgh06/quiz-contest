/**
 * 오픈라우터 호출. 서버에서만 쓴다.
 *
 * 키는 OPENROUTER_API_KEY(서버 전용 환경 변수)다. NEXT_PUBLIC_ 접두사를 붙이지 않는다.
 * 붙이면 번들에 섞여 브라우저로 내려가고, 공고 3.2절 3번에 걸려 총점이 깎인다.
 */
const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
// 잔액 0원으로도 부르는 무료 모델들. 모두 response_format 을 받는 것으로 골랐다.
// 무료 모델은 다른 사람들과 함께 쓰므로 429(사람이 몰림)가 자주 난다.
// 그래서 한 개가 아니라 차례대로 넘어갈 목록을 보낸다(오픈라우터의 models 인자).
// 돈을 넣었으면 OPENROUTER_MODEL 로 하나만 지정한다(예: google/gemini-2.5-flash-lite).
// 오픈라우터는 models 배열을 3개까지만 받는다.
const FREE_MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "meta/muse-ember-1.1:free",
];
const TIMEOUT_MS = 30_000;

export type AiDraft = {
  body: string;
  choices: string[];
  correct: number;
  criterion: string;
  evidence: string;
  evidenceSource: string;
};

const PROMPT = `너는 4지선다 퀴즈 문항을 만든다. 아래 자료만 보고 만들고, 자료에 없는 사실을 지어내지 마라.

규칙:
- 문항 5개를 만든다.
- 선택지는 정확히 4개이고 서로 달라야 한다.
- correct 는 정답 선택지의 번호(1~4)다.
- evidence 는 자료에서 **글자 그대로 복사한 한 문장**이어야 한다. 고쳐 쓰거나 요약하면 안 된다.
- 본문에 「가장」, 「최초」, 「최고」, 「제일」, 「최대」, 「최소」를 쓰면 criterion 에 무엇으로 쟀는지와 언제 기준인지를 적는다. 쓰지 않으면 criterion 은 빈 문자열로 둔다.
- evidenceSource 에는 자료를 어디서 가져왔는지 적는다. 모르면 "대회의 자료"라고 적는다.
- 오직 JSON 만 답한다. 설명을 덧붙이지 마라.

형식:
{"questions":[{"body":"","choices":["","","",""],"correct":1,"criterion":"","evidence":"","evidenceSource":""}]}`;

/** 실패하면 예외를 던진다. 부르는 쪽이 「실패」를 보여 준다. */
export async function draftQuestions(sourceText: string): Promise<AiDraft[]> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("오픈라우터 키가 설정되어 있지 않습니다");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL || FREE_MODELS[0],
        // 앞의 모델이 막히면 다음 것으로 넘어간다.
        ...(process.env.OPENROUTER_MODEL ? {} : { models: FREE_MODELS }),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: PROMPT },
          { role: "user", content: `자료:\n${sourceText}` },
        ],
      }),
    });
  } catch (e) {
    throw new Error(
      (e as Error).name === "AbortError" ? "AI 가 제때 답하지 않았습니다" : "AI 를 부르지 못했습니다",
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    // 응답 본문에 키가 섞여 나오는 일은 없지만, 길면 잘라서 전한다.
    const detail = (await response.text().catch(() => "")).slice(0, 200);
    throw new Error(`AI 가 ${response.status} 로 답했습니다 ${detail}`);
  }

  const payload = await response.json().catch(() => null);
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("AI 가 빈 답을 보냈습니다");
  }

  let parsed: unknown;
  try {
    // 모델이 ```json 울타리를 붙여 보내는 일이 있다.
    parsed = JSON.parse(content.replace(/^\s*```(?:json)?|```\s*$/g, "").trim());
  } catch {
    throw new Error("AI 의 답이 JSON 이 아닙니다");
  }

  const list = (parsed as { questions?: unknown })?.questions;
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error("AI 가 문항을 하나도 만들지 못했습니다");
  }

  const text = (v: unknown) => String(v ?? "").trim();
  const drafts: AiDraft[] = [];
  for (const raw of list) {
    const q = raw as Record<string, unknown>;
    const choices = Array.isArray(q.choices) ? q.choices.map(text) : [];
    const correct = Number(q.correct);
    // DB 제약을 못 지나는 것은 넣어 봐야 통째로 실패한다. 여기서 거른다.
    if (!text(q.body)) continue;
    if (choices.length !== 4 || choices.some((c) => !c) || new Set(choices).size !== 4) continue;
    if (!Number.isInteger(correct) || correct < 1 || correct > 4) continue;
    drafts.push({
      body: text(q.body),
      choices,
      correct,
      criterion: text(q.criterion),
      evidence: text(q.evidence),
      evidenceSource: text(q.evidenceSource) || "대회의 자료",
    });
  }

  if (drafts.length === 0) throw new Error("AI 가 만든 문항이 모두 형식에 맞지 않습니다");
  return drafts;
}
