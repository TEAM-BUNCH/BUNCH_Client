import { CARD_FRAME_COUNT, VIDEO } from './videoLayout';

const FIRST_INTERVAL = 8;
// 한꺼번에 받으면 압축을 푸는 동안 앞 장면(03·04)이 끊김
const PARALLEL_LOADS = 3;

const getFrameUrl = (index: number) =>
  index === 0 ? '/video/background.webp' : `/video/cards${String(index).padStart(2, '0')}.webp`;

// 빨리 스크롤해도 전체 흐름이 보이도록 배경과 8장 간격을 먼저, 나머지를 그다음에 받는 순서
const INDEXES = Array.from({ length: CARD_FRAME_COUNT + 1 }, (_, index) => index);
const LOAD_ORDER = [
  ...INDEXES.filter((index) => index % FIRST_INTERVAL === 0),
  ...INDEXES.filter((index) => index % FIRST_INTERVAL !== 0),
];

export type VideoFrames = ReturnType<typeof loadVideoFrames>;

/** 프레임을 받기 시작하고, 받은 프레임을 canvas에 그리는 함수를 반환 */
export function loadVideoFrames(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  const ready: (ImageBitmap | undefined)[] = [];
  const queue = [...LOAD_ORDER];
  let drawn: number | undefined;
  const retried = new Set<number>();
  let isStopped = false;

  const load = async (index: number) => {
    try {
      const response = await fetch(getFrameUrl(index));
      if (!response.ok) throw new Error(`프레임 받기 실패: ${response.status}`);
      // <img>는 그리는 순간 압축을 풀어 느린 기기에서 끊기므로 미리 풀어 둠
      const frame = await createImageBitmap(await response.blob());
      if (isStopped) frame.close();
      else ready[index] = frame;
    } catch {
      // 한 번 더 시도. 배경은 없으면 아무것도 그릴 수 없어 바로, 나머지는 앞 프레임으로 대신하며 맨 뒤에
      if (retried.has(index)) return;
      retried.add(index);
      if (index === 0) queue.unshift(index);
      else queue.push(index);
    }
  };
  const loadNext = async () => {
    const index = queue.shift();
    if (index === undefined || isStopped) return;
    await load(index);
    await loadNext();
  };
  for (let count = 0; count < PARALLEL_LOADS; count += 1) void loadNext();

  // 그래픽 연결이 끊기면 canvas가 비므로 돌아왔을 때 배경부터 다시 그림
  const handleRestored = () => {
    drawn = undefined;
  };
  canvas.addEventListener('contextrestored', handleRestored);

  return {
    draw(index: number) {
      const background = ready[0];
      if (!context || !background) return;

      let nearest = index;
      while (nearest > 0 && !ready[nearest]) nearest -= 1;
      if (nearest === drawn) return;

      const cards = ready[nearest];
      // 카드 프레임은 카드 영역 전체를 덮으므로 배경은 처음과 되감아 카드가 없어질 때만 그림
      if (drawn === undefined || nearest === 0) context.drawImage(background, 0, 0);
      if (nearest > 0 && cards) context.drawImage(cards, VIDEO.cards.x, VIDEO.cards.y);
      drawn = nearest;
    },
    dispose() {
      isStopped = true;
      canvas.removeEventListener('contextrestored', handleRestored);
      ready.forEach((frame) => frame?.close());
    },
  };
}
