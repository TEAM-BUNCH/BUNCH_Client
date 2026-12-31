import type {
  CharacterType,
  MockBunch,
  MockBunchSuspension,
  MockBundle,
  MockDbState,
  MockFollow,
  MockKok,
  MockMember,
  MockMembership,
  MockPhoto,
  MockSuspension,
} from './types';

/** 서버 푸시 수신 설정 카테고리 4개(서버 V35, 응답 순서). 예전 21개 알림 종류 키는 400 `COMMON_001` */
export const PUSH_PREFERENCE_CATEGORIES = [
  'BUNDLE_NEWS',
  'MEMBER_ROLE',
  'FOLLOW',
  'REACTION',
] as const;

export const MOCK_BUNCH_ID = 1;

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** UT 시나리오의 등장 인물: 관리자, 멤버 A·B·C, 시연하는 사람(일반 멤버, 번들 초안 생성자) */
export const MOCK_MEMBER_IDS = { admin: 1, memberA: 2, memberB: 3, memberC: 4, me: 5 } as const;

/** 로그인 없이 이 회원으로 접속한 것으로 간주 */
export const MOCK_MY_MEMBER_ID = MOCK_MEMBER_IDS.me;

const { admin, memberA, memberB, memberC, me } = MOCK_MEMBER_IDS;

const member = (memberId: number, nickname: string): MockMember => ({
  memberId,
  nickname,
  imageUrl: null,
  birthYear: null,
  gender: null,
  additionalInfoConsented: false,
});

// 시연 번치(여행쥬아)가 가장 최근에 쓴 번치라 기본 번치가 됨
const membership = (
  memberId: number,
  role: MockMembership['role'],
  bunchId = MOCK_BUNCH_ID,
  lastUsedAt = '2026-10-18T09:00:00.000Z',
): MockMembership => ({ bunchId, memberId, role, lastUsedAt });

/** 번치 전환 시연용 두 번째 번치(Figma 5402:105276 「퇴근런클럽」) */
export const MOCK_SECOND_BUNCH_ID = 2;
/** 내가 속하지 않은 번치(다른 번치 프로필·팔로우): 공개 「캠핑러버」, 비공개 「책방산책」 */
export const MOCK_EXTERNAL_BUNCH_IDS = { public: 3, private: 4 } as const;

/** 이용 제한된 내 번치(5.2.5): 빵순이들 일반 멤버, 큐시즘 밋업 메인 관리자, 홍대 먹짱 나 혼자. 기본 번치가 되지 않게 오래전 사용 */
export const MOCK_SUSPENDED_BUNCH_IDS = { member: 20, owner: 21, alone: 22 } as const;
const SUSPENDED_LAST_USED_AT = '2026-09-01T09:00:00.000Z';

/** 오늘(KST)부터 `days`일 뒤 23:59:59 KST에 끝나는 기간제 제한 */
export const createMockBunchSuspension = (days: number, now = Date.now()): MockBunchSuspension => {
  const todayKst = Math.floor((now + KST_OFFSET_MS) / DAY_MS) * DAY_MS;
  const endsAt = new Date(todayKst + (days + 1) * DAY_MS - 1000 - KST_OFFSET_MS);
  return { endsAt: endsAt.toISOString().replace('.000Z', 'Z'), permanent: false };
};

const suspendedBunch = (
  id: number,
  name: string,
  characterType: CharacterType,
  suspension: MockBunchSuspension,
): MockBunch => ({
  id,
  name,
  characterType,
  imageUrl: null,
  introduction: '',
  isPrivate: true,
  followerCount: 0,
  followingCount: 0,
  suspension,
});

// 팔로워·팔로잉·요청 목록용 다른 번치(화면설계서 2500:71333·2500:72664 예시 이름, 소속 없음)
const SOCIAL_BUNCHES: readonly [
  id: number,
  name: string,
  type: CharacterType,
  isPrivate: boolean,
][] = [
  [5, '산책클럽', 'TYPE_1', true],
  [6, '주말등산', 'TYPE_3', false],
  [7, '서핑크루', 'TYPE_2', true],
  [8, '맛집탐방대', 'TYPE_4', false],
  [9, '침대조아', 'TYPE_1', true],
  // 여행쥬아가 차단한 번치(Figma 1873:33766 차단 목록 예시 이름)
  [10, '야간러너스', 'TYPE_2', false],
  [11, '주말산책', 'TYPE_4', true],
];

