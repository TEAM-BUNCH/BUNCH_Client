import { fireEvent, render, screen } from '@testing-library/react';
import gsap from 'gsap';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { FOOTER_LINKS, GMAIL_COMPOSE_URL, INSTAGRAM_URL, MAIL_URL } from '@/constants/footerLinks';
import { APP_STORE_URL } from '@/constants/headerLinks';
import { BLOCKS, CTA_STEP, CTA_TIME, CTA_TITLE, REWIND_FROM } from './ctaLayout';
import { CtaScene, StillCtaScene } from './CtaScene';
import { createCtaTimeline } from './ctaTimeline';

describe.each(['desktop', 'mobile'] as const)('CTA(%s)', (layout) => {
  const setup = () => {
    const { container } = render(<CtaScene layout={layout} getStep={() => 0} />);
    const read = (name: string, property: string) =>
      [...container.querySelectorAll(`[data-cta="${name}"]`)].map((element) =>
        Number(gsap.getProperty(element, property)),
      );
    const timeline = createCtaTimeline(container, layout);

    return (seconds: number) => {
      timeline.time(seconds);
      return {
        sub: read('sub', 'opacity')[0],
        button: read('button', 'opacity')[0],
        buttonScale: read('button', 'scale')[0],
        blocks: read('block', 'opacity'),
        drops: read('block', 'yPercent'),
        footer: read('footer', 'opacity')[0],
        pointer: ['button', 'footer'].map((name) =>
          gsap.getProperty(container.querySelector(`[data-cta="${name}"]`), 'pointerEvents'),
        ),
      };
    };
  };

  it('시작하면 아무것도 보이지 않고, 끝나면 블록이 바닥에 쌓이고 모든 문구가 보인다', () => {
    const getState = setup();
    const start = getState(0);

    expect(start.sub).toBe(0);
    expect(start.button).toBe(0);
    expect(start.blocks.every((opacity) => opacity === 0)).toBe(true);
    expect(start.footer).toBe(0);
    expect(start.pointer).toEqual(['none', 'none']);

    const end = getState(10);
    expect(end.sub).toBe(1);
    expect(end.button).toBe(1);
    expect(end.buttonScale).toBe(1);
    expect(end.blocks).toHaveLength(BLOCKS[layout].length);
    expect(end.blocks.every((opacity) => opacity === 1)).toBe(true);
    expect(end.drops.every((drop) => drop === 0)).toBe(true);
    expect(end.footer).toBe(1);
    expect(end.pointer).toEqual(['auto', 'auto']);
    // 되감으면 다시 누를 수 없음
    expect(getState(0).pointer).toEqual(['none', 'none']);
  });

  it('블록은 정해진 차례로 위에서 떨어진다', () => {
    const getState = setup();
    const { from, gap, length } = CTA_TIME[layout].blocks;

    const [first = 0, second = 0] = getState(from + gap / 2).blocks;
    expect([first, second]).toEqual([1, 0]);
    expect(getState(from + 0.01).drops[0]).toBeLessThan(-100);
    expect(getState(from + length).drops[0]).toBe(0);
  });

  it('시안 밖으로 이은 블록도 시안의 마지막 블록이 착지할 때까지 다 떨어진다', () => {
    const getState = setup();
    const { from, gap, length } = CTA_TIME[layout].blocks;
    const lastFigmaSlot = { desktop: 19, mobile: 12 }[layout];

    expect(BLOCKS[layout].length).toBeGreaterThan(lastFigmaSlot + 1);
    expect(getState(from + lastFigmaSlot * gap + length).drops.every((drop) => drop === 0)).toBe(
      true,
    );
  });
});

it('타일이 다 차면 10이 보이고, 스크롤을 올려도 되감기가 끝날 때까지 남는다', () => {
  let step = 0;
  const { container } = render(<CtaScene layout="desktop" getStep={() => step} />);
  const scene = container.querySelector('[data-cta="scene"]');
  const button = screen.getByRole('link', { name: /App Store에서 받기/ });
  const isShown = () => gsap.getProperty(scene, 'opacity') === 1;

  expect(isShown()).toBe(false);
  step = CTA_STEP;
  gsap.ticker.tick();
  expect(isShown()).toBe(true);

  fireEvent.focus(button);
  step = (REWIND_FROM + CTA_STEP) / 2;
  gsap.ticker.tick();
  expect(isShown()).toBe(true);
  expect(gsap.getProperty(scene, 'pointerEvents')).toBe('auto');

  // 맨 위로 멀리 가면 되감기를 끝내고 바로 숨김
  step = 0;
  gsap.ticker.tick();
  expect(isShown()).toBe(false);
  expect(gsap.getProperty(scene, 'pointerEvents')).toBe('none');
  expect(gsap.getProperty(button, 'opacity')).toBe(0);
});

it('되감기가 끝나 10이 숨으면 앱 받기 버튼도 눌리지 않는다', () => {
  // 테스트에는 Tailwind가 없어, 버튼이 스스로 눌리게 하는 class가 붙으면 잡히도록 같은 규칙을 넣음
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = '.pointer-events-auto { pointer-events: auto }';
  onTestFinished(() => style.remove());
  let step = CTA_STEP;
  render(<CtaScene layout="desktop" getStep={() => step} />);
  const button = screen.getByRole('link', { name: /App Store에서 받기/ });
  gsap.ticker.tick();
  gsap.updateRoot(gsap.ticker.time + 10);
  step = (REWIND_FROM + CTA_STEP) / 2;
  gsap.ticker.tick();
  gsap.updateRoot(gsap.ticker.time + 10);
  gsap.ticker.tick();

  expect(gsap.getProperty(button.closest('[data-cta="scene"]'), 'opacity')).toBe(0);
  expect(getComputedStyle(button).pointerEvents).not.toBe('auto');
});

