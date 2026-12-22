import type { Meta, StoryObj } from '@storybook/react-vite';
import { PhotoCarousel } from './PhotoCarousel';

const photo = (color: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="375" height="469"><rect width="375" height="469" fill="${color}"/></svg>`)}`;

const photos = ['#9fb8a0', '#a7adff', '#f3c1a8', '#7c8fa8'].map((color, index) => ({
  src: photo(color),
  alt: `장소 사진 ${index + 1}`,
}));

const meta = {
  title: 'Web/Feed/PhotoCarousel',
  component: PhotoCarousel,
  args: { photos: photos.slice(0, 2), label: '장소 사진' },
  decorators: [
    (Story) => (
      <div className="w-93.75">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PhotoCarousel>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Figma `Bunch Spot Photo Card`(`13128:1115`): 다음 사진 일부가 오른쪽에 보이고 오른쪽 아래 「1/2」 */
export const Default: Story = {};

/** 번치 스팟 최대 4장 */
export const FourPhotos: Story = { args: { photos } };

/** 사진 1장이면 순번 없음 */
export const SinglePhoto: Story = { args: { photos: photos.slice(0, 1) } };

/** 첫 사진을 불러오지 못함(깨진 데이터 주소): 깨진 이미지 표시 대신 회색 칸 */
export const LoadFailed: Story = {
  args: { photos: [{ src: 'data:image/png;base64,AAAA', alt: '장소 사진 1' }, ...photos.slice(1)] },
};