// [팔로우하는 번치, 대상 번치, 상태, 시각]. 여행쥬아(1)는 팔로워 3·팔로잉 2·대기 요청 3
const FOLLOW_SEEDS: readonly [number, number, MockFollow['status'], string][] = [
  [5, 1, 'FOLLOWING', '2026-10-10T09:00:00.000Z'],
  [3, 1, 'FOLLOWING', '2026-10-12T09:00:00.000Z'],
  [6, 1, 'FOLLOWING', '2026-10-14T09:00:00.000Z'],
  [1, 5, 'FOLLOWING', '2026-10-11T09:00:00.000Z'],
  [1, 6, 'FOLLOWING', '2026-10-13T09:00:00.000Z'],
  [7, 1, 'REQUESTED', '2026-10-17T09:00:00.000Z'],
  [8, 1, 'REQUESTED', '2026-10-17T10:00:00.000Z'],
  [9, 1, 'REQUESTED', '2026-10-15T09:00:00.000Z'],
  [5, 3, 'FOLLOWING', '2026-10-09T09:00:00.000Z'],
  [6, 3, 'FOLLOWING', '2026-10-08T09:00:00.000Z'],
  [5, 4, 'FOLLOWING', '2026-10-07T09:00:00.000Z'],
];

// 날짜 그룹: S는 10월 18일, P는 10월 17일(지정 날짜 4장), O는 10월 3일
const PHOTO_SEEDS = [
  { label: 'S1', date: '2026-10-18', time: '09:10:00', uploaderIds: [admin] },
  { label: 'S2', date: '2026-10-18', time: '09:40:00', uploaderIds: [memberA] },
  { label: 'S3', date: '2026-10-18', time: '11:05:00', uploaderIds: [memberB] },
  { label: 'S4', date: '2026-10-18', time: '13:20:00', uploaderIds: [me] },
  { label: 'S5', date: '2026-10-18', time: '15:45:00', uploaderIds: [memberA] },
  { label: 'S6', date: '2026-10-18', time: '18:30:00', uploaderIds: [memberC] },
  { label: 'P1', date: '2026-10-17', time: '07:05:00', uploaderIds: [memberA] },
  { label: 'P2', date: '2026-10-17', time: '12:30:00', uploaderIds: [memberB] },
  { label: 'P3', date: '2026-10-17', time: '15:10:00', uploaderIds: [me] },
  { label: 'P4', date: '2026-10-17', time: '17:40:00', uploaderIds: [memberB] },
  { label: 'O1', date: '2026-10-03', time: '10:00:00', uploaderIds: [admin] },
  { label: 'O2', date: '2026-10-03', time: '12:00:00', uploaderIds: [memberC] },
  { label: 'O3', date: '2026-10-03', time: '16:30:00', uploaderIds: [memberA] },
] as const;

type PhotoLabel = (typeof PHOTO_SEEDS)[number]['label'];

/** 시나리오의 사진 이름(S1~O3)별 사진 ID, 순서대로 1부터 */
export const MOCK_PHOTO_IDS = Object.fromEntries(
  PHOTO_SEEDS.map((photo, index) => [photo.label, index + 1]),
) as Record<PhotoLabel, number>;

// 시연용 사진(얼굴이 나오지 않는 사진, EXIF 제거)은 public/mock/photos에 둠. 썸네일 543x724, 원본 1086x1448
const PHOTO_DIR = '/mock/photos';

