import { describe, it, expect } from "vitest";
import { parseKst } from "../lib/kst";

describe("parseKst — 채점 프로그램이 넣는 한국 시각 (공고 2.6.10항)", () => {
  it("datetime-local 형식을 한국 시각으로 읽는다", () => {
    expect(parseKst("2026-12-15T09:00").toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });

  it("초까지 있는 datetime-local 도 읽는다", () => {
    expect(parseKst("2026-12-15T09:00:30").toISOString()).toBe("2026-12-15T00:00:30.000Z");
  });

  it("+09:00 이 붙은 형식도 읽는다", () => {
    expect(parseKst("2026-12-15T09:00:00+09:00").toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });

  it("Z 가 붙었으면 그 시간대를 존중한다", () => {
    expect(parseKst("2026-12-15T00:00:00Z").toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });

  it("자정을 넘기는 값도 날짜가 하루 당겨진다", () => {
    expect(parseKst("2026-12-15T08:00").toISOString()).toBe("2026-12-14T23:00:00.000Z");
  });

  it("빈 값이나 엉뚱한 값은 거부한다", () => {
    expect(() => parseKst("")).toThrow();
    expect(() => parseKst("어제")).toThrow();
  });
});
