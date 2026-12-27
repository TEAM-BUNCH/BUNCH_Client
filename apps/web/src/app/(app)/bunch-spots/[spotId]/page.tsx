import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BunchSpotDetail } from '@/features/feed/components';
import { FEED_PATHS } from '@/features/feed/constants/paths';
import { BUNCH_SPOT_DETAIL_ENABLED, BUNCH_SPOT_LIKE_ENABLED } from '@/features/feed/constants/spot';
import { isWireId } from '@/shared/api/client/ids';

// 지금 번치 명의(콕 여부)로 보는 화면이라 검색에서 제외(번들 상세와 같음)
export const metadata: Metadata = { title: 'BUNCH SPOT', robots: { index: false } };

// 처음 방문할 때 한 번 그려 두는 정적 화면: 피드에서 미리 받아 두고 누르자마자 열림(번들 상세와 같은 이유, #532)
export function generateStaticParams() {
  return [];
}

export default async function BunchSpotPage({ params }: { params: Promise<{ spotId: string }> }) {
  const { spotId } = await params;
  // 서버 ID 형식이 아닌 주소는 그리지 않음(아무 경로나 정적 캐시에 쌓이지 않게)
  // 상세를 꺼 둔 동안은 주소로 들어와도 없는 페이지(#896)
  if (!BUNCH_SPOT_DETAIL_ENABLED || !isWireId(spotId)) notFound();
  return (
    // 피드 카드 → 상세는 번들 상세와 같은 hero(AppTransitions)
    <div
      data-ssgoi-transition={FEED_PATHS.transitionIds.spot}
      className="bg-surface-primary flex h-full min-h-0 flex-1 flex-col"
    >
      <BunchSpotDetail adId={spotId} likeEnabled={BUNCH_SPOT_LIKE_ENABLED} />
    </div>
  );
}