// 번치 홈의 기존 발행 번들(UT 시나리오 더미 데이터 C1·C2): 대표 사진 1장, 참여 멤버 전원 코멘트 작성 완료
const PUBLISHED_SEEDS = [
  {
    id: 1,
    title: '강릉 커피 투어 ☕',
    date: '2026-09-20',
    image: 'C1',
    createdBy: admin,
    participants: [admin, memberA, me],
    publishedAt: '2026-09-21T09:00:00.000Z',
  },
  {
    id: 2,
    title: '망원 한강 피크닉 🧺',
    date: '2026-08-29',
    image: 'C2',
    createdBy: memberB,
    participants: [memberB, memberC, me],
    publishedAt: '2026-08-30T09:00:00.000Z',
  },
] as const;

type PublishedSeed = {
  readonly id: number;
  readonly title: string;
  readonly date: string;
  readonly image: string;
  readonly createdBy: number;
  readonly participants: readonly number[];
  readonly publishedAt: string;
};

// 다른 번치의 발행 번들(멤버는 가짜 DB에 없어 시연 회원 ID를 빌려 씀, 다른 번치 프로필 그리드용)
const EXTERNAL_PUBLISHED_SEEDS: Readonly<Record<number, readonly PublishedSeed[]>> = {
  [MOCK_EXTERNAL_BUNCH_IDS.public]: [
    {
      id: 901,
      title: '가평 첫 캠핑 🏕️',
      date: '2026-10-11',
      image: 'C1',
      createdBy: admin,
      participants: [admin],
      publishedAt: '2026-10-12T09:00:00.000Z',
    },
    {
      id: 902,
      title: '여름밤 바닷가 캠핑',
      date: '2026-08-15',
      image: 'C2',
      createdBy: admin,
      participants: [admin],
      publishedAt: '2026-08-16T09:00:00.000Z',
    },
    {
      id: 903,
      title: '비 그친 숲길 산책',
      date: '2026-08-08',
      image: 'P1',
      createdBy: 101,
      participants: [101, 102],
      publishedAt: '2026-08-09T09:00:00.000Z',
    },
    {
      id: 904,
      title: '주말 계곡 나들이',
      date: '2026-07-25',
      image: 'P2',
      createdBy: 102,
      participants: [102, 103],
      publishedAt: '2026-07-26T09:00:00.000Z',
    },
    {
      id: 905,
      title: '텐트 밖 아침 풍경',
      date: '2026-07-11',
      image: 'O1',
      createdBy: 103,
      participants: [103, 104],
      publishedAt: '2026-07-12T09:00:00.000Z',
    },
    {
      id: 906,
      title: '여름 오기 전 마지막 캠핑',
      date: '2026-06-27',
      image: 'O2',
      createdBy: 104,
      participants: [101, 104],
      publishedAt: '2026-06-28T09:00:00.000Z',
    },
  ],
  [MOCK_EXTERNAL_BUNCH_IDS.private]: [
    {
      id: 911,
      title: '노을 지는 동네 책방 투어',
      date: '2026-10-05',
      image: 'C2',
      createdBy: admin,
      participants: [admin],
      publishedAt: '2026-10-06T09:00:00.000Z',
    },
  ],
};

// 여행쥬아의 콕한 장소(Figma 4096:76101 예시 장소). 번들 출처는 캠핑러버(3)의 공개 번들, 999는 지워진 번들(볼 수 없음)
// 101번은 여행쥬아를 나간 회원이라 「전체」에만 셈. 장소는 번들·광고 장소와 겹치지 않게 둠(처음부터 콕한 상태가 되지 않게)
const KOK_SEEDS: MockKok[] = (
  [
    ['봄날카페', '제주 제주시 애월읍', memberB, 901, null, '2026-11-07T01:00:00.000Z'],
    ['계동 골목 식당', '서울 종로구 계동', memberB, 902, null, '2026-11-06T01:00:00.000Z'],
    ['안목해변 커피거리', '강릉 견소동', memberB, 999, null, '2026-11-05T01:00:00.000Z'],
    ['광안리 해변', '', memberA, null, 71, '2026-11-04T01:00:00.000Z'],
    ['연남동 책방', '서울 마포구 연남동', memberA, 901, null, '2026-11-03T01:00:00.000Z'],
    ['협재해변', '제주 제주시 한림읍', admin, 902, null, '2026-11-02T01:00:00.000Z'],
    ['해리단길', '부산 해운대구 우동', 101, 901, null, '2026-11-01T01:00:00.000Z'],
  ] as const
).map(
  ([name, address, pinnedByMemberId, sourceBundleId, sourceAdvertisementId, pinnedAt], index) => ({
    id: index + 1,
    bunchId: MOCK_BUNCH_ID,
    provider: 'kakao',
    externalId: `seed-kok-${index + 1}`,
    name,
    address,
    sourceBundleId,
    sourceLocationId: null,
    sourceAdvertisementId,
    pinnedByMemberId,
    pinnedAt,
  }),
);

