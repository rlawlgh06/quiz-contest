import { describe, it, expect } from "vitest";
import { shuffleAttempt, toOriginalChoice } from "../lib/shuffle";

const IDS = ["q1", "q2", "q3", "q4", "q5"];

describe("shuffleAttempt — 응시자마다 섞어 보여 줌 (공고 2.2절 7번)", () => {
  it("문항을 하나도 잃거나 더하지 않는다", () => {
    const { questionOrder } = shuffleAttempt(IDS, 42);
    expect([...questionOrder].sort()).toEqual([...IDS].sort());
  });

  it("문항마다 선택지 1~4 가 한 번씩 들어 있다", () => {
    const { choiceOrder } = shuffleAttempt(IDS, 42);
    for (const id of IDS) {
      expect([...choiceOrder[id]].sort()).toEqual([1, 2, 3, 4]);
    }
  });

  it("같은 seed 는 같은 결과를 낸다 — 새로 고쳐도 순서가 그대로여야 한다", () => {
    expect(shuffleAttempt(IDS, 7)).toEqual(shuffleAttempt(IDS, 7));
  });

  it("seed 가 다르면 결과가 달라진다", () => {
    const a = shuffleAttempt(IDS, 1);
    const b = shuffleAttempt(IDS, 2);
    expect(a).not.toEqual(b);
  });
});

describe("toOriginalChoice — 고른 자리를 섞기 전 번호로 되돌림", () => {
  it("보여 준 자리의 번호를 원래 번호로 바꾼다", () => {
    const choiceOrder = { q1: [3, 1, 4, 2] };
    expect(toOriginalChoice(choiceOrder, "q1", 1)).toBe(3);
    expect(toOriginalChoice(choiceOrder, "q1", 4)).toBe(2);
  });

  it("섞은 뒤 고른 자리가 원래 번호로 정확히 돌아온다", () => {
    const { choiceOrder } = shuffleAttempt(IDS, 99);
    for (const id of IDS) {
      const back = [1, 2, 3, 4].map((pos) => toOriginalChoice(choiceOrder, id, pos));
      expect([...back].sort()).toEqual([1, 2, 3, 4]);
    }
  });

  it("범위를 벗어난 자리는 거부한다", () => {
    expect(() => toOriginalChoice({ q1: [1, 2, 3, 4] }, "q1", 0)).toThrow();
    expect(() => toOriginalChoice({ q1: [1, 2, 3, 4] }, "q1", 5)).toThrow();
  });
});
