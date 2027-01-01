import { http } from 'msw';
import { toWireId } from '@/shared/api/client/ids';
import type { MockBundle, MockDbState } from '../db/types';
import { mockDb } from '../db';
import { MOCK_MY_MEMBER_ID } from '../db/seed';
import { fail, ok } from '../lib/envelope';
import { commentCountOf } from './comments';
import { isBlockedBetween, viewerBunchId } from './follows';
import { likeOf } from './likes';

/** 가짜 DB 장소에는 행 ID가 없어 번들 ID와 순서로 만든 장소 ID(피드·상세·콕 응답이 함께 씀) */
export const mockLocationId = (bundleId: number, index: number) => bundleId * 10 + index + 1;

// 팔로잉·공개 피드(명세 025). 구간·광고 규칙은 명세, 응답 모양은 Swagger `FeedResponse`
const DEFAULT_SIZE = 20;
const MAX_SIZE = 50;
const FOLLOWING_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
const JUST_UPLOADED_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
// 누적 번들 4개마다 광고(방금 올린 번들도 1개로 셈)
const AD_EVERY = 4;

// ponytail: 광고 내용은 고정 목록(서버 관리라 바꾸는 화면 없음), 콕·숨김만 가짜 DB에 둠
export const MOCK_ADS = [
  {
    id: 71,
    name: '플로디스튜디오',
    introduction: '도자기 원데이 클래스',
    locationGuide: '서울숲역 도보 7분',
    photoUrl: '/mock/photos/AD1.webp',
    // BUNCH SPOT 상세(6.1.8)의 사진 목록(1~4, 첫 장이 카드 대표)·소개글. 서버는 광고 단건 조회에만 줌
    photoUrls: ['/mock/photos/AD1.webp', '/mock/photos/S1.webp', '/mock/photos/P1.webp'],
    description:
      '성수동 골목의 작은 도자기 공방이에요.\n친구들과 함께 컵이나 접시를 빚고, 3주 뒤 구워진 작품을 받아 가요.',
    tags: ['최대 4인', '1인 5~6만원', '예약 가능', '프라이빗 클래스'],
    externalLink: 'https://map.kakao.com/?q=%EC%84%9C%EC%9A%B8%EC%88%B2%EC%97%AD',
    place: {
      provider: 'kakao',
      externalId: 'ad-71',
      name: '플로디스튜디오',
      address: '서울 성동구 성수동1가',
    },
  },
];

/** 같은 장소(제공자·외부 ID)를 지금 번치가 콕했는지(다른 번들·광고에서 콕한 것도 같은 장소) */
export const kokOf = (
  state: MockDbState,
  bunchId: number,
  place: { provider: string; externalId: string },
) =>
  state.koks.find(
    (kok) =>
      kok.bunchId === bunchId &&
      kok.provider === place.provider &&
      kok.externalId === place.externalId,
  );

/** 광고 좋아요 수(누른 번치 수, 모든 번치가 같은 수)와 지금 번치의 좋아요 여부(6.1.5 로직 6) */
export const adLikeOf = (state: MockDbState, viewer: number | undefined, adId: number) => {
  const likes = state.adLikes.filter((like) => like.advertisementId === adId);
  return {
    likeCount: likes.length,
    likedByCurrentBunch: viewer !== undefined && likes.some((like) => like.bunchId === viewer),
  };
};

/** 광고 응답(콕 여부는 지금 번치가 같은 장소를 콕했는지, 번들에서 콕한 것도) */
export const adResponse = (state: MockDbState, ad: (typeof MOCK_ADS)[number]) => {
  const viewer = viewerBunchId(state);
  const kok = viewer === undefined ? undefined : kokOf(state, viewer, ad.place);
  return {
    ...ad,
    pinned: kok !== undefined,
    pinId: kok?.id ?? null,
    canPin: viewer !== undefined,
    ...adLikeOf(state, viewer, ad.id),
  };
};

/** `lead`는 첫 쪽 맨 앞에 준 방금 올린 번들 수(다음 쪽도 광고 자리를 이어서 셈) */
type Cursor = { anchor: string; offset: number; lead: number; context: string };

