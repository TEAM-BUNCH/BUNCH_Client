import Image from 'next/image';
import type { StageLayout } from '@/lib/stageLayout';
import { DAILY_CARDS, DESKTOP_BAR_TURN } from './dailyLayout';

// 폰 이미지 원본 크기. PC는 시안 2배, 모바일은 시안 3배
const PHONE_SIZE: Record<StageLayout, { width: number; height: number }> = {
  desktop: { width: 412, height: 890 },
  mobile: { width: 540, height: 1170 },
};

// 카드마다 다른 자리. 모바일은 두 문구와 두 폰이 같은 자리에서 바뀜
const CARD_PLACE = [
  { copy: 'desktop:left-167 desktop:top-336.5', phone: 'desktop:left-442 desktop:top-336.5' },
  { copy: 'desktop:left-760 desktop:top-338.5', phone: 'desktop:left-1030 desktop:top-346.5' },
];
// PC는 01 단계(시안 08-1) 자리. 02로 넘어가며 `DESKTOP_BAR_TURN`만큼 옮겨 감
const BAR_PLACE = [
  'left-16 w-167.5 desktop:left-131 desktop:w-517',
  'left-191.5 w-167.5 desktop:left-654 desktop:w-593',
];
const TURNED_BAR = [
  `scaleX(${DESKTOP_BAR_TURN.firstScale})`,
  `translateX(${DESKTOP_BAR_TURN.secondShift}%)`,
];

/** 08 일상. 07 아래에서 올라와 피드(01)와 콕(02)을 차례로 보여 줌 */
export function DailyScene({ layout }: { layout: StageLayout }) {
  return (
    <div
      data-daily="scene"
      className="pointer-events-none absolute inset-0 opacity-0 will-change-transform"
    >
      <Backdrop />
      <Heading />
      {BAR_PLACE.map((place) => (
        <Bar key={place} place={place} />
      ))}
      {DAILY_CARDS.map((card, index) => (
        <Copy key={card.number} index={index} />
      ))}
      {DAILY_CARDS.map((card, index) => (
        <Phone key={card.number} index={index} layout={layout} />
      ))}
    </div>
  );
}

/** 동작 줄이기에서 보이는 정지 화면. 01과 02를 한 화면씩 아래로 놓음 */
export function StillDailyScene({ layout }: { layout: StageLayout }) {
  return DAILY_CARDS.map((card, current) => (
    <div
      key={card.number}
      className="absolute inset-x-0 h-full"
      style={{ top: `${current * 100}svh` }}
    >
      <Heading isRepeat={current > 0} />
      {BAR_PLACE.map((place, index) => (
        <Bar
          key={place}
          place={place}
          fill={index <= current ? 1 : 0}
          turned={layout === 'desktop' && current > 0 ? TURNED_BAR[index] : undefined}
        />
      ))}
      {DAILY_CARDS.map((other, index) =>
        layout === 'mobile' && index !== current ? null : (
          <Copy key={other.number} index={index} still={index === current ? 'on' : 'off'} />
        ),
      )}
      <Phone index={current} layout={layout} isStill />
    </div>
  ));
}

/** 올라오는 동안 뒤의 07을 가리는 바탕 */
function Backdrop() {
  return (
    <div
      aria-hidden="true"
      className="bg-surface-inversed-strong absolute top-[calc(50%-50lvh)] left-1/2 h-[200lvh] w-screen -translate-x-1/2"
    />
  );
}

/** 정지 화면에서 되풀이되는 제목은 보조기술이 한 번만 읽도록 숨김 */
function Heading({ isRepeat = false }: { isRepeat?: boolean }) {
  return (
    <h2
      aria-hidden={isRepeat || undefined}
      className="typography-title-3-medium desktop:typography-heading-1-medium desktop:top-121.5 desktop:left-122 absolute top-144 left-16 whitespace-pre-line"
    >
      {'다른 번치들의 일상에서\n우리의 다음 약속을'}
    </h2>
  );
}

type BarProps = { place: string; fill?: number; turned?: string | undefined };

function Bar({ place, fill, turned }: BarProps) {
  return (
    <div
      aria-hidden="true"
      data-daily="track"
      className={`bg-primitive-gray-700 desktop:top-295.5 absolute top-238 h-1 origin-left ${place}`}
      style={turned ? { transform: turned } : undefined}
    >
      <div
        data-daily="bar"
        className="bg-primitive-gray-300 h-full origin-left"
        style={fill === undefined ? undefined : { transform: `scaleX(${fill})` }}
      />
    </div>
  );
}

type CopyProps = { index: number; still?: 'on' | 'off' };

function Copy({ index, still }: CopyProps) {
  const card = DAILY_CARDS[index];
  if (!card) return null;
  const isOff = still === 'off';

  return (
    <div
      data-daily="copy"
      aria-hidden={isOff || undefined}
      className={`absolute top-263 left-16 whitespace-pre-line ${CARD_PLACE[index]?.copy ?? ''}`}
    >
      <div data-daily="head" className={isOff ? 'opacity-40' : undefined}>
        <p className="typography-label-2-medium desktop:typography-label-1-medium text-primitive-gray-500">
          {card.number}
        </p>
        <h3 className="typography-label-1-medium desktop:typography-title-2-medium mt-12">
          {card.title}
        </h3>
      </div>
      <div data-daily="text" className={isOff ? 'invisible' : undefined}>
        <p className="typography-caption-3-regular desktop:typography-body-2-regular text-primitive-gray-400 mt-12 opacity-80">
          {card.text}
        </p>
      </div>
    </div>
  );
}

type PhoneProps = { index: number; layout: StageLayout; isStill?: boolean };

function Phone({ index, layout, isStill = false }: PhoneProps) {
  const card = DAILY_CARDS[index];
  if (!card) return null;

  return (
    <div
      data-daily="phone"
      className={`rounded-r10 desktop:rounded-r11 desktop:w-205.5 absolute top-443 left-179 w-180 overflow-hidden will-change-transform ${isStill ? '' : 'opacity-0'} ${CARD_PLACE[index]?.phone ?? ''}`}
    >
      <Image
        src={card.phone[layout]}
        alt={card.phoneLabel}
        {...PHONE_SIZE[layout]}
        unoptimized
        fetchPriority="low"
        className="h-auto w-full"
      />
    </div>
  );
}
