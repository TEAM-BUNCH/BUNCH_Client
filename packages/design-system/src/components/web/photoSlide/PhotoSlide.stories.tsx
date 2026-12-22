import type { Meta, StoryObj } from '@storybook/react-vite';
import { PageCounter } from '../pageCounter';
import { PhotoSlide } from './PhotoSlide';

const photo = (color: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="375" height="469"><rect width="375" height="469" fill="${color}"/></svg>`)}`;

const meta = {
  title: 'Web/Feed/PhotoSlide',
  component: PhotoSlide,
  args: {
    photo: { src: photo('#9fb8a0'), alt: '장소 사진' },
    first: true,
    className: 'rounded-r10',
  },
  decorators: [
    (Story) => (
      <div className="w-85.75">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PhotoSlide>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 사진 한 장(4:5, 모서리는 호출자가 정함) */
export const Default: Story = {};

/** 위에 얹은 내용: 예) 순번 */
export const WithOverlay: Story = {
  args: {
    children: (
      <PageCounter
        current={1}
        total={2}
        className="right-padding-p8 bottom-padding-p8 pointer-events-none absolute"
      />
    ),
  },
};

/** 불러오지 못함(깨진 데이터 주소): 깨진 이미지 표시 대신 회색 칸 */
export const LoadFailed: Story = {
  args: { photo: { src: 'data:image/png;base64,AAAA', alt: '장소 사진' } },
};
