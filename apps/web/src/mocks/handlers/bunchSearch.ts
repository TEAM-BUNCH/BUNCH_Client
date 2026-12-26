import { http } from 'msw';
import { toWireId } from '@/shared/api/client/ids';
import type { MockDbState } from '../db/types';
import { mockDb } from '../db';
import { fail, ok } from '../lib/envelope';
import {
  cardOf,
  followCounts,
  followOf,
  isBlockedBetween,
  pageOf,
  paged,
  viewerBunchId,
} from './follows';

// 번치 검색(기능명세서 6.4). 검색은 Swagger `GET /bunches/search`, 최근 검색·추천은 서버 PR TEAM-BUNCH/BUNCH_Server#336
// (머지 전)의 응답 모양 그대로. 팔로우 상태·최근 검색 범위는 지금 번치(마지막 사용 번치) 기준
const MAX_QUERY_LENGTH = 12;
const MAX_RECENT = 10;
const MAX_RECOMMENDATIONS = 3;
// 추천 ②의 「최근」(6.4.3 로직 3)
const RECENT_BUNDLE_DAYS = 14;

/** 서버처럼 앞뒤 공백을 빼고 NFC로 맞춘 검색어. 코드포인트 1~12자가 아니면 undefined */
const normalizedQuery = (raw: string | null) => {
  const query = (raw ?? '').trim().normalize('NFC');
  const length = Array.from(query).length;
  return length >= 1 && length <= MAX_QUERY_LENGTH ? query : undefined;
};

// 검색 순서: 같은 이름 → 검색어로 시작 → 중간에 포함(영문 대소문자 무시), 같은 단계는 팔로워 많은 순(6.4.4 로직 3)
const matchRank = (name: string, query: string) => {
  const target = name.toLowerCase();
  const term = query.toLowerCase();
  if (target === term) return 0;
  if (target.startsWith(term)) return 1;
  return target.includes(term) ? 2 : undefined;
};

/** 볼 수 있는 번치(없거나 차단 관계면 뺌) */
const visibleCard = (state: MockDbState, viewer: number | undefined, bunchId: number) =>
  isBlockedBetween(state, viewer, bunchId) ? undefined : cardOf(state, bunchId);

const introductionOf = (state: MockDbState, bunchId: number) =>
  state.bunches.find((bunch) => bunch.id === bunchId)?.introduction ?? '';

type Reason =
  | { type: 'FOLLOWED_BY_ONE'; message: string; bunchName: string }
  | { type: 'FOLLOWED_BY_MANY'; message: string; count: number }
  | { type: 'MEMBER_IN'; message: string; nickname: string }
  | { type: 'RECENT_BUNDLE'; message: string };

/**
 * 추천 후보와 이유(6.4.3 로직 2·3). 공개 번들이 있는 공개 번치 중 아직 팔로우하지 않았고 지금 번치·차단·삭제가 아닌 번치
 * ① 팔로우한 번치가 팔로우하는 번치(많은 순), 지금 번치 멤버가 속한 번치 → ② 최근 14일 안에 공개 번들을 올린 번치
 * 실제 서버의 ②는 무작위지만 가짜 서버는 화면 확인을 위해 최근 발행 순으로 고정
 */