it('되감는 중에 키보드로 버튼에 닿으면 되감기를 멈추고 끝 상태를 유지한다', () => {
  let step = CTA_STEP;
  render(<CtaScene layout="desktop" getStep={() => step} />);
  const button = screen.getByRole('link', { name: /App Store에서 받기/ });
  gsap.ticker.tick();
  step = (REWIND_FROM + CTA_STEP) / 2;
  gsap.ticker.tick();

  fireEvent.focus(button);
  gsap.updateRoot(gsap.ticker.time + 2);
  expect(gsap.getProperty(button, 'opacity')).toBe(1);

  // 포커스가 나가면 다시 되감음
  fireEvent.blur(button);
  gsap.updateRoot(gsap.ticker.time + 4);
  expect(gsap.getProperty(button, 'opacity')).toBeLessThan(1);
});

it('키보드로 버튼에 닿으면 재생을 건너뛰어 바로 보이고, 장면 전이면 장면까지 스크롤한다', () => {
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  let step = 0;
  render(<CtaScene layout="desktop" getStep={() => step} />);
  const button = screen.getByRole('link', { name: /App Store에서 받기/ });

  fireEvent.focus(button);
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(gsap.getProperty(button, 'opacity')).toBe(1);

  // 스크롤이 따라오기 전 프레임에도 숨기지 않음
  gsap.ticker.tick();
  expect(gsap.getProperty(button, 'opacity')).toBe(1);
  expect(gsap.getProperty(button.closest('[data-cta="scene"]'), 'opacity')).toBe(1);

  step = CTA_STEP;
  fireEvent.focus(button);
  expect(scrollTo).toHaveBeenCalledTimes(1);
  scrollTo.mockRestore();
});

it('동작 줄이기에서는 제목, 앱 받기 버튼, 푸터가 다 보인다', () => {
  render(<StillCtaScene layout="mobile" />);

  expect(screen.getByRole('heading', { level: 2, name: CTA_TITLE.join(' ') })).toBeTruthy();
  expect(screen.getByRole('link', { name: /App Store에서 받기/ }).getAttribute('href')).toBe(
    APP_STORE_URL,
  );
  expect(
    screen
      .getAllByRole('link')
      .slice(1)
      .map((link) => link.getAttribute('href')),
  ).toEqual([MAIL_URL, INSTAGRAM_URL, ...FOOTER_LINKS.map(({ href }) => href)]);
});

describe('푸터 메일 버튼', () => {
  afterEach(() => vi.restoreAllMocks());

  const clickMail = (isMouse: boolean) => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: isMouse } as MediaQueryList);
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<StillCtaScene layout="desktop" />);
    const mail = screen.getByRole('link', { name: /이메일/ });
    // 기본 동작이 남았는지만 기록하고 실제 이동은 막음(테스트 창이 mailto로 넘어가지 않게)
    let isDefaultKept = false;
    const record = (event: Event) => {
      isDefaultKept = !event.defaultPrevented;
      event.preventDefault();
    };
    window.addEventListener('click', record);
    fireEvent.click(mail);
    window.removeEventListener('click', record);
    return { open, isDefaultKept };
  };

  it('마우스로 보는 PC에서는 받는 사람이 채워진 Gmail 작성 화면을 새 탭으로 연다', () => {
    const { open, isDefaultKept } = clickMail(true);
    expect(isDefaultKept).toBe(false);
    expect(open).toHaveBeenCalledWith(GMAIL_COMPOSE_URL, '_blank', 'noopener,noreferrer');
  });

  it('터치 기기에서는 기기의 메일 앱으로 연다', () => {
    const { open, isDefaultKept } = clickMail(false);
    expect(isDefaultKept).toBe(true);
    expect(open).not.toHaveBeenCalled();
  });
});

it('푸터는 시안 주석대로 3차 곡선으로 나타난다', () => {
  const { container } = render(<StillCtaScene layout="desktop" />);
  const timeline = createCtaTimeline(container, 'desktop');
  const { footer } = CTA_TIME.desktop;
  const footerEl = container.querySelector('[data-cta="footer"]');

  // 3차 in-out은 4분의 1 지점에서 4 × 0.25³ = 0.0625
  timeline.time(footer[0] + footer[1] / 4);
  expect(Number(gsap.getProperty(footerEl, 'opacity'))).toBeCloseTo(0.0625, 2);
});

describe('블록 빛', () => {
  afterEach(() => vi.restoreAllMocks());

  it('처음에 마우스가 아니었어도, 나중에 마우스가 되면 빛이 나온다', () => {
    // 개발자 도구 기기 모드를 끄면 화면이 넓어진 뒤에 마우스로 돌아옴
    let isMouse = false;
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          get matches() {
            return !query.includes('reduce') && isMouse;
          },
        }) as MediaQueryList,
    );
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 1440,
      left: 0,
      top: 0,
    } as DOMRect);
    const { container } = render(<CtaScene layout="desktop" getStep={() => CTA_STEP} />);
    const [block] = BLOCKS.desktop;
    const glowOpacity = () =>
      Math.max(
        ...[...container.querySelectorAll<HTMLElement>('[data-cta="glow"]')].map((glow) =>
          Number(glow.style.opacity || 0),
        ),
      );
    const hover = () => {
      fireEvent.pointerMove(window, { clientX: block?.x, clientY: block?.y });
      gsap.ticker.tick();
      gsap.ticker.tick();
    };

    hover();
    expect(glowOpacity()).toBe(0);

    isMouse = true;
    hover();
    expect(glowOpacity()).toBeGreaterThan(0);
  });
});
