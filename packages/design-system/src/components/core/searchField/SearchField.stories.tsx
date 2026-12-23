import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { fn } from 'storybook/test';
import { SearchField, type SearchFieldProps } from './SearchField';

const meta = {
  title: 'Components/SearchField',
  component: SearchField,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof SearchField>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Figma Default. 누르면 Focused(안내 문구 숨김, 캐럿만) */
export const Default: Story = {};

/** Figma Filled·Editing: 입력값이 있고 `onClear`를 넘긴 화면만 지우기 버튼(비제어) */
export const WithClear: Story = {
  args: { placeholder: '번치 이름을 입력해 주세요.', defaultValue: '산책', onClear: fn() },
};

/** 제어 입력: `value`를 넘기면 값 비우기는 호출자 담당 */
export const Controlled: Story = {
  args: { placeholder: '번치 이름을 입력해 주세요.' },
  render: (args) => <ControlledSearchField {...args} />,
};

function ControlledSearchField(props: SearchFieldProps) {
  const [query, setQuery] = useState('산책');
  return (
    <SearchField
      {...props}
      value={query}
      onChange={(event) => setQuery(event.target.value)}
      onClear={() => setQuery('')}
    />
  );
}

export const Disabled: Story = {
  args: { disabled: true },
};
