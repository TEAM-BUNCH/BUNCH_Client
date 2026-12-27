import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { RecentSearchListItem } from './RecentSearchListItem';

const meta = {
  title: 'Web/ListItem/RecentSearchListItem',
  component: RecentSearchListItem,
  args: {
    name: '산책클럽',
    isPrivate: true,
    description: '동네 한 바퀴 걷는 사람들',
    onSelect: fn(),
    onRemove: fn(),
  },
  decorators: [(Story) => <div className="w-85.75">{Story()}</div>],
} satisfies Meta<typeof RecentSearchListItem>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Figma `Profile List - 8` Default. Hover(마우스 기기)·Pressed는 줄을 올리거나 눌러 확인 */
export const Default: Story = {};

export const Public: Story = {
  args: { isPrivate: false },
};

export const NoDescription: Story = {
  args: { description: undefined },
};

/** 긴 이름·소개는 말줄임, 자물쇠·X는 유지 */
export const LongText: Story = {
  args: {
    name: '아주아주긴번치이름을가진산책클럽모임입니다',
    description: '한 줄 소개가 길어지면 줄 끝에서 말줄임표로 잘리고 X 버튼은 그대로 남아요',
  },
};
