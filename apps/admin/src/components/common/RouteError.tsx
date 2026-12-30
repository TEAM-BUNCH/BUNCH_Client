import { Button } from '@app/design-system';
import { useContext, useEffect, useId, useRef } from 'react';
import { InAdminLayoutContext } from '@/components/layout/inAdminLayoutContext';

/**
 * 화면을 그리다 난 오류(router `defaultErrorComponent`, 문구는 앱 화면 오류 Figma 9140:51783과 같음)
 * 배포 뒤 못 받은 화면 조각은 실패가 기억돼 다시 그려도 그대로라, 문서를 새로 받음
 */
export function RouteError() {
  const inLayout = useContext(InAdminLayoutContext);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const descriptionId = useId();
  // 있던 화면이 사라져 초점을 잃으므로 안내로 옮김(설명까지 함께 읽힘)
  useEffect(() => headingRef.current?.focus(), []);

  const content = (
    <div className="gap-s8 flex flex-col items-center text-center">
      <div className="gap-s2 flex flex-col items-center">
        <h1
          ref={headingRef}
          tabIndex={-1}
          aria-describedby={descriptionId}
          className="typography-heading-2-semibold text-text-primary break-keep outline-none"
        >
          일시적으로 화면을 불러오지 못했어요
        </h1>
        <p id={descriptionId} className="typography-body-4-semi-bold text-text-tertiary break-keep">
          아래 버튼을 눌러 다시 시도할 수 있어요
        </p>
      </div>
      <Button type="button" size="md" onClick={() => window.location.reload()}>
        다시 시도
      </Button>
    </div>
  );
  // `<main>`은 관리 화면 틀이 만들어 틀 밖(로그인 등)에서만 직접 둠
  return inLayout ? (
    <div className="flex min-h-[80dvh] items-center justify-center">{content}</div>
  ) : (
    <main className="flex min-h-dvh items-center justify-center">{content}</main>
  );
}
