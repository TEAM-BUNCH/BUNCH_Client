import { spawnSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import {
  getCardFile,
  getCardFrames,
  type Point,
  VIDEO_SOURCE,
  type VideoCard,
  type VideoSource,
} from '../src/features/scenes/video/videoSource.ts';

// 05 영상을 배경 한 장과 카드 프레임으로 변환:
// pnpm --filter @app/landing video:build <desktop|mobile> <원본.mp4의 절대 경로>
// 원본은 용량이 커서 저장소에 없음. ffmpeg는 따로 설치하거나 FFMPEG_PATH로 위치 지정

// 카드가 나오기 전 프레임
const BACKGROUND_FRAME = 10;

const FFMPEG = process.env.FFMPEG_PATH ?? 'ffmpeg';
const WEBP = { effort: 6, smartSubsample: true };
const ASSETS = new URL('../src/features/scenes/assets/', import.meta.url);
// 동작 줄이기에서 보이는 마지막 장면
const STILL = {
  desktop: { file: 'videoStill.webp', width: 1920 },
  mobile: { file: 'videoStillMobile.webp', width: 1080 },
};

type Area = { left: number; top: number; width: number; height: number };
/** 원본 파일의 경로와 그 영상의 값 */
type Input = { path: string; source: VideoSource };

/** 다른 크기나 길이의 영상이 억지로 맞춰져 찌그러지는 것을 방지 */
function checkSource({ path, source }: Input) {
  const result = spawnSync(
    FFMPEG,
    [
      '-i',
      path,
      '-map',
      '0:v:0',
      '-fps_mode',
      'passthrough',
      '-progress',
      'pipe:1',
      '-f',
      'null',
      '-',
    ],
    {
      encoding: 'utf8',
    },
  );
  if (result.error) throw new Error('ffmpeg를 실행하지 못했습니다', { cause: result.error });
  if (result.status !== 0) throw new Error(`영상을 읽지 못했습니다\n${result.stderr}`);

  const size = result.stderr.match(/Video:.*?\b(\d{3,}x\d{3,})\b/)?.[1];
  const frames = Number([...result.stdout.matchAll(/frame=\s*(\d+)/g)].at(-1)?.[1]);
  const { original } = source;
  if (size !== `${original.width}x${original.height}` || frames !== original.frames) {
    throw new Error(`videoSource.ts의 원본과 다릅니다: ${size}, ${frames}장`);
  }
}

/** 원본에서 고른 프레임의 한 영역을 압축하지 않은 RGB로 추출 */
function extract({ path, source }: Input, frames: number[], area: Area) {
  const select = frames.map((frame) => `eq(n,${frame})`).join('+');
  const filters = [
    `select='${select}'`,
    `scale=${source.width}:${source.height}:flags=lanczos+accurate_rnd+full_chroma_int`,
    'format=rgb24',
    `crop=${area.width}:${area.height}:${area.left}:${area.top}`,
  ];
  const result = spawnSync(
    FFMPEG,
    [
      '-loglevel',
      'error',
      '-i',
      path,
      '-vf',
      filters.join(','),
      '-fps_mode',
      'passthrough',
      '-f',
      'rawvideo',
      '-',
    ],
    { maxBuffer: 1024 ** 3, stdio: ['ignore', 'pipe', 'inherit'] },
  );
  if (result.error) throw new Error('ffmpeg를 실행하지 못했습니다', { cause: result.error });

  const bytes = area.width * area.height * 3;
  if (result.status !== 0 || result.stdout.length !== bytes * frames.length) {
    throw new Error(`프레임 ${frames.length}장을 추출하지 못했습니다`);
  }
  return frames.map((_, index) => result.stdout.subarray(index * bytes, (index + 1) * bytes));
}

const toImage = (
  data: Uint8Array,
  { width, height }: Omit<Area, 'left' | 'top'>,
  channels: 1 | 3,
) => sharp(data, { raw: { width, height, channels } });

/** 점들을 모두 감싸는 볼록한 윤곽 */
function getHull(points: Point[]) {
  const sorted = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const isTurningIn = (a: Point, b: Point, c: Point) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 0;
  const getSide = (side: Point[]) => {
    const hull: Point[] = [];
    for (const point of side) {
      while (hull.length > 1 && isTurningIn(hull.at(-2)!, hull.at(-1)!, point)) hull.pop();
      hull.push(point);
    }
    return hull.slice(0, -1);
  };
  return [...getSide(sorted), ...getSide(sorted.toReversed())];
}

/** 날아오는 카드와 그림자의 윤곽. 배경과 색이 비슷한 테두리가 깎이지 않게, 배경과 다른 점을 모두 감쌈 */
async function getMovingOutline(frame: Buffer, background: Buffer, area: Area) {
  // 압축 잡티를 카드로 보지 않도록 살짝 흐린 뒤 비교
  const [after, before] = await Promise.all(
    [frame, background].map((image) => toImage(image, area, 3).blur(2).raw().toBuffer()),
  );
  const isCard = (x: number, y: number) => {
    const at = (y * area.width + x) * 3;
    return [0, 1, 2].some((color) => Math.abs(after![at + color]! - before![at + color]!) > 3);
  };
  const columns = Array.from({ length: area.width }, (_, x) => x);
  const edges = Array.from({ length: area.height }, (_, y) =>
    [columns.find((x) => isCard(x, y)), columns.findLast((x) => isCard(x, y))]
      .filter((x) => x !== undefined)
      .map((x) => [x, y] as const),
  ).flat();
  const hull = getHull(edges);
  if (hull.length < 3) throw new Error('카드가 없는 프레임입니다. first 값을 확인하세요');

  return `M${hull.join('L')}Z`;
}

/** 떠다니는 카드가 자리를 잡은 순간의 윤곽. 카드만 떠다니고 주변 배경은 따라 움직이지 않게 모서리까지 맞춤 */
function getRestOutline(corners: readonly Point[]) {
  // 기울어진 카드라 긴 변과 짧은 변에서 둥근 모서리가 차지하는 길이가 다름
  const [long, short] = [26, 19];
  const toward = (from: Point, to: Point, length: number): Point => {
    const ratio = length / Math.hypot(to[0] - from[0], to[1] - from[1]);
    return [from[0] + (to[0] - from[0]) * ratio, from[1] + (to[1] - from[1]) * ratio];
  };
  const curves = corners.map((corner, index) => {
    const before = corners[(index + 3) % 4]!;
    const after = corners[(index + 1) % 4]!;
    const [into, out] = index % 2 === 0 ? [short, long] : [long, short];
    // 0.45는 원호에 가까운 곡선이 되는 조절점 위치
    const points = [
      toward(corner, before, into * 0.45),
      toward(corner, after, out * 0.45),
      toward(corner, after, out),
    ];
    return `${toward(corner, before, into).join()}C${points.join(' ')}`;
  });
  return `M${curves.join('L')}Z`;
}

/** 윤곽 안쪽만 남기는 투명도. 배경은 선명한 한 장을 그대로 쓰기 위함 */
const getAlpha = (outline: string, margin: number, { width, height }: Area) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path d="${outline}" fill="#fff" stroke="#fff" stroke-width="${margin * 2}" stroke-linejoin="round"/></svg>`,
    ),
  )
    .extractChannel('alpha')
    .raw()
    .toBuffer();

/** 가로와 세로로 한 번씩 흐리게 처리. 소수까지 계산해 옅은 그림자가 계단지지 않음 */
function blur(values: Float32Array, { width, height }: Area, sigma: number) {
  const radius = Math.ceil(sigma * 2.5);
  const weights = Array.from({ length: radius * 2 + 1 }, (_, at) =>
    Math.exp(-((at - radius) ** 2) / (2 * sigma ** 2)),
  );
  const pass = (from: Float32Array, stride: number) =>
    from.map((_, pixel) =>
      weights.reduce((sum, weight, at) => {
        const shift = at - radius;
        const x = (pixel % width) + (stride === 1 ? shift : 0);
        const isInside = x >= 0 && x < width;
        return sum + weight * (isInside ? (from[pixel + shift * stride] ?? 0) : 0);
      }, 0),
    );
  return pass(pass(values, 1), width).subarray(0, width * height);
}

/** 떠다니는 카드와 검은 그림자만 담은 그림. 카드가 떠다닐 때 주변 배경은 따라 움직이지 않게 함 */
async function getFloatingCard(
  frame: Uint8Array,
  background: Uint8Array,
  area: Area,
  corners: readonly Point[],
) {
  const { width, height } = area;
  // 잰 꼭짓점이 1~2px 어긋나도 흰 테두리가 잘리지 않게 두는 여유
  const cardAlpha = await getAlpha(getRestOutline(corners), 3, area);
  const getLight = (image: Uint8Array, pixel: number) =>
    image[pixel * 3]! + image[pixel * 3 + 1]! + image[pixel * 3 + 2]!;

  // 카드 바깥에서 배경이 어두워진 비율이 그림자의 투명도
  const lost = new Float32Array(width * height);
  const light = new Float32Array(width * height);
  cardAlpha.forEach((alpha, pixel) => {
    if (alpha > 0) return;
    light[pixel] = getLight(background, pixel);
    lost[pixel] = light[pixel] - getLight(frame, pixel);
  });
  const [lostAround, lightAround] = [lost, light].map((values) => blur(values, area, 3));

  const pixels = new Uint8Array(width * height * 4);
  cardAlpha.forEach((alpha, pixel) => {
    const inside = alpha / 255;
    const shadow = Math.max(0, lostAround![pixel]! / Math.max(1, lightAround![pixel]!));
    const total = inside + (1 - inside) * shadow;
    for (let color = 0; color < 3 && total > 0; color += 1) {
      pixels[pixel * 4 + color] = Math.round((frame[pixel * 3 + color]! * inside) / total);
    }
    pixels[pixel * 4 + 3] = Math.round(total * 255);
  });
  return sharp(pixels, { raw: { width, height, channels: 4 } });
}

/** 카드 한 장이 날아와 자리를 잡을 때까지의 프레임 파일 */
async function buildCard(input: Input, card: VideoCard) {
  const { area, rest, float } = card;
  // ffmpeg는 번호와 상관없이 앞 프레임부터 내보내므로 순서를 맞춤
  const numbers = getCardFrames(card, input.source.interval).toReversed();
  const [background, ...frames] = extract(input, [BACKGROUND_FRAME, ...numbers], area);
  if (!background) throw new Error('추출한 프레임이 없습니다');

  return Promise.all(
    frames.map(async (frame, index) => {
      const number = numbers[index]!;
      const isRest = number === rest;
      const getMovingCard = async () =>
        toImage(frame, area, 3).joinChannel(
          await getAlpha(await getMovingOutline(frame, background, area), 4, area),
          { raw: { width: area.width, height: area.height, channels: 1 } },
        );
      const image =
        isRest && float
          ? await getFloatingCard(frame, background, area, float.corners)
          : await getMovingCard();
      const file = image.webp({
        ...WEBP,
        quality: isRest ? 90 : 75,
        alphaQuality: isRest ? 100 : 90,
      });
      return [getCardFile(card, number), await file.toBuffer()] as const;
    }),
  );
}

async function build(layout: keyof typeof VIDEO_SOURCE, path: string) {
  const source = VIDEO_SOURCE[layout];
  const input = { path, source };
  const whole = { left: 0, top: 0, width: source.width, height: source.height };
  const output = new URL(`../public/video/${layout}/`, import.meta.url);
  checkSource(input);
  const lastFrame = source.original.frames - 1;
  const [background, still] = extract(input, [BACKGROUND_FRAME, lastFrame], whole);
  if (!background || !still) throw new Error('추출한 프레임이 없습니다');

  const backgroundFile = await toImage(background, whole, 3)
    .webp({ ...WEBP, quality: 90 })
    .toBuffer();
  const stillFile = await toImage(still, whole, 3)
    .resize(STILL[layout].width)
    .webp({ ...WEBP, quality: 80 })
    .toBuffer();
  const files: (readonly [string, Buffer])[] = [['background.webp', backgroundFile]];
  for (const card of source.cards) files.push(...(await buildCard(input, card)));

  // 변환이 모두 끝난 뒤에만 이전 결과를 교체
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  await writeFile(new URL(STILL[layout].file, ASSETS), stillFile);
  await Promise.all(files.map(([name, file]) => writeFile(new URL(name, output), file)));
  console.log(`${layout}: 배경 1장, 카드 ${files.length - 1}장`);
}

const [layout, path] = process.argv.slice(2);
if ((layout !== 'desktop' && layout !== 'mobile') || !path) {
  throw new Error('desktop이나 mobile, 원본 영상의 경로를 순서대로 넣으세요');
}
await build(layout, path);
