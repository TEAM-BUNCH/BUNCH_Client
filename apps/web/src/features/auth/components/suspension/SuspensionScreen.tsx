'use client';

import { TextButton } from '@app/design-system';
import { TextButtonUnderline } from '@app/design-system/web';
import Image, { type StaticImageData } from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';
import blockedGraphic from '@/shared/assets/images/empty/blocked-bunch.svg';
import { PageErrorContent } from '@/shared/components/layout/PageErrorState';
import { PageShell } from '@/shared/components/layout/PageShell';
import { LATE_OVERLAY_MS, PageLoading } from '@/shared/components/loading/PageLoading';
import { CONTACT_URL } from '@/shared/constants/site';
import { useContactDialog } from '@/shared/hooks/useContactDialog';
import { useLogoutDialog } from '@/shared/hooks/useLogoutDialog';
import { SERVICE_TERMS_PATH, WITHDRAWAL_PATH } from '../../constants/paths';
import { SUSPENSION_MESSAGES } from '../../constants/suspension';
import { type SuspensionView, describeSuspension } from '../../lib/suspensionPeriod';
import { useMySuspension } from '../../queries/suspension';

/**
 * 하단 고정 「문의하기 | 로그아웃 | 탈퇴하기」(Figma 13521:55803: 글자 버튼 사이 8, 세로선 1×16)
 * 문의하기·로그아웃은 마이페이지와 같은 확인 창(7.5.1·7.5.2), 탈퇴하기는 탈퇴 안내(7.6.1)로. 탈퇴 안내의 뒤로가기는 기록을 되돌려 이 화면으로(1.6.2)
 */
function SuspensionActions() {
  const router = useRouter();
  const openContact = useContactDialog();
  const openLogout = useLogoutDialog();
  const actions = [
    { label: SUSPENSION_MESSAGES.inquiry, onClick: () => openContact(CONTACT_URL) },
    { label: SUSPENSION_MESSAGES.logout, onClick: openLogout },
    { label: SUSPENSION_MESSAGES.withdraw, onClick: () => router.push(WITHDRAWAL_PATH) },
  ];
  return (
    <div
      role="group"
      aria-label={SUSPENSION_MESSAGES.actionsLabel}
      className="gap-s4 pt-s4 pb-s4 flex items-center justify-center"
    >
      {actions.map(({ label, onClick }, index) => (
        <Fragment key={label}>
          {index > 0 ? <span aria-hidden="true" className="bg-border-secondary h-4 w-px" /> : null}
          <TextButton size="sm" className="text-text-quaternary" onClick={onClick}>
            {label}
          </TextButton>
        </Fragment>
      ))}
    </div>
  );
}

function DetailSection({ heading, children }: { heading: string; children: string }) {
  return (
    <div className="gap-s3 flex flex-col">
      <h2 className="typography-body-1-semi-bold text-text-primary">{heading}</h2>
      <p className="typography-body-3-regular text-text-tertiary">{children}</p>
    </div>
  );
}

/**
 * 회원 이용 제한 화면(기능명세서 1.6.1, Figma 13128:48987 기간제·13128:49651 영구)
 * 하단 탭·헤더·뒤로가기 없는 전체 화면. 내용이 길면 본문만 스크롤하고 하단 버튼은 고정
 * 제한 정보를 불러오는 동안은 덮개(1초 넘을 때)만 보임
 * 실패하면 다른 화면의 조회 실패와 같은 안내·다시 시도(`PageErrorContent`)를 본문에 두고 하단 버튼은 남김(실패가 이어져도 로그아웃·탈퇴로 나갈 수 있게)
 * 내용을 그린 뒤 다시 받기만 실패하면 내용을 그대로 둠
 */
