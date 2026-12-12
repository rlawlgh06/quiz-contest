import { describe, it, expect } from "vitest";
import { checkApproval } from "../lib/approval";

const SOURCE =
  "한양여자대학교는 1974년에 설립되었다. 재학생이 가장 많은 학과는 유아교육과이다. 2025년 기준이다.";

const OK = {
  body: "한양여자대학교가 설립된 해는?",
  choices: ["1972년", "1974년", "1976년", "1978년"],
  criterion: "",
  evidence: "한양여자대학교는 1974년에 설립되었다",
  evidenceSource: "학교 누리집 연혁",
};

describe("checkApproval — 승인 4조건 (공고 2.5절 3번)", () => {
  it("네 조건을 다 지키면 통과한다", () => {
    expect(checkApproval(OK, SOURCE).ok).toBe(true);
  });

  it("최상급 표현이 있는데 판단 기준이 비면 막는다", () => {
    const q = { ...OK, body: "재학생이 가장 많은 학과는?", evidence: "재학생이 가장 많은 학과는 유아교육과이다" };
    expect(checkApproval(q, SOURCE).ok).toBe(false);
  });

  it("최상급 표현이 있어도 판단 기준이 있으면 통과한다", () => {
    const q = {
      ...OK,
      body: "재학생이 가장 많은 학과는?",
      evidence: "재학생이 가장 많은 학과는 유아교육과이다",
      criterion: "재학생 수 기준, 2025년",
    };
    expect(checkApproval(q, SOURCE).ok).toBe(true);
  });

  it("최상급 표현 여섯 개를 모두 잡는다", () => {
    for (const word of ["가장", "최초", "최고", "제일", "최대", "최소"]) {
      const q = { ...OK, body: `${word} 큰 값은?` };
      expect(checkApproval(q, SOURCE).ok).toBe(false);
    }
  });

  it("근거 문장이 비면 막는다", () => {
    expect(checkApproval({ ...OK, evidence: "" }, SOURCE).ok).toBe(false);
  });

  it("근거 문장이 자료에 없으면 막는다", () => {
    expect(checkApproval({ ...OK, evidence: "1975년에 설립되었다" }, SOURCE).ok).toBe(false);
  });

  it("근거의 출처가 비면 막는다", () => {
    expect(checkApproval({ ...OK, evidenceSource: "   " }, SOURCE).ok).toBe(false);
  });

  it("선택지가 겹치면 막는다", () => {
    const q = { ...OK, choices: ["1974년", "1974년", "1976년", "1978년"] };
    expect(checkApproval(q, SOURCE).ok).toBe(false);
  });

  it("선택지가 4개가 아니면 막는다", () => {
    expect(checkApproval({ ...OK, choices: ["1974년", "1976년", "1978년"] }, SOURCE).ok).toBe(false);
  });

  it("자료가 비어 있으면 막는다", () => {
    expect(checkApproval(OK, "").ok).toBe(false);
  });

  it("막을 때는 까닭을 준다", () => {
    const r = checkApproval({ ...OK, evidenceSource: "" }, SOURCE);
    expect(r.ok).toBe(false);
    expect(r.reason && r.reason.length > 0).toBe(true);
  });
});
