import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhotoSlide } from './PhotoSlide';

describe('PhotoSlide', () => {
  it('사진을 4:5 칸에 그리고 받기 전에는 회색 칸 바탕을 깐다', () => {
    render(<PhotoSlide photo={{ src: 'a.jpg', alt: '장소 사진' }} first />);

    const img = screen.getByRole('img', { name: '장소 사진' });
    expect(img.getAttribute('src')).toBe('a.jpg');
    expect(img.parentElement?.className).toContain('aspect-4/5');
    expect(img.parentElement?.className).toContain('bg-surface-secondary');
  });

  it('대체 이미지가 있으면 사진을 받는 동안 칸 배경으로 보이고 화면 전환에 알린다', () => {
    render(<PhotoSlide photo={{ src: 'new.jpg', placeholderSrc: 'card.jpg' }} first />);

    const slide = document.querySelector<HTMLElement>('[data-hero-placeholder]')!;
    expect(slide.dataset.heroPlaceholder).toBe('card.jpg');
    expect(slide.style.backgroundImage).toContain('card.jpg');
  });

  it('불러오지 못한 사진은 숨겨 칸 바탕을 보이고, 이름은 남기며, 새 주소를 받으면 다시 보인다', () => {
    const { rerender } = render(
      <PhotoSlide photo={{ src: 'expired.jpg', alt: '장소 사진' }} first />,
    );
    const img = screen.getByRole('img', { name: '장소 사진' });
    fireEvent.error(img);
    expect(img.hasAttribute('data-failed')).toBe(true);
    expect(img.className).toContain('data-failed:opacity-0');

    rerender(<PhotoSlide photo={{ src: 'renewed.jpg', alt: '장소 사진' }} first />);
    expect(img.hasAttribute('data-failed')).toBe(false);
  });

  it('한 번 실패한 주소는 다른 주소를 거쳐 다시 와도 숨긴 채 둔다', () => {
    const { rerender } = render(<PhotoSlide photo={{ src: 'a.jpg' }} first />);
    const img = document.querySelector('img')!;
    fireEvent.error(img);
    rerender(<PhotoSlide photo={{ src: 'b.jpg' }} first />);
    rerender(<PhotoSlide photo={{ src: 'a.jpg' }} first />);

    expect(img.hasAttribute('data-failed')).toBe(true);
  });

  it.each([
    [true, undefined, null, null],
    [true, true, null, 'high'],
    [true, false, 'lazy', null],
    [false, true, 'lazy', null],
  ])(
    'first=%s, priority=%s이면 loading=%s, fetchpriority=%s',
    (first, priority, loading, fetchPriority) => {
      render(<PhotoSlide photo={{ src: 'a.jpg' }} first={first} priority={priority} />);
      const img = document.querySelector('img')!;
      expect(img.getAttribute('loading')).toBe(loading);
      expect(img.getAttribute('fetchpriority')).toBe(fetchPriority);
    },
  );

  it('공유 요소 키가 있는 첫 사진만 동기 decode하고, lazy였으면 받은 뒤 lazy를 뗀다', () => {
    render(<PhotoSlide photo={{ src: 'a.jpg' }} first priority={false} heroKey="spot-1" />);
    const img = document.querySelector('img')!;
    expect(img.getAttribute('decoding')).toBeNull();
    expect(img.getAttribute('loading')).toBe('lazy');
    fireEvent.load(img);
    expect(img.getAttribute('loading')).toBeNull();
  });

  it('공유 요소 키가 없거나 첫 사진이 아니면 async decode다', () => {
    const { rerender } = render(<PhotoSlide photo={{ src: 'a.jpg' }} first />);
    expect(document.querySelector('img')!.getAttribute('decoding')).toBe('async');
    rerender(<PhotoSlide photo={{ src: 'a.jpg' }} first={false} heroKey="spot-1" />);
    expect(document.querySelector('img')!.getAttribute('decoding')).toBe('async');
  });

  it('얹을 내용을 칸 안에 그리고 호출자 className과 data 속성을 칸에 붙인다', () => {
    render(
      <PhotoSlide photo={{ src: 'a.jpg' }} first className="rounded-r10" data-hero-exit-key="k">
        <span>순번</span>
      </PhotoSlide>,
    );
    const slide = screen.getByText('순번').parentElement!;
    expect(slide.className).toContain('rounded-r10');
    expect(slide.dataset.heroExitKey).toBe('k');
  });
});