export function SuspensionScreen() {
  const { data, isPending, isError, isFetching, refetch, releaseCheckFailed } = useMySuspension();
  // 제한이 풀렸다는데 세션 확인으로 옮겨지지 못한 경우도 실패와 같게(덮개에 갇히지 않게)
  const failed = isError || releaseCheckFailed;
  const view = data ? describeSuspension(data) : null;
  // 실패 화면을 보인 적이 있는지. 그 뒤 다시 받는 동안은 덮개 대신 실패 화면의 버튼을 그대로 둠(aria-busy, 초점 유지)
  // 받은 적 없는 query는 다시 받을 때 pending으로 돌아가 그대로 두면 버튼이 사라짐
  const [shownFailure, setShownFailure] = useState(false);
  // 불러오는 중이거나 제한이 풀려(null) 도착지로 옮겨지는 중
  const waiting = (isPending && !shownFailure) || (data === null && !failed);
  const showingFailure = !waiting && !view;
  if (showingFailure && !shownFailure) setShownFailure(true);

  return (
    <PageShell bottom={<SuspensionActions />}>
      <p role="status" className="sr-only">
        {waiting ? SUSPENSION_MESSAGES.loading : ''}
      </p>
      {waiting ? <PageLoading delayMs={LATE_OVERLAY_MS} /> : null}
      {!waiting && view ? <SuspensionContent view={view} focusHeading={shownFailure} /> : null}
      {showingFailure ? (
        <>
          {/* 보이는 제목이 없어 화면 이동 초점(RouteFocus)과 낭독용 제목만 둠 */}
          <h1 tabIndex={-1} className="sr-only">
            {SUSPENSION_MESSAGES.fallbackTitle}
          </h1>
          <PageErrorContent
            onRetry={() => {
              // 받는 중에 또 누르면 진행 중인 요청을 끊고 다시 보내지 않게(AuthGate와 같음)
              if (!isFetching) void refetch();
            }}
            retrying={isFetching}
          />
        </>
      ) : null}
    </PageShell>
  );
}

function SuspensionContent({
  view,
  focusHeading,
}: {
  view: SuspensionView;
  focusHeading: boolean;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // 실패 화면을 거쳐 내용이 나오면(다시 시도 성공) 초점을 내용 제목으로(누른 버튼이 사라져 초점이 갈 곳이 없음)
  useEffect(() => {
    if (focusHeading) headingRef.current?.focus({ preventScroll: true });
  }, [focusHeading]);
  return (
    // Figma: 상태 바 아래 12부터, 묶음 사이 28, 본문 좌우 16
    <div className="pt-s6 pb-s13 gap-s13 flex flex-col">
      <div className="px-padding-p8 gap-s6 flex flex-col items-start">
        {/* 금지 그래픽(Figma Graphic-03-inversed, 차단 화면과 같은 72×72 픽셀). 장식이라 낭독 제외 */}
        <Image src={blockedGraphic as StaticImageData} alt="" width={72} height={72} />
        <div className="gap-s6 flex flex-col break-keep">
          <div className="gap-s4 flex flex-col">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="typography-title-1-bold text-text-primary"
            >
              {view.title}
            </h1>
            <p className="typography-body-2-medium text-text-secondary">{view.description}</p>
          </div>
          <p className="typography-caption-1-medium text-text-quaternary">{view.startedLabel}</p>
        </div>
      </div>
      <div aria-hidden="true" className="bg-surface-secondary h-2 shrink-0" />
      <div className="px-padding-p8 gap-s13 flex flex-col break-keep">
        <div className="gap-s5 flex flex-col items-start">
          <DetailSection heading={SUSPENSION_MESSAGES.reasonHeading}>{view.reason}</DetailSection>
          {/* Figma는 여백 없는 밑줄 글자라 컴포넌트의 누름 여백(2px)만큼 바깥으로 당김 */}
          <TextButtonUnderline
            className="typography-body-3-regular text-text-secondary -m-padding-p1"
            renderLink={(state) => (
              <Link href={SERVICE_TERMS_PATH} className={state.className}>
                {state.children}
              </Link>
            )}
          >
            {SUSPENSION_MESSAGES.termsLink}
          </TextButtonUnderline>
        </div>
        <DetailSection heading={SUSPENSION_MESSAGES.periodHeading}>{view.period}</DetailSection>
        <DetailSection heading={SUSPENSION_MESSAGES.scopeHeading}>{view.scope}</DetailSection>
      </div>
    </div>
  );
}