const recommendationsOf = (state: MockDbState, viewer: number | undefined) => {
  const hasPublicBundle = (bunchId: number) =>
    state.bundles.some(
      (bundle) =>
        bundle.bunchId === bunchId &&
        bundle.status === 'PUBLISHED' &&
        bundle.visibility === 'PUBLIC',
    );
  const candidates = state.bunches.filter(
    (bunch) =>
      !bunch.isPrivate &&
      bunch.id !== viewer &&
      !followOf(state, viewer, bunch.id) &&
      !isBlockedBetween(state, viewer, bunch.id) &&
      hasPublicBundle(bunch.id),
  );
  const myFollowings = state.follows
    .filter((follow) => follow.followerBunchId === viewer && follow.status === 'FOLLOWING')
    .map((follow) => follow.targetBunchId);
  const viewerMembers = state.memberships
    .filter((membership) => membership.bunchId === viewer)
    .map((membership) => membership.memberId);

  const reasonOf = (bunchId: number): { rank: number; order: number; reason: Reason } => {
    const followers = state.follows.filter(
      (follow) =>
        follow.targetBunchId === bunchId &&
        follow.status === 'FOLLOWING' &&
        myFollowings.includes(follow.followerBunchId),
    );
    if (followers.length > 1) {
      const count = followers.length;
      return {
        rank: 0,
        order: -count,
        reason: {
          type: 'FOLLOWED_BY_MANY',
          message: `팔로우한 번치 ${count}곳이 팔로우해요`,
          count,
        },
      };
    }
    const [one] = followers;
    const oneName = one && state.bunches.find((bunch) => bunch.id === one.followerBunchId)?.name;
    if (oneName) {
      return {
        rank: 0,
        order: -1,
        reason: {
          type: 'FOLLOWED_BY_ONE',
          message: `${oneName} 번치가 팔로우해요`,
          bunchName: oneName,
        },
      };
    }
    const memberId = state.memberships.find(
      (membership) => membership.bunchId === bunchId && viewerMembers.includes(membership.memberId),
    )?.memberId;
    const nickname = state.members.find((member) => member.memberId === memberId)?.nickname;
    if (nickname) {
      return {
        rank: 0,
        order: 0,
        reason: { type: 'MEMBER_IN', message: `${nickname}님이 속한 번치예요`, nickname },
      };
    }
    return {
      rank: 1,
      order: 0,
      reason: { type: 'RECENT_BUNDLE', message: '최근에 새 번들을 올렸어요' },
    };
  };

  const since = Date.now() - RECENT_BUNDLE_DAYS * 24 * 60 * 60 * 1000;
  const latestPublished = (bunchId: number) =>
    Math.max(
      0,
      ...state.bundles
        .filter((bundle) => bundle.bunchId === bunchId && bundle.visibility === 'PUBLIC')
        .map((bundle) => Date.parse(bundle.publishedAt ?? '') || 0),
    );

  return candidates
    .map((bunch) => ({ bunch, ...reasonOf(bunch.id) }))
    .filter(({ rank, bunch }) => rank === 0 || latestPublished(bunch.id) >= since)
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.order - b.order ||
        latestPublished(b.bunch.id) - latestPublished(a.bunch.id),
    )
    .slice(0, MAX_RECOMMENDATIONS);
};

