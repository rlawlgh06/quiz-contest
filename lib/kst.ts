// 시각 칸의 값을 한국 시각으로 읽는다. 공고 2.6.10항.
// 채점 프로그램은 datetime-local 칸에 '2026-12-15T09:00',
// 글 칸에 '2026-12-15T09:00:00+09:00' 을 넣는다.
// 시간대가 없는 값을 브라우저나 서버의 시간대로 읽으면 Vercel(UTC)에서 9시간이 어긋난다.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WITHOUT_ZONE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

export function parseKst(value: string): Date {
  const s = (value ?? "").trim();
  if (!s) throw new Error("시각이 비어 있음");

  const m = WITHOUT_ZONE.exec(s);
  if (m) {
    const [, y, mo, d, h, mi, sec] = m;
    const asUtc = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), sec ? Number(sec) : 0);
    return new Date(asUtc - KST_OFFSET_MS);
  }

  // 시간대가 붙어 있으면 그대로 존중한다.
  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) throw new Error(`시각 형식이 아님: ${value}`);
  return parsed;
}
