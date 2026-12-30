import type { ReactNode } from 'react';

type SearchMessageProps = {
  /** 문구 위 그래픽(결과 없음의 돋보기), 없으면 문구만 */
  graphic?: ReactNode;
  title: string;
  description?: string | undefined;
};

/** 결과 없음·검색 실패·이용 제한의 가운데 안내(6.4.6, Figma 번치 검색 6·10): 그래픽, 제목, 설명 */
export function SearchMessage({ graphic, title, description }: SearchMessageProps) {
  return (
    <div className="gap-s8 px-padding-p8 flex flex-col items-center text-center">
      {graphic}
      <div className="gap-s2 flex flex-col">
        <p className="typography-body-1-medium text-text-tertiary">{title}</p>
        {description ? (
          <p className="typography-body-4-regular text-text-quaternary break-keep">{description}</p>
        ) : null}
      </div>
    </div>
  );
}