const encodeCursor = (cursor: Cursor) => btoa(JSON.stringify(cursor));
const decodeCursor = (value: string): Cursor | undefined => {
  try {
    const parsed: unknown = JSON.parse(atob(value));
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'anchor' in parsed &&
      'offset' in parsed &&
      'lead' in parsed &&
      'context' in parsed &&
      typeof parsed.anchor === 'string' &&
      typeof parsed.offset === 'number' &&
      Number.isSafeInteger(parsed.offset) &&
      parsed.offset >= 0 &&
      typeof parsed.lead === 'number' &&
      Number.isSafeInteger(parsed.lead) &&
      parsed.lead >= 0 &&
      typeof parsed.context === 'string'
    ) {
      const { anchor, offset, lead, context } = parsed;
      return { anchor, offset, lead, context };
    }
  } catch {
    // 해석할 수 없는 커서
  }
  return undefined;
};

/** 커서를 받은 뒤 지금 번치·승인 팔로우가 바뀌었는지 가리는 값(바뀌면 FEED_001). 다른 소속 번치는 피드 구성과 무관해 넣지 않음 */
const contextOf = (state: MockDbState, viewer: number | undefined) => {
  const follows = state.follows
    .filter((follow) => follow.followerBunchId === viewer && follow.status === 'FOLLOWING')
    .map((follow) => follow.targetBunchId)
    .sort((a, b) => a - b);
  return `${viewer ?? '-'}|${follows.join(',')}`;
};

