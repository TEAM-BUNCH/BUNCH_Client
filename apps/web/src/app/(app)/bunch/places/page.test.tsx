import { describe, expect, it } from 'vitest';
import BunchPlacesPage, { metadata } from './page';

describe('/bunch/places page', () => {
  it('전환 경계(data-ssgoi-transition)를 콕한 장소 경로로 지정한다', () => {
    expect(BunchPlacesPage().props).toMatchObject({ 'data-ssgoi-transition': '/bunch/places' });
  });

  it('목록이 화면 아래 끝까지 이어지게 아래 Safe Area 칸을 없앤다(알림 목록과 같게)', () => {
    expect(BunchPlacesPage().props).toMatchObject({ 'data-bottom-bleed': 'settled' });
  });

  it('검색에서 제외한다', () => {
    expect(metadata.robots).toEqual({ index: false });
  });
});
