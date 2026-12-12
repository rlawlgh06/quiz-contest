// 응시자마다 문항 순서와 선택지 순서를 섞는다. 공고 2.2절 7번.
// seed 를 받아 같은 seed 면 같은 결과를 낸다. 응시 행에 저장해 두고 새로 고쳐도
// 같은 순서를 다시 만들 수 있어야 하기 때문이다(공고 2.2절 4번 「같은 응시를 이어 풀게」).

export type ChoiceOrder = Record<string, number[]>;
export type AttemptOrder = { questionOrder: string[]; choiceOrder: ChoiceOrder };

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], next: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function shuffleAttempt(questionIds: string[], seed: number): AttemptOrder {
  const next = makeRng(seed);
  const questionOrder = shuffled(questionIds, next);
  const choiceOrder: ChoiceOrder = {};
  for (const id of questionOrder) choiceOrder[id] = shuffled([1, 2, 3, 4], next);
  return { questionOrder, choiceOrder };
}

/**
 * 응시자가 고른 「자리」(1~4)를 섞기 전 번호로 되돌린다.
 * qz_responses.choice 와 qz_questions.correct_choice 는 섞기 전 번호다(공고 2.7.3항).
 */
export function toOriginalChoice(
  choiceOrder: ChoiceOrder,
  questionId: string,
  shownPosition: number,
): number {
  const order = choiceOrder[questionId];
  if (!order) throw new Error(`섞은 순서를 모르는 문항: ${questionId}`);
  if (!Number.isInteger(shownPosition) || shownPosition < 1 || shownPosition > order.length) {
    throw new Error(`선택지 자리가 범위를 벗어남: ${shownPosition}`);
  }
  return order[shownPosition - 1];
}
