import type { ComponentProps } from 'react';
import { LineCloseMediumIcon, LineLockSmallIcon } from '../../../icons';
import { cn } from '../../../utils';
import { ProfileImage } from '../../core/profileImage';

export type RecentSearchListItemProps = Omit<ComponentProps<'div'>, 'children' | 'onSelect'> & {
  /** 번치 이름(긴 이름은 한 줄 말줄임) */
  name: string;
  /** 번치 이미지 주소. 없으면 기본 배경색 원, 이미지는 장식 */
  imageSrc?: string | undefined;
  /** 비공개 번치: 이름 뒤 회색 원 안 자물쇠 */
  isPrivate?: boolean | undefined;
  /** 비공개일 때 읽는 숨은 글자(i18n). 빈 글자면 기본값 `비공개 번치` */
  privateLabel?: string | undefined;
  /** 이름 아래 한 줄 소개. 없으면 줄을 그리지 않음 */
  description?: string | undefined;
  /** 줄(이미지·이름·소개)을 눌렀을 때(번치 프로필로 이동) */
  onSelect: () => void;
  /** 오른쪽 X를 눌렀을 때(이 줄 지우기) */
  onRemove: () => void;
  /** X의 접근성 이름. 기본 `{name} 최근 검색에서 지우기` */
  removeLabel?: string | undefined;
};

/**
 * 최근 검색 한 줄(Figma `Profile List - 8`): 번치 이미지·이름·자물쇠·한 줄 소개·X
 * 줄 버튼과 X 버튼은 겹치지 않는 형제. 눌림(overlay-pressed)·hover 가능한 기기의 올림(overlay-hover)은
 * 줄 버튼 기준이고 배경·이미지·자물쇠 원 위에 겹침(글자·X는 그대로). 목록 의미(`ul`·`li`)는 호출자 담당
 */
export const RecentSearchListItem = ({
  name,
  imageSrc,
  isPrivate,
  privateLabel,
  description,
  onSelect,
  onRemove,
  removeLabel,
  className,
  ...props
}: RecentSearchListItemProps) => (
  <div
    {...props}
    className={cn(
      'group bg-surface-primary pr-padding-p4 relative isolate flex items-center',
      // 줄 배경 오버레이: 글자 아래 -z-10 층. 터치 스크롤 중에는 press-overlay가 끔
      'press-overlay before:bg-overlay-hover before:-z-10',
      'has-[[data-recent-search-target]:active]:before:bg-overlay-pressed has-[[data-recent-search-target]:active]:before:opacity-100',
      '[@media(hover:hover)]:has-[[data-recent-search-target]:hover]:before:opacity-100',
      className,
    )}
  >
    <button
      type="button"
      // 바깥 줄·이미지·자물쇠 원이 이 버튼의 hover·눌림을 따라 오버레이를 켜는 표시(클래스의 has-[] 선택자와 같은 이름)
      data-recent-search-target=""
      onClick={onSelect}
      className="gap-s3 py-padding-p4 pl-padding-p4 focus-visible:outline-border-brand flex min-w-0 flex-1 cursor-pointer touch-manipulation items-center text-left focus-visible:outline-2 focus-visible:-outline-offset-2"
    >
      <ProfileImage
        src={imageSrc}
        size="S"
        className={cn(
          'border-border-tertiary border',
          // 이미지 위 오버레이(이미지보다 위 z-10)
          'press-overlay before:bg-overlay-hover before:z-10 before:rounded-full',
          'group-has-[[data-recent-search-target]:active]:before:bg-overlay-pressed group-has-[[data-recent-search-target]:active]:before:opacity-100',
          '[@media(hover:hover)]:group-has-[[data-recent-search-target]:hover]:before:opacity-100',
        )}
      />
      <span className="gap-s1 flex min-w-0 flex-col">
        <span className="typography-body-3-semibold text-text-secondary gap-s2 flex min-w-0 items-center">
          <span title={name} className="truncate">
            {name}
          </span>
          {isPrivate ? (
            <span
              className={cn(
                'bg-surface-secondary text-icon-tertiary relative isolate flex size-6 shrink-0 items-center justify-center rounded-full',
                // 원 배경 위·자물쇠 아래 오버레이
                'press-overlay before:bg-overlay-hover before:-z-10 before:rounded-full',
                'group-has-[[data-recent-search-target]:active]:before:bg-overlay-pressed group-has-[[data-recent-search-target]:active]:before:opacity-100',
                '[@media(hover:hover)]:group-has-[[data-recent-search-target]:hover]:before:opacity-100',
              )}
            >
              <LineLockSmallIcon />
              <span className="sr-only">, {privateLabel || '비공개 번치'}</span>
            </span>
          ) : null}
        </span>
        {description ? (
          <span className="typography-caption-1-regular text-text-tertiary truncate">
            {description}
          </span>
        ) : null}
      </span>
    </button>
    {/* 보이는 아이콘 20, 터치 영역 40×40(Medium). 줄 오른쪽 패딩까지 넓혀 아이콘은 Figma 자리(오른쪽 8) 유지 */}
    <button
      type="button"
      aria-label={removeLabel || `${name} 최근 검색에서 지우기`}
      onClick={onRemove}
      className="h-s16 -mr-padding-p4 pr-padding-p4 pl-s6 text-icon-quaternary focus-visible:outline-border-brand inline-flex shrink-0 cursor-pointer touch-manipulation items-center focus-visible:outline-2 focus-visible:-outline-offset-2"
    >
      <LineCloseMediumIcon />
    </button>
  </div>
);
