import type { StaticImageData } from 'next/image';
import type { StageLayout } from '../lib/stage';
import phoneCreate from '../assets/stepCreate.webp';
import phoneCreateMobile from '../assets/stepCreateMobile.webp';
import phonePhotoBox from '../assets/stepPhotoBox.webp';
import phonePhotoBoxMobile from '../assets/stepPhotoBoxMobile.webp';
import phoneRecommend from '../assets/stepRecommend.webp';
import phoneRecommendMobile from '../assets/stepRecommendMobile.webp';
import phoneUpload from '../assets/stepUpload.webp';
import phoneUploadMobile from '../assets/stepUploadMobile.webp';

/** 07 스텝의 장면 시각. 앞의 값들의 간격은 프로토타입 비율 */
export const BUNDLE_STEP = {
  line: 17.13,
  phone: 17.28,
  copy: 17.36,
  dot: 17.52,
  settled: 18.07,
  // 다음 단계로 한 번 넘어가는 길이. 앞뒤 12%는 멈춰 있음
  turn: 1.25,
  leave: 21.82,
  end: 22.5,
} as const;

type BundleStep = {
  // 모바일 시안은 폰 화면을 따로 그려서 배치마다 이미지가 다름
  phone: Record<StageLayout, StaticImageData>;
  phoneLabel: string;
  title: Record<StageLayout, string>;
  text: Record<StageLayout, string>;
};

const PHOTO_BOX_TEXT =
  '번들을 만들 계획이 없어도 괜찮아요.\n멤버들이 함께 쓰는 사진함에 먼저 모아둬요.';
const CREATE_TEXT =
  '제목을 정하고, 사진을 고르고, 코멘트를 남기며 하나의 번들을 실시간으로 함께 완성해 보세요.';
const UPLOAD_TEXT =
  '완성된 번들은 번치 이름으로 올라가요.\n공개 범위는 업로드 전에 정할 수 있어요.';

export const BUNDLE_STEPS: BundleStep[] = [
  {
    phone: { desktop: phonePhotoBox, mobile: phonePhotoBoxMobile },
    phoneLabel: '날짜별로 사진이 모인 번치 사진함 화면',
    title: {
      desktop: '각자 찍은 사진을\n사진함에 올려요',
      mobile: '각자 찍은 사진을 사진함에 올려요',
    },
    text: { desktop: PHOTO_BOX_TEXT, mobile: PHOTO_BOX_TEXT },
  },
  {
    phone: { desktop: phoneRecommend, mobile: phoneRecommendMobile },
    phoneLabel: '같은 날 찍은 사진을 묶어 추천하는 화면',
    title: {
      desktop: '같은 날 사진은\n묶어서 추천해요',
      mobile: '같은 날 사진은 묶어서 추천해요',
    },
    text: {
      desktop: '함께 있던 자리에서 찍은 사진을\n번치가 하나의 추천 번들로 묶어줘요.',
      mobile: '함께 있던 자리에서 찍은 사진을 번치가\n하나의 추천 번들로 묶어줘요.',
    },
  },
  {
    phone: { desktop: phoneCreate, mobile: phoneCreateMobile },
    phoneLabel: '멤버들이 제목과 사진, 코멘트를 함께 채우는 번들 만들기 화면',
    title: {
      desktop: '친구들과 같이\n완성하는 번들',
      mobile: '친구들과 같이 완성하는 번들',
    },
    text: { desktop: CREATE_TEXT, mobile: CREATE_TEXT },
  },
  {
    phone: { desktop: phoneUpload, mobile: phoneUploadMobile },
    phoneLabel: '완성된 번들이 번치 이름으로 올라온 화면',
    title: { desktop: '우리 번치에\n다함께 업로드', mobile: '우리 번치에 다함께 업로드' },
    text: { desktop: UPLOAD_TEXT, mobile: UPLOAD_TEXT },
  },
];