const publishedBundles = (
  seeds: readonly PublishedSeed[] = PUBLISHED_SEEDS,
  bunchId: number = MOCK_BUNCH_ID,
  visibility: MockBundle['visibility'] = 'PRIVATE',
): MockBundle[] =>
  seeds.map((seed) => {
    const at = seed.publishedAt;
    return {
      id: seed.id,
      bunchId,
      createdBy: seed.createdBy,
      status: 'PUBLISHED',
      title: seed.title,
      titleVersion: 1,
      visibility,
      visibilityVersion: 1,
      date: seed.date,
      dateVersion: 1,
      locations: [],
      locationsVersion: 0,
      revision: 10,
      photos: [
        {
          id: seed.id,
          photoId: null,
          imageAssetId: 9000 + seed.id,
          imageUrl: `${PHOTO_DIR}/${seed.image}.webp`,
          position: 0,
          addedBy: seed.createdBy,
          addedAt: at,
        },
      ],
      participants: seed.participants.map((memberId) => ({ memberId, joinedAt: at })),
      comments: seed.participants.map((memberId) => ({
        memberId,
        content: '함께해서 즐거웠어요!',
        version: 1,
        createdAt: at,
        updatedAt: at,
      })),
      createdAt: at,
      updatedAt: at,
      publishedAt: at,
    };
  });

const photos = (): MockPhoto[] =>
  PHOTO_SEEDS.map((photo, index) => ({
    photoId: index + 1,
    bunchId: MOCK_BUNCH_ID,
    uploaderIds: [...photo.uploaderIds],
    capturedDate: photo.date,
    capturedTime: photo.time,
    thumbnailUrl: `${PHOTO_DIR}/${photo.label}-thumb.webp`,
    imageUrl: `${PHOTO_DIR}/${photo.label}.webp`,
    // public/mock/photos 원본 크기(모두 3:4 세로)
    width: 1086,
    height: 1448,
  }));