const newestFirst = (a: MockBundle, b: MockBundle) =>
  (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || b.id - a.id;

/** 기준 시각의 피드 번들 전체(팔로잉 구간 → 공개 구간) */
const feedBundles = (state: MockDbState, viewer: number | undefined, anchor: string) => {
  const anchorMs = Date.parse(anchor);
  const followed = new Set(
    state.follows
      .filter((follow) => follow.followerBunchId === viewer && follow.status === 'FOLLOWING')
      .map((follow) => follow.targetBunchId),
  );
  const visible = state.bundles.filter(
    (bundle) =>
      bundle.status === 'PUBLISHED' &&
      bundle.visibility === 'PUBLIC' &&
      bundle.publishedAt !== null &&
      Date.parse(bundle.publishedAt) <= anchorMs &&
      !isBlockedBetween(state, viewer, bundle.bunchId),
  );
  const following = visible
    .filter(
      (bundle) =>
        followed.has(bundle.bunchId) &&
        Date.parse(bundle.publishedAt ?? '') >= anchorMs - FOLLOWING_WINDOW_MS,
    )
    .sort(newestFirst);
  const followingIds = new Set(following.map((bundle) => bundle.id));
  const isPublicBunch = (bunchId: number) =>
    state.bunches.some((bunch) => bunch.id === bunchId && !bunch.isPrivate);
  const publicBundles = visible
    .filter(
      (bundle) =>
        // 현재 번치가 올린 번들만 뺌. 내가 속한 다른 번치의 번들은 보임(기능명세 6.1.1 로직 6, 2026-11-21 변경)
        !followingIds.has(bundle.id) && bundle.bunchId !== viewer && isPublicBunch(bundle.bunchId),
    )
    .sort(newestFirst);
  return [
    ...following.map((bundle) => ({ segment: 'FOLLOWING' as const, bundle })),
    ...publicBundles.map((bundle) => ({ segment: 'PUBLIC' as const, bundle })),
  ];
};

/** 아직 보지 않은 우리 번치의 공개 번들(발행 7일 안, 최신순). 첫 쪽에 한 번만 보임 */
const justUploadedBundles = (state: MockDbState, viewer: number | undefined, anchor: string) =>
  state.bundles
    .filter(
      (bundle) =>
        bundle.bunchId === viewer &&
        bundle.status === 'PUBLISHED' &&
        bundle.visibility === 'PUBLIC' &&
        bundle.publishedAt !== null &&
        Date.parse(bundle.publishedAt) >= Date.parse(anchor) - JUST_UPLOADED_WINDOW_MS &&
        !state.seenJustUploadedIds.includes(bundle.id),
    )
    .sort(newestFirst);

const cardOf = (state: MockDbState, bundle: MockBundle) => {
  const bunch = state.bunches.find((item) => item.id === bundle.bunchId);
  return {
    id: bundle.id,
    bunch: {
      id: bundle.bunchId,
      name: bunch?.name ?? '',
      imageUrl: bunch?.imageUrl ?? null,
      characterType: bunch?.characterType ?? 'TYPE_1',
      visibility: bunch?.isPrivate ? 'PRIVATE' : 'PUBLIC',
    },
    publishedAt: bundle.publishedAt,
    title: bundle.title,
    date: bundle.date,
    coverImageUrl: bundle.photos[0]?.imageUrl ?? null,
    photos: bundle.photos.map(({ id, imageUrl, position }) => ({ id, imageUrl, position })),
    locations: bundle.locations.map((location, index) => ({
      id: mockLocationId(bundle.id, index),
      provider: location.provider,
      externalId: location.externalId,
      name: location.name,
      address: location.address || null,
      position: index,
    })),
    participants: bundle.participants.map(({ memberId, joinedAt }) => {
      const member = state.members.find((item) => item.memberId === memberId);
      return {
        memberId: member ? memberId : null,
        joinedAt,
        nickname: member?.nickname ?? '작성자',
        imageUrl: member?.imageUrl ?? null,
        profileAvailable: member !== undefined,
        role: null,
        creator: false,
      };
    }),
    ...likeOf(state, viewerBunchId(state), bundle.id),
    commentCount: commentCountOf(state, viewerBunchId(state), bundle.id),
  };
};

/** 지금 회원·소속으로 프로필을 보일 수 있는 멤버(없으면 「작성자」, 명세 084) */
const profileOf = (state: MockDbState, bunchId: number, memberId: number) => {
  const member = state.members.find((item) => item.memberId === memberId);
  const active = state.memberships.some(
    (item) => item.bunchId === bunchId && item.memberId === memberId,
  );
  return member && active
    ? { nickname: member.nickname, imageUrl: member.imageUrl, profileAvailable: true }
    : { nickname: '작성자', imageUrl: null, profileAvailable: false };
};

/** 발행 번들 상세(명세 084, Swagger `BunchPublicBundleDetail`). 볼 수 없으면 오류 응답 */
const publicDetailOf = (state: MockDbState, bunchId: number, bundleId: number) => {
  const bunch = state.bunches.find((item) => item.id === bunchId);
  if (!bunch) return fail(404, 'BUNCH_014');
  const bundle = state.bundles.find((item) => item.id === bundleId);
  const viewer = viewerBunchId(state);
  // 없는·초안·경로가 다른 발행본은 없음. 멤버 공개(PRIVATE)는 지금 번치의 번들일 때만(서버 FeedAccessRepository와 같음)
  if (
    !bundle ||
    bundle.bunchId !== bunchId ||
    bundle.status !== 'PUBLISHED' ||
    (bundle.visibility !== 'PUBLIC' && viewer !== bunchId)
  ) {
    return fail(404, 'RESOURCE_001');
  }
  // 권한·접근은 지금 번치 명의로 판단(다른 소속 번치의 역할은 보지 않음)
  const mine =
    viewer === bunchId
      ? state.memberships.find(
          (item) => item.bunchId === bunchId && item.memberId === MOCK_MY_MEMBER_ID,
        )
      : undefined;
  const approved = state.follows.some(
    (follow) =>
      follow.followerBunchId === viewer &&
      follow.targetBunchId === bunchId &&
      follow.status === 'FOLLOWING',
  );
  // 비공개 번치의 공개 번들은 승인된 팔로워 번치만
  if (isBlockedBetween(state, viewer, bunchId) || (bunch.isPrivate && !mine && !approved)) {
    return fail(403, 'AUTH_002');
  }
  const owner = mine?.role === 'OWNER';
  const locations = cardOf(state, bundle).locations;
  return ok({
    id: bundle.id,
    bunchId,
    title: bundle.title,
    coverImageUrl: bundle.photos[0]?.imageUrl ?? null,
    date: bundle.date,
    // 명세: 옛 단일 장소 필드라 null, 장소는 locations
    location: null,
    publishedAt: bundle.publishedAt,
    // ponytail: 가짜 DB에 픽이 없어 모두 0, 사진 픽은 상세 화면에서 읽기만
    photos: bundle.photos.map(({ id, imageUrl, position }) => ({
      id,
      imageUrl,
      position,
      picks: { count: 0, pickedByMe: false, version: 0, members: [] },
    })),
    contributors: bundle.participants.map(({ memberId }) => ({
      memberId,
      ...profileOf(state, bunchId, memberId),
    })),
    comments: bundle.comments.map((comment, index) => {
      const profile = profileOf(state, bunchId, comment.memberId);
      return {
        id: bundle.id * 100 + index + 1,
        memberId: comment.memberId,
        ...profile,
        content: profile.profileAvailable ? comment.content : '삭제된 코멘트입니다',
        updatedAt: comment.updatedAt,
      };
    }),
    locations,
    revision: bundle.revision,
    visibility: bundle.visibility,
    permissions: {
      administrator: owner,
      creator: bundle.createdBy === MOCK_MY_MEMBER_ID,
      participant: bundle.participants.some(({ memberId }) => memberId === MOCK_MY_MEMBER_ID),
      canEdit: owner,
      canPublish: false,
      canDelete: owner,
      // 기능명세서 6.2.11: 메인 관리자가 아니면 우리 번치 번들도 신고
      canReport: viewer !== undefined && !owner,
      canLike: viewer !== undefined,
      canComment: viewer !== undefined,
    },
    ...likeOf(state, viewerBunchId(state), bundle.id),
    commentCount: commentCountOf(state, viewerBunchId(state), bundle.id),
  });
};

export const feedHandlers = [
  // GET /api/v1/bunches/{bunchId}/published-bundles/{bundleId}
  http.get('/api/bunches/:bunchId/published-bundles/:bundleId', ({ params }) => {
    const bunchId = toWireId(params.bunchId);
    const bundleId = toWireId(params.bundleId);
    if (bunchId === undefined || bundleId === undefined) return fail(400, 'COMMON_001');
    return publicDetailOf(mockDb.get(), bunchId, bundleId);
  }),

  // GET /api/v1/feed?size=&cursor=
  http.get('/api/feed', ({ request }) => {
    const url = new URL(request.url);
    const sizeParam = url.searchParams.get('size');
    const size = sizeParam === null ? DEFAULT_SIZE : Number(sizeParam);
    if (!Number.isInteger(size) || size < 1 || size > MAX_SIZE) return fail(400, 'COMMON_001');
    const state = mockDb.get();
    const viewer = viewerBunchId(state);
    const context = contextOf(state, viewer);
    const cursorParam = url.searchParams.get('cursor');
    let anchor = new Date().toISOString();
    let offset = 0;
    let lead = 0;
    if (cursorParam !== null) {
      const cursor = decodeCursor(cursorParam);
      if (!cursor) return fail(400, 'COMMON_001');
      if (cursor.context !== context) return fail(409, 'FEED_001');
      anchor = cursor.anchor;
      offset = cursor.offset;
      lead = cursor.lead;
    }

    const all = feedBundles(state, viewer, anchor);
    const lastFollowing = all.findLastIndex((entry) => entry.segment === 'FOLLOWING');
    const page = all.slice(offset, offset + size);
    const justUploaded = cursorParam === null ? justUploadedBundles(state, viewer, anchor) : [];
    if (cursorParam === null) lead = justUploaded.length;
    // 내가 숨긴 광고는 뺌. 한 피드에 같은 광고를 반복하지 않아 다 쓰면 더 넣지 않음
    const ads = MOCK_ADS.filter((ad) => !state.hiddenAdIds.includes(ad.id));
    const items: unknown[] = [];
    const pushAdAfter = (bundleCount: number) => {
      if (bundleCount % AD_EVERY !== 0) return;
      const ad = ads[bundleCount / AD_EVERY - 1];
      if (ad) items.push({ type: 'ADVERTISEMENT', advertisement: adResponse(state, ad) });
    };
    justUploaded.forEach((bundle, index) => {
      items.push({
        type: 'BUNDLE',
        segment: 'PUBLIC',
        justUploaded: true,
        bundle: cardOf(state, bundle),
      });
      pushAdAfter(index + 1);
    });
    if (justUploaded.length > 0) {
      mockDb.update((current) => ({
        ...current,
        seenJustUploadedIds: [
          ...current.seenJustUploadedIds,
          ...justUploaded.map((bundle) => bundle.id),
        ],
      }));
    }
    page.forEach((entry, index) => {
      const position = offset + index;
      items.push({
        type: 'BUNDLE',
        segment: entry.segment,
        justUploaded: false,
        bundle: cardOf(state, entry.bundle),
      });
      pushAdAfter(lead + position + 1);
      if (position === lastFollowing) items.push({ type: 'FOLLOWING_CAUGHT_UP' });
    });
    const next =
      offset + size < all.length
        ? encodeCursor({ anchor, offset: offset + size, lead, context })
        : null;
    return ok({
      anchorTime: anchor,
      currentBunchId: viewer ?? null,
      canInteract: viewer !== undefined,
      size,
      bundleCount: page.length,
      items,
      nextCursor: next,
      hasNext: next !== null,
      endReached: next === null,
    });
  }),
];
