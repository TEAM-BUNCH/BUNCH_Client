import { Header, LineDotsLargeIcon, Skeleton } from '@app/design-system';
import { HeaderBackButton } from '@/shared/components/layout/HeaderBackButton';
import { PageShell } from '@/shared/components/layout/PageShell';
import { FEED_MESSAGES as text } from '../../constants/messages';

/** BUNCH SPOT 상세를 주소로 바로 열어 카드 데이터 없이 받는 동안(프로필 줄 → 장소 정보 → 사진 자리) */
export function BunchSpotDetailSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <PageShell
      header={
        <Header
          leading={<HeaderBackButton onClick={onBack} />}
          // 더보기는 받기 전이라 모양만(누를 수 없음)
          trailing={
            <span aria-hidden="true" className="text-icon-primary flex">
              <LineDotsLargeIcon />
            </span>
          }
        />
      }
    >
      <p role="status" className="sr-only">
        {text.spotLoading}
      </p>
      <div aria-hidden="true">
        <div className="pt-padding-p6 pb-s1 px-padding-p8 gap-s4 flex items-center">
          <Skeleton shape="round" className="size-8.5" />
          <div className="gap-s2 flex flex-col">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-4 w-28" />
          </div>
        </div>
        {/* 장소명(26)·한 줄 소개(18) → 10 → 위치(21) → 6 → 태그(22), 화면과 같은 높이 */}
        <div className="pt-padding-p8 pb-padding-p5 px-padding-p8 gap-s5 flex flex-col">
          <div className="flex flex-col">
            <Skeleton className="h-6.5 w-40" />
            <Skeleton className="h-4.5 w-28" />
          </div>
          <div className="gap-s3 flex flex-col">
            <Skeleton className="h-5.25 w-48" />
            <Skeleton className="h-5.5 w-60" />
          </div>
        </div>
        <div className="px-padding-p8">
          <Skeleton className="rounded-r10 aspect-4/5 w-full" />
        </div>
      </div>
    </PageShell>
  );
}
