import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdPhotoCard } from './AdPhotoCard';

const base = {
  title: '플로디스튜디오',
  imageSrc: 'ad.jpg',
  tagline: '여기서 뭉쳐봐요!',
  description: '도자기 원데이 클래스',
  location: '서울숲역 도보 7분',
  tags: ['최대 4인', '예약 가능'],
};

describe('AdPhotoCard', () => {
  it('배지·홍보 문구·장소 정보와 태그를 보여 주고, 콕하기·더보기를 각각 알린다', async () => {
    const onPick = vi.fn();
    const onMore = vi.fn();
    render(<AdPhotoCard {...base} picked={false} onPick={onPick} onMore={onMore} />);
    const card = screen.getByRole('article', { name: '광고 플로디스튜디오' });

    expect(within(card).getByText('BUNCH SPOT')).toBeTruthy();
    expect(within(card).getByRole('heading', { name: '플로디스튜디오' })).toBeTruthy();
    expect(within(card).getByText('위치', { exact: false })).toBeTruthy();
    expect(
      within(card)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['최대 4인', '예약 가능']);

    const pick = within(card).getByRole('button', { name: '콕하기' });
    expect(document.getElementById(pick.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      '플로디스튜디오',
    );
    await userEvent.click(pick);
    await userEvent.click(within(card).getByRole('button', { name: '플로디스튜디오 광고 더보기' }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onMore).toHaveBeenCalledTimes(1);
  });

  it('open을 주면 카드 전체가 그 이름의 버튼이고 누르면 알린다, 없으면 버튼은 콕하기·더보기뿐이다', async () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <AdPhotoCard
        {...base}
        picked={false}
        onPick={vi.fn()}
        onMore={vi.fn()}
        open={{ label: '플로디스튜디오 자세히 보기', onClick }}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: '플로디스튜디오 자세히 보기' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('link')).toBeNull();

    rerender(<AdPhotoCard {...base} picked={false} onPick={vi.fn()} onMore={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('heroKey를 주면 카드에 hero 표식을 달고 사진을 decoding 없이, 받은 뒤 lazy를 뗀다', () => {
    const { container } = render(
      <AdPhotoCard {...base} picked={false} onPick={vi.fn()} onMore={vi.fn()} heroKey="spot-71" />,
    );
    const card = screen.getByRole('article');
    expect(card.getAttribute('data-hero-enter-key')).toBe('spot-71');
    // 바로 아래 자식이 img면 SSGOI hero가 사진만 날려 글자·딤이 사라짐(카드 전체를 잇게 한 겹 감쌈)
    expect([...card.children].some((child) => child.tagName === 'IMG')).toBe(false);
    const img = container.querySelector('img');
    expect(img?.hasAttribute('decoding')).toBe(false);
    expect(img?.getAttribute('loading')).toBe('lazy');
    fireEvent.load(img as HTMLImageElement);
    expect(img?.hasAttribute('loading')).toBe(false);
  });

  it('담긴 장소는 「콕 했어요」', () => {
    render(<AdPhotoCard {...base} picked onPick={() => {}} onMore={() => {}} />);

    expect(screen.getByRole('button', { name: '콕 했어요' })).toBeTruthy();
  });

  it('사진이 없으면 사진 없이 글자만 그린다(어드민 등록 미리보기의 빈 카드)', () => {
    const { imageSrc: _, ...withoutImage } = base;
    const { container } = render(
      <AdPhotoCard {...withoutImage} picked={false} onPick={() => {}} onMore={() => {}} />,
    );

    expect(container.querySelector('img[src]:not([src=""])')).toBeNull();
    expect(screen.getByRole('heading', { name: '플로디스튜디오' })).toBeTruthy();
  });

  it('숨김으로 바뀌면 같은 알림 영역에 안내를 채우고, 사진·버튼은 없으며 초점을 받을 수 있다', () => {
    const { rerender } = render(
      <AdPhotoCard {...base} picked={false} onPick={() => {}} onMore={() => {}} />,
    );
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');

    rerender(<AdPhotoCard state="hidden" title="플로디스튜디오" />);
    const card = screen.getByRole('article', { name: '광고 플로디스튜디오' });

    expect(screen.getByRole('status')).toBe(status);
    expect(card.tabIndex).toBe(-1);

    expect(within(card).getByRole('status').textContent).toBe('장소를 숨김 처리 했어요');
    expect(within(card).queryByRole('button')).toBeNull();
    expect(within(card).queryByRole('img')).toBeNull();
  });
});