export const bunchSearchHandlers = [
  // `/bunches/:id/...`보다 먼저 맞도록 handler 목록에서 번치 handler 앞에 둠(경로 모양이 달라 겹치지 않지만 순서로도 막음)
  http.get('/api/bunches/search', ({ request }) => {
    const query = normalizedQuery(new URL(request.url).searchParams.get('query'));
    const page = pageOf(request);
    // 검색어 오류는 INVALID_INPUT(COMMON_001)
    if (!query || !page) return fail(400, 'COMMON_001');
    const state = mockDb.get();
    const viewer = viewerBunchId(state);
    const items = state.bunches
      .flatMap((bunch) => {
        const rank = matchRank(bunch.name, query);
        const card = visibleCard(state, viewer, bunch.id);
        if (rank === undefined || !card) return [];
        const follow = followOf(state, viewer, bunch.id);
        return [
          {
            rank,
            followers: followCounts(state, bunch.id).followerCount,
            item: {
              bunch: card,
              introduction: bunch.introduction,
              followState: follow?.status ?? 'NONE',
              followId: follow?.id ?? null,
              current: bunch.id === viewer,
            },
          },
        ];
      })
      .sort((a, b) => a.rank - b.rank || b.followers - a.followers)
      .map(({ item }) => item);
    return ok(paged(items, page));
  }),

  // 최근 검색(사용자 + 지금 번치, 최근에 누른 순, 삭제·차단된 번치는 빼고 이름·이미지·소개는 지금 값)
  // 가려진 번치도 10개 칸을 차지하고 원인이 사라지면 원래 순서로 다시 보임. 소속 번치가 없으면 빈 목록
  http.get('/api/bunches/recent-searches', () => {
    const state = mockDb.get();
    const viewer = viewerBunchId(state);
    if (viewer === undefined) return ok({ items: [] });
    const items = state.recentSearches
      .filter((recent) => recent.viewerBunchId === viewer)
      .sort((a, b) => b.usedAt.localeCompare(a.usedAt))
      .flatMap((recent) => {
        const bunch = visibleCard(state, viewer, recent.bunchId);
        return bunch ? [{ bunch, introduction: introductionOf(state, recent.bunchId) }] : [];
      })
      .slice(0, MAX_RECENT);
    return ok({ items });
  }),

  // 모두 지우기. 쓰기는 지금 번치 명의라 소속 번치가 없으면 CURRENT_BUNCH_REQUIRED
  http.delete('/api/bunches/recent-searches', () => {
    const viewer = viewerBunchId(mockDb.get());
    if (viewer === undefined) return fail(409, 'BUNCH_010');
    mockDb.update((state) => ({
      ...state,
      recentSearches: state.recentSearches.filter((recent) => recent.viewerBunchId !== viewer),
    }));
    return ok(null);
  }),

  // 결과에서 번치를 눌러 프로필로 갈 때 저장(다시 누르면 맨 위로, 최대 10개)
  // 지금 번치 자신은 저장하지 않고 성공, 볼 수 없는(없거나 차단) 번치는 BUNCH_PROFILE_UNAVAILABLE
  http.put('/api/bunches/recent-searches/:bunchId', ({ params }) => {
    const bunchId = toWireId(params.bunchId);
    if (bunchId === undefined) return fail(400, 'COMMON_001');
    const current = mockDb.get();
    const viewer = viewerBunchId(current);
    if (viewer === undefined) return fail(409, 'BUNCH_010');
    if (!visibleCard(current, viewer, bunchId)) return fail(404, 'BUNCH_009');
    if (bunchId === viewer) return ok(null);
    mockDb.update((state) => {
      const others = state.recentSearches.filter((recent) => recent.viewerBunchId !== viewer);
      const mine = state.recentSearches
        .filter((recent) => recent.viewerBunchId === viewer && recent.bunchId !== bunchId)
        .sort((a, b) => b.usedAt.localeCompare(a.usedAt))
        .slice(0, MAX_RECENT - 1);
      return {
        ...state,
        recentSearches: [
          ...others,
          { viewerBunchId: viewer, bunchId, usedAt: new Date().toISOString() },
          ...mine,
        ],
      };
    });
    return ok(null);
  }),

  // 한 줄 삭제(없으면 그대로 성공)
  http.delete('/api/bunches/recent-searches/:bunchId', ({ params }) => {
    const bunchId = toWireId(params.bunchId);
    if (bunchId === undefined) return fail(400, 'COMMON_001');
    const viewer = viewerBunchId(mockDb.get());
    if (viewer === undefined) return fail(409, 'BUNCH_010');
    mockDb.update((state) => ({
      ...state,
      recentSearches: state.recentSearches.filter(
        (recent) => !(recent.viewerBunchId === viewer && recent.bunchId === bunchId),
      ),
    }));
    return ok(null);
  }),

  // 추천 번치(최대 3개, 서버가 정한 순서)
  http.get('/api/bunches/recommendations', () => {
    const state = mockDb.get();
    const viewer = viewerBunchId(state);
    const items = recommendationsOf(state, viewer).flatMap(({ bunch, reason }) => {
      const card = cardOf(state, bunch.id);
      return card
        ? [
            {
              bunch: card,
              introduction: bunch.introduction,
              followState: 'NONE',
              followId: null,
              reason,
            },
          ]
        : [];
    });
    return ok({ items });
  }),
];
