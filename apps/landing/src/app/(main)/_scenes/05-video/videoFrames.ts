import type { StageLayout } from '@/lib/stageLayout';
import { getFloatOffset } from './videoLayout';
import { getCardFile, getCardFrames, VIDEO_SOURCE, type VideoCard } from './videoSource';

const BACKGROUND_FILE = 'background.webp';
const FIRST_INTERVAL = 8;
// 한꺼번에 받으면 압축을 푸는 동안 앞 장면(03·04)이 끊김
const PARALLEL_LOADS = 3;
// 두 번 모두 받지 못한 파일을 다시 받기까지의 간격(ms)
const RETRY_DELAY = 5000;

/** 자리를 잡은 프레임부터 거꾸로. 모바일은 카드 그림에 옆 카드가 조금 섞여 있어, 한쪽만 먼저 보이지 않게 번갈아 받음 */
const getCardFiles = (layout: StageLayout, interval: number) =>
  VIDEO_SOURCE[layout].cards
    .flatMap((card) =>
      getCardFrames(card, interval).map((frame, order) => ({
        order,
        file: getCardFile(card, frame),
      })),
    )
    .sort((a, b) => a.order - b.order)
    .map(({ file }) => file);

/** 빨리 스크롤해도 전체 흐름이 보이도록 배경과 8장 간격을 먼저, 나머지를 그다음에 받는 순서 */
const getLoadOrder = (layout: StageLayout) => [
  ...new Set([
    BACKGROUND_FILE,
    ...getCardFiles(layout, FIRST_INTERVAL),
    ...getCardFiles(layout, VIDEO_SOURCE[layout].interval),
  ]),
];

export type VideoFrames = ReturnType<typeof loadVideoFrames>;

/** 프레임을 받기 시작하고, 받은 프레임을 canvas에 그리는 함수를 반환 */
export function loadVideoFrames(canvas: HTMLCanvasElement, layout: StageLayout) {
  const context = canvas.getContext('2d');
  const ready = new Map<string, ImageBitmap>();
  const queue = getLoadOrder(layout);
  const retried = new Set<string>();
  const failed = new Set<string>();
  let failedAt = 0;
  let running = 0;
  let drawn = '';
  let isStopped = false;

  const load = async (file: string) => {
    try {
      const response = await fetch(`/video/${layout}/${file}`);
      if (!response.ok) throw new Error(`프레임 받기 실패: ${response.status}`);
      // <img>는 그리는 순간 압축을 풀어 느린 기기에서 끊기므로 미리 풀어 둠
      const frame = await createImageBitmap(await response.blob());
      if (isStopped) frame.close();
      else ready.set(file, frame);
    } catch {
      // 한 번 더 시도. 배경은 없으면 아무것도 그릴 수 없어 바로, 나머지는 앞 프레임으로 대신하며 맨 뒤에
      if (retried.has(file)) {
        failed.add(file);
        failedAt = performance.now();
        return;
      }
      retried.add(file);
      if (file === BACKGROUND_FILE) queue.unshift(file);
      else queue.push(file);
    }
  };
  const loadNext = async () => {
    const file = queue.shift();
    if (file === undefined || isStopped) return;
    await load(file);
    await loadNext();
  };
  const start = async () => {
    running += 1;
    await loadNext();
    running -= 1;
  };
  const fillLoads = () => {
    while (running < PARALLEL_LOADS) void start();
  };
  fillLoads();

  /** 네트워크가 끊겼다 돌아온 경우에 대비해, 그리는 동안 받지 못한 파일을 남은 파일보다 먼저 다시 받음 */
  const retryFailed = () => {
    if (failed.size === 0 || performance.now() - failedAt < RETRY_DELAY) return;
    queue.unshift(...failed);
    failed.clear();
    fillLoads();
  };

  // 그래픽 연결이 끊기면 canvas가 비므로 돌아왔을 때 배경부터 다시 그림
  const handleRestored = () => {
    drawn = '';
  };
  canvas.addEventListener('contextrestored', handleRestored);

  /** 지금 시각의 카드. 아직 받지 못했으면 가장 가까운 앞 프레임 */
  const findCard = (card: VideoCard, time: number) => {
    for (let frame = Math.min(card.rest, Math.floor(time)); frame >= card.first; frame -= 1) {
      const file = getCardFile(card, frame);
      const image = ready.get(file);
      const { left, top } = card.area;
      if (image) return [{ file, image, x: left, y: top + getFloatOffset(card, time) }];
    }
    return [];
  };

  return {
    /** `time`은 원본 프레임 번호. 소수까지 받아 떠다니는 카드를 매끄럽게 옮김 */
    draw(time: number) {
      retryFailed();
      const background = ready.get(BACKGROUND_FILE);
      if (!context || !background) return;

      const cards = VIDEO_SOURCE[layout].cards.flatMap((card) => findCard(card, time));
      const next = [BACKGROUND_FILE, ...cards.map(({ file, y }) => `${file}@${y}`)].join();
      if (next === drawn) return;

      // 카드 프레임은 카드 말고는 투명하므로 배경으로 앞 카드를 지우고 그림
      context.drawImage(background, 0, 0);
      cards.forEach(({ image, x, y }) => context.drawImage(image, x, y));
      drawn = next;
    },
    dispose() {
      isStopped = true;
      canvas.removeEventListener('contextrestored', handleRestored);
      ready.forEach((frame) => frame.close());
    },
  };
}
