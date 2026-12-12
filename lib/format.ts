/** 화면에 보이는 시각은 모두 한국 시각으로 적는다. 서버가 어느 시간대에 있든 같다. */
const KST = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  dateStyle: "medium",
  timeStyle: "short",
});

export function kstText(iso: string): string {
  return KST.format(new Date(iso));
}

export type Phase = "시작 전" | "진행 중" | "끝남";

/** 지금이 어느 때인지는 서버 시각으로 정한다(공고 2.2절 5번). */
export function phaseOf(startsAt: string, endsAt: string, now: number): Phase {
  if (now < Date.parse(startsAt)) return "시작 전";
  if (now <= Date.parse(endsAt)) return "진행 중";
  return "끝남";
}
