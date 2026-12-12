import { describe, it, expect } from "vitest";
import { elapsedSeconds, isLate, scoreOf, rankRows, LIMIT_SECONDS } from "../lib/scoring";

describe("elapsedSeconds — 초 단위, 소수점 아래 버림 (공고 2.2절 6번)", () => {
  it("300.9초 차이는 300 이다", () => {
    const a = new Date("2026-12-15T00:00:00.000Z");
    const b = new Date("2026-12-15T00:05:00.900Z");
    expect(elapsedSeconds(a, b)).toBe(300);
  });

  it("딱 떨어지면 그대로", () => {
    const a = new Date("2026-12-15T00:00:00.000Z");
    const b = new Date("2026-12-15T00:02:03.000Z");
    expect(elapsedSeconds(a, b)).toBe(123);
  });
});

describe("isLate — 제한 시간 300초 (공고 2.2절 5번)", () => {
  it("제한 시간이 300초다", () => {
    expect(LIMIT_SECONDS).toBe(300);
  });

  it("300초는 지각이 아니다", () => {
    expect(isLate(300)).toBe(false);
  });

  it("301초는 지각이다", () => {
    expect(isLate(301)).toBe(true);
  });
});

describe("scoreOf — 맞힌 문항 수, 지각은 0점", () => {
  const correct = { a: 1, b: 3, c: 2 };

  it("맞힌 수를 센다", () => {
    const responses = [
      { questionId: "a", choice: 1 },
      { questionId: "b", choice: 4 },
      { questionId: "c", choice: 2 },
    ];
    expect(scoreOf(responses, correct, false)).toBe(2);
  });

  it("지각이면 다 맞혀도 0점이다", () => {
    const responses = [
      { questionId: "a", choice: 1 },
      { questionId: "b", choice: 3 },
      { questionId: "c", choice: 2 },
    ];
    expect(scoreOf(responses, correct, true)).toBe(0);
  });

  it("답하지 않은 문항은 세지 않는다", () => {
    expect(scoreOf([{ questionId: "a", choice: 1 }], correct, false)).toBe(1);
  });

  it("정답표에 없는 문항 id 는 세지 않는다", () => {
    expect(scoreOf([{ questionId: "zzz", choice: 1 }], correct, false)).toBe(0);
  });
});

describe("rankRows — 동점·동시간은 같은 순위, 다음은 건너뜀 (공고 2.3절 4번)", () => {
  it("순위가 1, 1, 3, 4 가 된다", () => {
    const ranked = rankRows([
      { displayName: "B", score: 4, elapsed: 20 },
      { displayName: "A", score: 5, elapsed: 10 },
      { displayName: "D", score: 5, elapsed: 12 },
      { displayName: "C", score: 5, elapsed: 10 },
    ]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 1, 3, 4]);
    expect(ranked.map((r) => r.score)).toEqual([5, 5, 5, 4]);
    expect(ranked.map((r) => r.elapsed)).toEqual([10, 10, 12, 20]);
  });

  it("점수가 같아도 시간이 다르면 다른 순위다", () => {
    const ranked = rankRows([
      { displayName: "A", score: 3, elapsed: 11 },
      { displayName: "B", score: 3, elapsed: 10 },
    ]);
    expect(ranked.map((r) => r.displayName)).toEqual(["B", "A"]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2]);
  });

  it("빈 목록은 빈 목록이다", () => {
    expect(rankRows([])).toEqual([]);
  });
});
