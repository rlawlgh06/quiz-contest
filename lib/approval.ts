// 초안 승인 4조건. 공고 2.5절 3번.
// 손으로 넣은 문항이든 AI 가 만든 문항이든 똑같이 적용한다.
// 화면에서만 막으면 안 되므로 DB 트리거에도 같은 규칙을 둔다(docs/DESIGN.md 3.3).

export type Draft = {
  body: string;
  choices: string[];
  criterion: string;
  evidence: string;
  evidenceSource: string;
};

export type ApprovalResult = { ok: boolean; reason?: string };

/** 공고 2.5절 3번이 든 최상급 표현. */
export const SUPERLATIVES = ["가장", "최초", "최고", "제일", "최대", "최소"] as const;

/** 줄바꿈과 연속 공백을 하나로 눌러 비교한다. 붙여 넣은 자료의 줄바꿈 때문에 근거를 못 찾는 일을 막는다. */
const squash = (s: string): string => (s ?? "").replace(/\s+/g, " ").trim();

export function checkApproval(q: Draft, sourceText: string): ApprovalResult {
  const source = squash(sourceText);
  if (!source) return { ok: false, reason: "대회의 자료가 비어 있음" };

  if (!Array.isArray(q.choices) || q.choices.length !== 4) {
    return { ok: false, reason: "선택지는 4개여야 함" };
  }
  const choices = q.choices.map(squash);
  if (choices.some((c) => !c)) return { ok: false, reason: "빈 선택지가 있음" };
  if (new Set(choices).size !== 4) return { ok: false, reason: "선택지 4개는 서로 달라야 함" };

  const body = squash(q.body);
  if (!body) return { ok: false, reason: "본문이 비어 있음" };

  const superlative = SUPERLATIVES.find((w) => body.includes(w));
  if (superlative && !squash(q.criterion)) {
    return { ok: false, reason: `최상급 표현 「${superlative}」이 있으면 판단 기준을 적어야 함` };
  }

  const evidence = squash(q.evidence);
  if (!evidence) return { ok: false, reason: "근거 문장이 비어 있음" };
  if (!source.includes(evidence)) {
    return { ok: false, reason: "근거 문장이 대회의 자료에 그대로 있어야 함" };
  }

  if (!squash(q.evidenceSource)) return { ok: false, reason: "근거의 출처를 채워야 함" };

  return { ok: true };
}
