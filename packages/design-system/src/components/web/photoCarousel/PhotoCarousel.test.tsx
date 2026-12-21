import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhotoCarousel } from './PhotoCarousel';

const photos = [
  { src: 'a.jpg', alt: '장소 사진 1' },
  { src: 'b.jpg', alt: '장소 사진 2' },
];

describe('PhotoCarousel', () => {
  it('사진 묶음이 이름과 초점을 가져 키보드·스크린 리더로 넘길 수 있다', () => {
    render(<PhotoCarousel photos={photos} label="장소 사진" />);

    const group = screen.getByRole('group', { name: '장소 사진' });
    expect(group.tabIndex).toBe(0);
    expect(screen.getByRole('img', { name: '장소 사진 1' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '장소 사진 2' })).toBeTruthy();
  });

  it('호출자가 aria-label을 넘겨도 묶음 이름은 label이다', () => {
    render(<PhotoCarousel photos={photos} label="장소 사진" aria-label="다른 이름" />);

    expect(screen.getByRole('group', { name: '장소 사진' })).toBeTruthy();
  });

  it('사진마다 오른쪽 아래에 현재/전체 순번이 있다', () => {
    render(<PhotoCarousel photos={photos} label="장소 사진" />);

    expect(screen.getByRole('img', { name: '1 / 2' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '2 / 2' })).toBeTruthy();
  });

  it('사진이 1장이면 순번을 숨긴다', () => {
    render(<PhotoCarousel photos={photos.slice(0, 1)} label="장소 사진" />);

    expect(screen.queryByRole('img', { name: /\d+ \/ \d+/ })).toBeNull();
  });

  it('불러오지 못한 사진만 숨겨 회색 칸 바탕을 보이고, 새 주소를 받으면 다시 보인다', () => {
    const { container, rerender } = render(
      <PhotoCarousel
        photos={[{ src: 'expired.jpg', alt: '만료 사진' }, { src: 'b.jpg' }]}
        label="장소 사진"
      />,
    );
    const [first, second] = container.querySelectorAll('img');
    fireEvent.error(first!);
    expect(first!.hasAttribute('data-failed')).toBe(true);
    expect(first!.parentElement?.className).toContain('bg-surface-secondary');
    expect(second!.hasAttribute('data-failed')).toBe(false);
    // 투명하게만 해서 사진 이름은 스크린 리더에 남음
    expect(screen.getByRole('img', { name: '만료 사진' })).toBe(first);

    rerender(
      <PhotoCarousel photos={[{ src: 'renewed.jpg' }, { src: 'b.jpg' }]} label="장소 사진" />,
    );
    expect(container.querySelector('img')!.hasAttribute('data-failed')).toBe(false);
  });

  it('사진마다 얹을 내용을 그 사진 칸 안에 그린다', () => {
    render(
      <PhotoCarousel
        photos={photos}
        label="장소 사진"
        renderOverlay={(photo, index) => <span>{`${photo.src}-${index}`}</span>}
      />,
    );

    const [first, second] = screen.getAllByRole('img', { name: /^장소 사진 \d$/ });
    expect(first?.parentElement?.contains(screen.getByText('a.jpg-0'))).toBe(true);
    expect(second?.parentElement?.contains(screen.getByText('b.jpg-1'))).toBe(true);
  });

  it('공유 요소 키는 첫 사진 칸에만 붙고 그 사진만 동기 decode한다', () => {
    const { container } = render(
      <PhotoCarousel photos={photos} label="장소 사진" heroKey="spot-1" />,
    );
    const keyed = container.querySelectorAll('[data-hero-exit-key="spot-1"]');
    expect(keyed).toHaveLength(1);
    const [first, second] = container.querySelectorAll('img');
    expect(keyed[0]?.contains(first!)).toBe(true);
    expect(first?.getAttribute('decoding')).toBeNull();
    expect(second?.getAttribute('decoding')).toBe('async');
  });

  it.each([
    [undefined, null, null],
    [true, null, 'high'],
    [false, 'lazy', null],
  ])(
    'priority=%s이면 첫 사진 loading=%s, fetchpriority=%s이고 나머지 사진은 늘 lazy',
    (priority, loading, fetchPriority) => {
      const { container } = render(
        <PhotoCarousel photos={photos} label="장소 사진" priority={priority} />,
      );
      const [first, ...others] = container.querySelectorAll('img');
      expect(first?.getAttribute('loading')).toBe(loading);
      expect(first?.getAttribute('fetchpriority')).toBe(fetchPriority);
      for (const img of others) expect(img.getAttribute('loading')).toBe('lazy');
    },
  );

  it('공유 요소 키가 있는 lazy 첫 사진은 받은 뒤 lazy를 떼고, 키가 없으면 그대로 둔다', () => {
    const keyed = render(
      <PhotoCarousel photos={photos} label="장소 사진" priority={false} heroKey="spot-1" />,
    ).container.querySelector('img')!;
    fireEvent.load(keyed);
    expect(keyed.getAttribute('loading')).toBeNull();

    const plain = render(
      <PhotoCarousel photos={photos} label="번들 사진" priority={false} />,
    ).container.querySelector('img')!;
    fireEvent.load(plain);
    expect(plain.getAttribute('loading')).toBe('lazy');
  });
});