// UT 시나리오 시작 데이터(상태 A): 비공개 번치 「여행쥬아」와 멤버 5명, 사진 13장
export const createSeed = (): MockDbState => ({
  session: { loggedIn: true, signupStatus: 'COMPLETED', termsAccepted: true },
  members: [
    member(admin, '지예'),
    member(memberA, '경진'),
    member(memberB, '은우'),
    member(memberC, '수인'),
    member(me, '큐시즘'),
    // 다른 번치 멤버(명단 화면용, 내 번치와 겹치지 않는 회원)
    ...(['솔', '하람', '도윤', '서아'] as const).map((name, index) => member(101 + index, name)),
    ...(['지안', '루아', '하윤', '서진', '다온', '이든'] as const).map((name, index) =>
      member(201 + index, name),
    ),
  ],
  bunches: [
    {
      id: MOCK_BUNCH_ID,
      name: '여행쥬아',
      characterType: 'TYPE_1',
      imageUrl: null,
      introduction: '여행 안 갈 바엔 죽을란다',
      isPrivate: true,
      // 수는 모두 가짜 DB의 팔로우 관계(FOLLOW_SEEDS)
      followerCount: 0,
      followingCount: 0,
    },
    {
      id: MOCK_SECOND_BUNCH_ID,
      name: '퇴근런클럽',
      characterType: 'TYPE_2',
      imageUrl: null,
      introduction: '퇴근하고 한강 달리는 모임',
      isPrivate: false,
      followerCount: 0,
      followingCount: 0,
    },
    // 다른 번치(피드 샘플의 캠핑러버·책방산책과 같은 ID)
    {
      id: MOCK_EXTERNAL_BUNCH_IDS.public,
      name: '캠핑러버',
      characterType: 'TYPE_2',
      imageUrl: null,
      introduction: '주말마다 캠핑장을 찾아다니는 넷',
      isPrivate: false,
      // 관계 밖 수 + FOLLOW_SEEDS(팔로워 2·팔로잉 1) = 23·8
      followerCount: 21,
      followingCount: 7,
    },
    {
      id: MOCK_EXTERNAL_BUNCH_IDS.private,
      name: '책방산책',
      characterType: 'TYPE_4',
      imageUrl: null,
      introduction: '책과 커피를 기록하는 모임',
      isPrivate: true,
      // 관계 밖 수 + FOLLOW_SEEDS(팔로워 1) = 32·12
      followerCount: 31,
      followingCount: 12,
    },
    suspendedBunch(
      MOCK_SUSPENDED_BUNCH_IDS.member,
      '빵순이들',
      'TYPE_3',
      createMockBunchSuspension(5),
    ),
    suspendedBunch(MOCK_SUSPENDED_BUNCH_IDS.owner, '큐시즘 밋업', 'TYPE_4', { permanent: true }),
    suspendedBunch(
      MOCK_SUSPENDED_BUNCH_IDS.alone,
      '홍대 먹짱',
      'TYPE_2',
      createMockBunchSuspension(10),
    ),
    ...SOCIAL_BUNCHES.map(([id, name, characterType, isPrivate]) => ({
      id,
      name,
      characterType,
      imageUrl: null,
      introduction: '',
      isPrivate,
      followerCount: 0,
      followingCount: 0,
    })),
  ],
  memberships: [
    membership(admin, 'OWNER'),
    membership(memberA, 'MEMBER'),
    membership(memberB, 'MEMBER'),
    membership(memberC, 'MEMBER'),
    membership(me, 'MEMBER'),
    membership(admin, 'OWNER', MOCK_SECOND_BUNCH_ID, '2026-10-01T09:00:00.000Z'),
    membership(me, 'MEMBER', MOCK_SECOND_BUNCH_ID, '2026-10-01T09:00:00.000Z'),
    membership(admin, 'OWNER', MOCK_SUSPENDED_BUNCH_IDS.member, SUSPENDED_LAST_USED_AT),
    membership(memberA, 'MEMBER', MOCK_SUSPENDED_BUNCH_IDS.member, SUSPENDED_LAST_USED_AT),
    membership(me, 'MEMBER', MOCK_SUSPENDED_BUNCH_IDS.member, SUSPENDED_LAST_USED_AT),
    membership(me, 'OWNER', MOCK_SUSPENDED_BUNCH_IDS.owner, SUSPENDED_LAST_USED_AT),
    membership(memberB, 'MEMBER', MOCK_SUSPENDED_BUNCH_IDS.owner, SUSPENDED_LAST_USED_AT),
    membership(memberC, 'MEMBER', MOCK_SUSPENDED_BUNCH_IDS.owner, SUSPENDED_LAST_USED_AT),
    membership(me, 'OWNER', MOCK_SUSPENDED_BUNCH_IDS.alone, SUSPENDED_LAST_USED_AT),
    // 다른 번치의 멤버(내 소속은 없음)
    ...[101, 102, 103, 104].map((id, index) =>
      membership(id, index === 0 ? 'OWNER' : 'MEMBER', MOCK_EXTERNAL_BUNCH_IDS.public),
    ),
    ...[201, 202, 203, 204, 205, 206].map((id, index) =>
      membership(id, index === 0 ? 'OWNER' : 'MEMBER', MOCK_EXTERNAL_BUNCH_IDS.private),
    ),
  ],
  photos: photos(),
  // UT 시작 데이터(상태 A): 초안은 없고 번치 홈에는 기존 발행 번들 2개가 있음
  bundles: [
    ...publishedBundles(),
    ...publishedBundles(
      EXTERNAL_PUBLISHED_SEEDS[MOCK_EXTERNAL_BUNCH_IDS.public],
      MOCK_EXTERNAL_BUNCH_IDS.public,
      'PUBLIC',
    ),
    ...publishedBundles(
      EXTERNAL_PUBLISHED_SEEDS[MOCK_EXTERNAL_BUNCH_IDS.private],
      MOCK_EXTERNAL_BUNCH_IDS.private,
      'PUBLIC',
    ),
  ],
  blocks: [
    {
      id: 1,
      blockerBunchId: MOCK_BUNCH_ID,
      targetBunchId: 11,
      createdAt: '2026-10-05T09:00:00.000Z',
    },
    {
      id: 2,
      blockerBunchId: MOCK_BUNCH_ID,
      targetBunchId: 10,
      createdAt: '2026-10-08T09:00:00.000Z',
    },
  ],
  reports: [],
  // 공개 번치(3)의 「가평 첫 캠핑」에 책방산책(4)과 내 두 번째 번치(퇴근런클럽)가 누른 좋아요
  likes: [
    { bunchId: MOCK_EXTERNAL_BUNCH_IDS.private, bundleId: 901 },
    { bunchId: MOCK_SECOND_BUNCH_ID, bundleId: 901 },
  ],
  koks: KOK_SEEDS,
  hiddenAdIds: [],
  seenJustUploadedIds: [],
  // 플로디스튜디오(71)에 공개 번치(3)·책방산책(4)이 누른 좋아요(지금 번치는 누르지 않음)
  adLikes: [
    { bunchId: MOCK_EXTERNAL_BUNCH_IDS.public, advertisementId: 71 },
    { bunchId: MOCK_EXTERNAL_BUNCH_IDS.private, advertisementId: 71 },
  ],
  lastKokId: KOK_SEEDS.length,
  // 「가평 첫 캠핑」 댓글: 캠핑러버 관리자의 원댓글과 내 답글, 삭제된 원댓글, 차단한 번치(야간러너스)의 원댓글(목록·수에서 빠짐), 내 원댓글
  socialComments: [
    {
      id: 5001,
      bundleId: 901,
      parentId: null,
      memberId: admin,
      bunchId: MOCK_EXTERNAL_BUNCH_IDS.public,
      content: '다음엔 같이 가요!\n자리 넉넉해요',
      createdAt: '2026-10-12T10:00:00.000Z',
      deleted: false,
    },
    {
      id: 5002,
      bundleId: 901,
      parentId: 5001,
      memberId: me,
      bunchId: MOCK_BUNCH_ID,
      content: '좋아요 🙌',
      createdAt: '2026-10-12T11:00:00.000Z',
      deleted: false,
    },
    {
      id: 5003,
      bundleId: 901,
      parentId: null,
      memberId: memberA,
      bunchId: MOCK_SECOND_BUNCH_ID,
      content: '지운 댓글',
      createdAt: '2026-10-12T12:00:00.000Z',
      deleted: true,
    },
    {
      id: 5004,
      bundleId: 901,
      parentId: null,
      memberId: memberB,
      bunchId: 10,
      content: '차단한 번치의 댓글',
      createdAt: '2026-10-13T09:00:00.000Z',
      deleted: false,
    },
    {
      id: 5005,
      bundleId: 901,
      parentId: null,
      memberId: me,
      bunchId: MOCK_BUNCH_ID,
      content: '사진 너무 예뻐요',
      createdAt: '2026-10-13T10:00:00.000Z',
      deleted: false,
    },
  ],
  // 번치 검색 최근 검색(여행쥬아 명의, 최근에 누른 순은 usedAt): 책방산책 → 캠핑러버
  recentSearches: [
    {
      viewerBunchId: MOCK_BUNCH_ID,
      bunchId: MOCK_EXTERNAL_BUNCH_IDS.private,
      usedAt: '2026-12-20T09:00:00.000Z',
    },
    {
      viewerBunchId: MOCK_BUNCH_ID,
      bunchId: MOCK_EXTERNAL_BUNCH_IDS.public,
      usedAt: '2026-12-19T09:00:00.000Z',
    },
  ],
  // 여행쥬아: 읽지 않은 3개(최신순 앞), 읽은 1개. 마지막 번들(9999)은 지워져 열 수 없는 알림. 퇴근런클럽: 읽지 않은 1개
  notifications: [
    {
      id: 1,
      bunchId: MOCK_BUNCH_ID,
      type: 'CANDIDATE_CREATED',
      title: '새로운 번들 후보가 생겼어요',
      body: '함께한 순간을 번들로 만들어 보세요.',
      createdAt: '2026-11-13T09:00:00.000Z',
      readAt: null,
      target: { kind: 'CANDIDATES', bunchId: MOCK_BUNCH_ID },
    },
    {
      id: 2,
      bunchId: MOCK_BUNCH_ID,
      type: 'BUNDLE_PUBLISHED',
      title: '새 번들이 올라왔어요',
      body: '번들을 확인해 보세요.',
      createdAt: '2026-11-12T09:00:00.000Z',
      readAt: null,
      target: { kind: 'BUNDLE', bunchId: MOCK_BUNCH_ID, bundleId: 1 },
    },
    {
      id: 3,
      bunchId: MOCK_BUNCH_ID,
      type: 'BUNCH_FOLLOWED',
      title: '캠핑러버 번치가 팔로우했어요',
      body: '번치 프로필을 확인해 보세요.',
      createdAt: '2026-11-11T09:00:00.000Z',
      readAt: null,
      target: {
        kind: 'OTHER_BUNCH_PROFILE',
        bunchId: MOCK_BUNCH_ID,
        targetBunchId: MOCK_EXTERNAL_BUNCH_IDS.public,
      },
    },
    {
      id: 4,
      bunchId: MOCK_BUNCH_ID,
      type: 'BUNDLE_LIKED',
      title: '번들에 좋아요가 달렸어요',
      body: '지금은 볼 수 없는 번들이에요.',
      createdAt: '2026-11-01T09:00:00.000Z',
      readAt: '2026-11-02T09:00:00.000Z',
      target: { kind: 'BUNDLE', bunchId: MOCK_BUNCH_ID, bundleId: 9999 },
    },
    {
      id: 5,
      bunchId: MOCK_SECOND_BUNCH_ID,
      type: 'MEMBER_JOINED',
      title: '새 멤버가 들어왔어요',
      body: '멤버를 확인해 보세요.',
      createdAt: '2026-11-10T09:00:00.000Z',
      readAt: null,
      target: { kind: 'MEMBERS', bunchId: MOCK_SECOND_BUNCH_ID },
    },
  ],
  follows: FOLLOW_SEEDS.map(([followerBunchId, targetBunchId, status, createdAt], index) => ({
    id: index + 1,
    followerBunchId,
    targetBunchId,
    status,
    createdAt,
  })),
  // 번치 전환 목록의 접근 불가 줄(Figma 5402:105276 안내 창의 번치들)
  bunchAccessNotices: [
    {
      id: 1,
      bunchId: 90,
      name: '홍대역',
      characterType: 'TYPE_3',
      reason: 'DELETED',
      occurredAt: '2026-10-15T09:00:00.000Z',
    },
    {
      id: 2,
      bunchId: 91,
      name: '큐시즘 맛집',
      characterType: 'TYPE_4',
      reason: 'REMOVED',
      occurredAt: '2026-10-16T09:00:00.000Z',
    },
  ],
  // 저장값이 없으면 전체와 모든 알림 종류가 켜짐(Notion 푸시 수신 설정 조회)
  pushPreferences: {
    enabled: true,
    categories: Object.fromEntries(PUSH_PREFERENCE_CATEGORIES.map((key) => [key, true])),
  },
});

