import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MEDIA_QUERY } from '@/constants/mediaQuery';
import { SITE_DESCRIPTION } from '@/constants/site';
import { SCENE_OUTLINE } from './_scenes/stage/SceneOutline';
import LandingPage from './page';

/** 동작 줄이기 설정을 흉내 내고, 설정을 바꾸는 함수를 반환 */
const mockReducedMotion = (initial: boolean, isDesktop = false) => {
  let isReduced = initial;
  const listeners = new Set<() => void>();

  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        get matches() {
          if (query === MEDIA_QUERY.desktop) return isDesktop;
          return isReduced && query.includes('prefers-reduced-motion');
        },
        media: query,
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      }) as unknown as MediaQueryList,
  );

  return (next: boolean) => {
    isReduced = next;
    listeners.forEach((listener) => listener());
  };
};

describe('랜딩 첫 화면', () => {
  afterEach(() => vi.restoreAllMocks());

  it('스크립트가 실행되기 전에도 서비스 이름과 소개가 있다', () => {
    const html = renderToString(<LandingPage />);

    expect(html).toContain('<h1');
    expect(html).toContain('함께한 순간이 모이는 곳');
    expect(html).not.toContain('data-intro="cell"');
  });

  it('스크립트가 실행되기 전 HTML에는 03~10 장면 문구를 숨긴 글로 담는다', () => {
    const html = renderToString(<LandingPage />);

    expect(html).toMatch(/<div data-outline="[^"]*" class="sr-only">/);
    expect(html).toContain('우리의 첫 번째 번치를 만들어 볼까요?');
    expect(html).toContain('함께 가고 싶은 곳은 미리 콕!');
    expect(html.indexOf('<h1')).toBeLessThan(html.indexOf('<h2'));
  });

  it('서버 HTML에 구조화 데이터를 담고, 검색 설명은 화면의 소개 문구와 같다', () => {
    const html = renderToString(<LandingPage />);
    const json = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)?.[1] ?? '';
    const graph = (JSON.parse(json) as { '@graph': { '@type': string }[] })['@graph'];

    expect(graph.map((item) => item['@type'])).toEqual([
      'Organization',
      'WebSite',
      'MobileApplication',
    ]);
    expect(SCENE_OUTLINE[0]?.body).toBe(SITE_DESCRIPTION);
  });

  it.each(['mobile', 'desktop'])(
    '숨긴 장면 문구는 %s 장면에 모두 있고, 장면이 그려지면 빠진다',
    (layout) => {
      mockReducedMotion(true, layout === 'desktop');
      const { container } = render(<LandingPage />);
      const pageText = (container.textContent ?? '').replace(/\s/g, '');
      const outlineTexts = SCENE_OUTLINE.flatMap(({ title, body, items = [] }) => [
        title,
        ...(body ? [body] : []),
        ...items.flatMap((item) => [item.title, item.body]),
      ]);

      outlineTexts.forEach((text) => expect(pageText).toContain(text.replace(/\s/g, '')));
      expect(container.querySelector('[data-outline]')).not.toBeInTheDocument();
    },
  );

  it('서비스 이름을 페이지 제목으로 보여 주고 그리드를 준비한다', () => {
    mockReducedMotion(false);
    const { container } = render(<LandingPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'bunch' })).toBeInTheDocument();
    expect(container.querySelector('[data-intro="cell"]')).toBeInTheDocument();
  });

  it('동작 줄이기에서는 스크롤로 움직이지 않는 화면을 보인다', () => {
    mockReducedMotion(true);
    const { container } = render(<LandingPage />);

    expect(screen.getByText('함께한 순간이 모이는 곳')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /번치 피드 화면/ })).toBeInTheDocument();
    expect(container.querySelector('[data-intro="cell"]')).not.toBeInTheDocument();
    expect(container.querySelector('canvas')).not.toBeInTheDocument();
  });

  it('보는 도중 동작 줄이기를 켜면 스크롤 모션이 남긴 스타일을 지운다', () => {
    const changeReducedMotion = mockReducedMotion(false);
    const { container } = render(<LandingPage />);
    const logo = container.querySelector<HTMLElement>('[data-intro="logo"]');
    expect(logo?.style.opacity).toBe('1');

    act(() => changeReducedMotion(true));

    expect(logo?.style.opacity).toBe('');
    expect(container.querySelector('[data-intro="cell"]')).not.toBeInTheDocument();
  });
});
