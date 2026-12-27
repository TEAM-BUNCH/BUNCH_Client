import Image from 'next/image';
import { stagePx, type StageLayout } from '@/lib/stageLayout';
import { BUNDLE_STEPS } from './bundleSteps';

// 시안의 빛 번짐
const DOT_GLOW = `0 0 ${stagePx(10)} ${stagePx(3)} rgb(255 255 255 / 70%), 0 0 ${stagePx(26)} ${stagePx(8)} rgb(255 255 255 / 25%)`;

// 문구가 제목과 폰에 닿기 전에 흐려지는 자리
const LIST_FADE: Record<StageLayout, [number, number, number, number]> = {
  desktop: [384.5, 435.5, 686.5, 836.5],
  mobile: [218, 232, 305, 323],
};

const getListMask = (layout: StageLayout) => {
  const [hiddenTop, shownTop, shownBottom, hiddenBottom] = LIST_FADE[layout].map(stagePx);
  return `linear-gradient(transparent ${hiddenTop}, #000 ${shownTop}, #000 ${shownBottom}, transparent ${hiddenBottom})`;
};

/** 07 스텝. 스크롤하면 폰이 아래에서 올라와 쌓이고 문구가 다음 단계로 넘어감 */
export function BundleScene({ layout }: { layout: StageLayout }) {
  return (
    <div data-bundle="scene" className="pointer-events-none absolute inset-0 opacity-0">
      <StepLine />
      <div data-bundle="phones" className="absolute inset-0 will-change-transform">
        {BUNDLE_STEPS.map((step) => (
          <Phone key={step.phoneLabel} layout={layout} {...step} />
        ))}
      </div>
      <StepCopy layout={layout} />
    </div>
  );
}

// 화면보다 긴 폰이 다음 단계의 폰과 겹치지 않도록 한 화면 높이에서 자름
const STEP_CLIP = 'inset(calc(50% - 50svh) -100vw)';

/** 동작 줄이기에서 보이는 정지 화면. 단계마다 한 화면씩 아래로 놓음 */
export function StillBundleScene({ layout }: { layout: StageLayout }) {
  return BUNDLE_STEPS.map((step, index) => (
    <div
      key={step.phoneLabel}
      className="absolute inset-x-0 h-full"
      style={{ top: `${index * 100}svh`, clipPath: STEP_CLIP }}
    >
      <StepLine hasProgress={index > 0} />
      <Phone layout={layout} {...step} />
      <StepCopy layout={layout} stillIndex={index} />
    </div>
  ));
}

// 점은 다가오는 단계 원이 뒤로 지나가도록 문구보다 위에 둠
function StepLine({ hasProgress = true }: { hasProgress?: boolean }) {
  return (
    <div aria-hidden="true">
      <div
        data-bundle="line"
        className="bg-primitive-gray-700 desktop:left-791.5 absolute top-[calc(50%-50svh)] left-30 h-lvh w-1 origin-top"
      />
      {hasProgress && (
        <div
          data-bundle="progress"
          className="desktop:top-355.5 desktop:left-791.5 desktop:h-94 absolute top-189 left-30 h-60 w-1 origin-bottom bg-linear-to-b from-transparent via-white/85 via-35% to-white will-change-transform"
        />
      )}
      <div
        data-bundle="dot"
        className="bg-surface-primary desktop:top-442.5 desktop:left-785 absolute top-242 left-23.5 z-10 size-14 rounded-full"
        style={{ boxShadow: DOT_GLOW }}
      />
    </div>
  );
}

// 폰 이미지 원본 크기. PC는 시안 2배, 모바일은 시안 3배
const PHONE_SIZE: Record<StageLayout, { width: number; height: number }> = {
  desktop: { width: 880, height: 1906 },
  mobile: { width: 780, height: 1578 },
};

type PhoneProps = Pick<(typeof BUNDLE_STEPS)[number], 'phone' | 'phoneLabel'> & {
  layout: StageLayout;
};

function Phone({ phone, phoneLabel, layout }: PhoneProps) {
  return (
    <div
      data-bundle="phone"
      className="desktop:top-115.5 desktop:left-198 desktop:w-440 desktop:rounded-r13 rounded-r10 absolute top-338 left-73 w-260 origin-top overflow-hidden will-change-transform"
    >
      <Image
        src={phone[layout]}
        alt={phoneLabel}
        {...PHONE_SIZE[layout]}
        unoptimized
        fetchPriority="low"
        className="h-auto w-full"
      />
      <div data-bundle="shade" className="absolute inset-0 bg-black opacity-0" />
    </div>
  );
}

/** 세로선 위의 단계 원. 지나온 단계는 흰색으로 채워짐 */
function StepMark({ isOn }: { isOn: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-bundle="mark"
      data-on={isOn}
      className="border-primitive-gray-600 bg-surface-inversed-strong desktop:top-8 desktop:-left-57 absolute top-5 -left-49 size-12 rounded-full border-[1.5px] transition-colors duration-300 data-[on=true]:border-white data-[on=true]:bg-white motion-reduce:transition-none"
    />
  );
}

type StepCopyProps = { layout: StageLayout; stillIndex?: number };

function StepCopy({ layout, stillIndex }: StepCopyProps) {
  const isStill = stillIndex !== undefined;
  const mask = getListMask(layout);

  return (
    <div data-bundle="copy" className="absolute inset-0 break-keep whitespace-pre-line">
      <h2
        aria-hidden={(isStill && stillIndex > 0) || undefined}
        className="typography-title-3-medium desktop:typography-heading-1-medium desktop:top-278.5 desktop:left-843 absolute top-144 left-73"
      >
        {'함께 보낸 하루를,\n하나의 번들로'}
      </h2>
      <div className="absolute inset-0" style={{ maskImage: mask, WebkitMaskImage: mask }}>
        <ol
          data-bundle="list"
          className="desktop:top-436.5 desktop:left-843 desktop:w-279 absolute top-238 left-73 w-286"
          style={isStill ? { transform: `translateY(${-25 * stillIndex}%)` } : undefined}
        >
          {BUNDLE_STEPS.map(({ title, text }, index) => (
            <li
              key={title.desktop}
              data-bundle="item"
              className={`desktop:h-300 relative h-120 ${isStill && index !== stillIndex ? 'invisible' : ''}`}
            >
              <StepMark isOn={isStill ? index <= stillIndex : index === 0} />
              <h3 className="typography-label-2-medium desktop:typography-title-2-medium">
                {title[layout]}
              </h3>
              <p className="typography-caption-3-regular desktop:typography-body-2-regular text-primitive-gray-400 desktop:mt-12 mt-4 opacity-80">
                {text[layout]}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