/**
 * 시연용 이용 제한: 오늘(KST)로부터 3일 전 14:00 KST에 시작. 기간제는 30일(시작일을 1일째로 센 30일째 23:59:59 KST에 끝남)
 * 서버처럼 UTC(Z)로 저장. 기준 시각을 넘기면 테스트에서 고정할 수 있음
 */
export const createMockSuspension = (
  type: MockSuspension['type'],
  now = Date.now(),
): MockSuspension => {
  const todayKst = Math.floor((now + KST_OFFSET_MS) / DAY_MS) * DAY_MS;
  const startDayKst = todayKst - 3 * DAY_MS;
  const startedAt = new Date(startDayKst + 14 * 60 * 60 * 1000 - KST_OFFSET_MS);
  const endsAt = new Date(startDayKst + 30 * DAY_MS - 1000 - KST_OFFSET_MS);
  return {
    type,
    reason: 'HARASSMENT',
    startedAt: startedAt.toISOString().replace('.000Z', 'Z'),
    endsAt: type === 'PERMANENT' ? null : endsAt.toISOString().replace('.000Z', 'Z'),
  };
};

/**
 * 시작 세션 종류(`anonymous` 비로그인, `signup-terms` 약관 전 가입 중, `owner` 여행쥬아 관리자,
 * `suspended-temporary`·`suspended-permanent` 이용 제한(기간제 30일·영구),
 * `suspended-bunch` 지금 번치만 제한·`all-bunches-suspended` 소속 번치 모두 제한, 그 밖은 가입 완료)에 맞춘 시작 데이터
 * 가입 중은 소속 번치가 없어 가입을 마치면 번치 시작으로 감. `owner`는 지예와 역할을 맞바꿔 관리자 전용 흐름(번들 수정·삭제, 번치 삭제·관리자 넘기기)을 시작할 수 있음
 */
