'use client';

import { ProfileImage } from '@app/design-system';
import { ConfirmSheet } from '@app/design-system/web';
import type { ScreenOverlayProps } from '@/shared/hooks/overlay/useScreenOverlay';

export type FollowCancelTarget = {
  name: string;
  imageSrc: string;
  isPrivate: boolean;
};

type FollowCancelSheetProps = ScreenOverlayProps & {
  bunch: FollowCancelTarget;
  status: 'following' | 'requested';
  /** 닫기는 호출자 담당 */
  onConfirm: () => void;
};

const TEXT = {
  following: {
    question: '팔로우를 취소할까요?',
    confirmLabel: '팔로우 취소',
  },
  requested: {
    question: '팔로우 요청을 취소할까요?',
    confirmLabel: '팔로우 요청 취소',
  },
} as const;

const statusText = (bunch: FollowCancelTarget, status: FollowCancelSheetProps['status']) => {
  if (status === 'requested') return '요청 대기 중인 비공개 번치';
  return bunch.isPrivate ? '비공개 번치' : '공개 번치';
};

export function FollowCancelSheet({
  bunch,
  status,
  onConfirm,
  ...rootProps
}: FollowCancelSheetProps) {
  const text = TEXT[status];
  return (
    <ConfirmSheet
      {...rootProps}
      title={
        <>
          {bunch.name}
          {/* 「취소」와 실행 버튼만으로는 무슨 확인인지 알 수 없어 제목 뒤에 읽히는 질문(보이지 않음) */}
          <span className="sr-only"> {text.question}</span>
        </>
      }
      description={statusText(bunch, status)}
      // Figma 3213:76794: 92px 자리에 상대 번치 이미지
      illustration={<ProfileImage src={bunch.imageSrc} className="size-full" />}
      confirmLabel={text.confirmLabel}
      onConfirm={onConfirm}
    />
  );
}
