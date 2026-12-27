import type { Metadata } from 'next';
import { BUNCH_SEARCH_PATHS } from '@/features/bunch-search/constants/paths';
import { BunchSearchRoute } from './BunchSearchRoute';

// 로그인한 지금 번치 명의로만 보이는 화면이라 검색에서 제외
export const metadata: Metadata = { title: '번치 검색', robots: { index: false } };

export default async function BunchSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  // 같은 이름이 여럿이면 첫 값, 길이·공백은 화면이 서버 규칙(12자)대로 맞춤
  const initialQuery = (Array.isArray(q) ? q[0] : q) ?? '';
  return (
    <div
      data-ssgoi-transition={BUNCH_SEARCH_PATHS.home}
      className="bg-surface-primary flex h-full min-h-0 flex-1 flex-col"
    >
      <BunchSearchRoute initialQuery={initialQuery} />
    </div>
  );
}