export const createSeedFor = (kind: string | null): MockDbState => {
  const seed = createSeed();
  if (kind === 'anonymous') return { ...seed, session: { ...seed.session, loggedIn: false } };
  if (kind === 'signup-terms') {
    return {
      ...seed,
      session: { loggedIn: true, signupStatus: 'IN_PROGRESS', termsAccepted: false },
      memberships: seed.memberships.filter(({ memberId }) => memberId !== MOCK_MY_MEMBER_ID),
    };
  }
  if (kind === 'suspended-temporary' || kind === 'suspended-permanent') {
    const type = kind === 'suspended-temporary' ? 'TEMPORARY' : 'PERMANENT';
    return { ...seed, session: { ...seed.session, suspension: createMockSuspension(type) } };
  }
  if (kind === 'suspended-bunch' || kind === 'all-bunches-suspended') {
    const suspendedIds: readonly number[] =
      kind === 'suspended-bunch' ? [MOCK_BUNCH_ID] : [MOCK_BUNCH_ID, MOCK_SECOND_BUNCH_ID];
    return {
      ...seed,
      bunches: seed.bunches.map((bunch) =>
        suspendedIds.includes(bunch.id)
          ? { ...bunch, suspension: createMockBunchSuspension(5) }
          : bunch,
      ),
    };
  }
  // 관리자인 번치가 없는 나(탈퇴 E2E): 제한 번치 시연 데이터를 뺌
  if (kind === 'no-owned-bunch') {
    const suspendedIds: readonly number[] = Object.values(MOCK_SUSPENDED_BUNCH_IDS);
    return {
      ...seed,
      bunches: seed.bunches.filter(({ id }) => !suspendedIds.includes(id)),
      memberships: seed.memberships.filter(({ bunchId }) => !suspendedIds.includes(bunchId)),
    };
  }
  if (kind === 'owner') {
    return {
      ...seed,
      memberships: seed.memberships.map((item) => {
        if (item.bunchId !== MOCK_BUNCH_ID) return item;
        if (item.memberId === MOCK_MY_MEMBER_ID) return { ...item, role: 'OWNER' };
        if (item.role === 'OWNER') return { ...item, role: 'MEMBER' };
        return item;
      }),
    };
  }
  return seed;
};
