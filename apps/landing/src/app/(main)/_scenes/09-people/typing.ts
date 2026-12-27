import type gsap from 'gsap';

type TypingTimes = { cursorAt: number; from: number; length: number };

/** 제목 글자를 `from`부터 `length` 동안 고르게 하나씩 보이고, 커서를 마지막 글자 뒤로 옮김 */
export function addTyping(
  timeline: gsap.core.Timeline,
  title: Element | undefined,
  { cursorAt, from, length }: TypingTimes,
) {
  if (!title) return timeline;
  const chars = [...title.querySelectorAll('[data-typing="char"]')];
  const cursors = [...title.querySelectorAll('[data-typing="cursor"]')];

  timeline
    .set(chars, { visibility: 'hidden' }, 0)
    .set(cursors, { opacity: 0 }, 0)
    .set(cursors[0] ?? [], { opacity: 1 }, cursorAt);
  chars.forEach((char, index) => {
    const at = from + (length * (index + 0.5)) / chars.length;
    timeline
      .set(char, { visibility: 'visible' }, at)
      .set(cursors[index] ?? [], { opacity: 0 }, at)
      .set(cursors[index + 1] ?? [], { opacity: 1 }, at);
  });
  return timeline;
}
