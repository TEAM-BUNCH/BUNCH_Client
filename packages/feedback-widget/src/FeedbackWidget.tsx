'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { JoinForm } from './JoinForm';
import {
  clearFeedbackSession,
  FeedbackSessionExpiredError,
  loadFeedbackWidget,
  readFeedbackSession,
  saveFeedbackSession,
} from './loader';

// 팀원 화면 피드백(docs/workflows/admin-feedback.md). 위젯 코드는 피드백 서버가 참여한 팀원에게만 내려줌
// 앱마다 토큰이 달라(랜딩은 디자인 시스템 토큰 없음, 결정 042) 지금 어드민 폼 값을 고정 값으로 씀. 글꼴은 페이지를 따름

const text = {
  join: '피드백 참여',
  open: '피드백 열기',
  loading: '피드백 불러오는 중',
  loadFailed: '피드백 위젯을 불러오지 못했어요.',
} as const;

// 위젯 밖 버튼(참여·열기·로딩)을 위젯 시작 버튼과 같은 자리·모양으로 그림. 위젯이 뜰 때 튀지 않게 값도 맞춤(bunch-team-tools widget/src/styles.ts의 .launcher·.fab)
const FAB_CLASS =
  'fixed right-4 bottom-[calc(1rem+var(--feedback-widget-bottom-offset,0px))] z-50 size-14 cursor-pointer rounded-[22px_22px_22px_7px] bg-[#454edf] text-white shadow-[0_1px_2px_rgba(17,24,39,0.16),0_8px_20px_-6px_rgba(17,24,39,0.34)] transition-[scale,background-color] duration-160 hover:bg-[#3e46c9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5a63f4] enabled:active:scale-94 disabled:cursor-default disabled:opacity-60 disabled:hover:bg-[#454edf] forced-colors:border min-[641px]:right-6 min-[641px]:bottom-[calc(1.5rem+var(--feedback-widget-bottom-offset,0px))]';

const ALERT_CLASS =
  'fixed right-4 bottom-[calc(5.25rem+var(--feedback-widget-bottom-offset,0px))] z-50 max-w-72 rounded-lg bg-[rgba(20,20,23,0.95)] px-3 py-2 text-[13px] leading-5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.24)] min-[641px]:right-6 min-[641px]:bottom-[calc(5.75rem+var(--feedback-widget-bottom-offset,0px))]';

// 위젯 시작 버튼의 눈(bunch-team-tools widget/src/Eyes.tsx의 쉬는 자세)
function WidgetEyes() {
  return (
    <svg viewBox="0 0 56 56" aria-hidden="true" className="size-full fill-current">
      <circle cx="17.5" cy="28.5" r="4.6" />
      <circle cx="38.5" cy="28.5" r="4.6" />
    </svg>
  );
}

/** 위젯 버튼(외부 위젯의 FAB 표시 속성)으로 초점. 위젯이 늦게 그려도 생길 때까지 2초 기다림 */
function focusWidgetButton() {
  const find = () => document.querySelector<HTMLElement>('[data-bunch-feedback-fab]');
  const fab = find();
  if (fab) return fab.focus();
  const observer = new MutationObserver(() => {
    const found = find();
    if (!found) return;
    observer.disconnect();
    found.focus();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => observer.disconnect(), 2000);
}

const subscribeNothing = () => () => {};

/** endpoint(피드백 서버 `…/feedback`)가 없는 빌드는 아무것도 그리지 않음 */
export function FeedbackWidget({ endpoint }: { endpoint: string | undefined }) {
  // 참여는 브라우저 저장소에 있어 서버 렌더(랜딩)에서는 그리지 않고 브라우저에서만 그림(hydration 불일치 방지)
  const inBrowser = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  if (!endpoint || !inBrowser) return null;
  return <FeedbackLoader endpoint={endpoint} />;
}

function FeedbackLoader({ endpoint }: { endpoint: string }) {
  const [session, setSession] = useState(readFeedbackSession);
  // 참여한 브라우저는 들어오자마자 위젯을 띄움
  const [view, setView] = useState<'button' | 'form' | 'open'>(() => (session ? 'open' : 'button'));
  const [mounted, setMounted] = useState(false);
  // 앱마다 토스트가 달라(랜딩은 없음) 버튼 위 문구로 알림. 다시 누르면 지움
  const [loadFailed, setLoadFailed] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // 사용자가 직접 열고 닫은 때만 초점을 옮김(들어오자마자 자동으로 열릴 때는 초점을 뺏지 않음)
  const userAction = useRef(false);

  const showButton = () => setView('button');
  const leave = () => {
    clearFeedbackSession();
    setSession(null);
    setView('button');
  };
  const byUser = (action: () => void) => () => {
    userAction.current = true;
    action();
  };

  useEffect(() => {
    if (view === 'button' && userAction.current) {
      userAction.current = false;
      buttonRef.current?.focus();
    }
  }, [view]);

  useEffect(() => {
    if (view !== 'open' || !session) return;
    let cancelled = false;
    let unmount: (() => void) | undefined;
    loadFeedbackWidget(endpoint, session)
      .then((mount) => {
        if (cancelled) return;
        unmount = mount({
          endpoint,
          session,
          onClose: (reason) => byUser(reason === 'logout' ? leave : showButton)(),
        });
        setMounted(true);
        if (userAction.current) {
          userAction.current = false;
          focusWidgetButton();
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof FeedbackSessionExpiredError) return leave();
        setLoadFailed(true);
        setView('button');
      });
    return () => {
      cancelled = true;
      unmount?.();
      setMounted(false);
    };
  }, [view, session, endpoint]);

  return (
    <>
      {/* 항상 두고 문구만 바꿔 낭독 */}
      <p role="alert" className={loadFailed && view === 'button' ? ALERT_CLASS : 'sr-only'}>
        {loadFailed && view === 'button' ? text.loadFailed : ''}
      </p>
      {/* 항상 두고 문구만 바꿔 낭독(받는 중) */}
      <p role="status" className="sr-only">
        {view === 'open' && !mounted ? text.loading : ''}
      </p>
      {view === 'open' ? (
        mounted ? null : (
          // 낭독은 위 status가 맡아 버튼은 숨김(같은 문구 두 번 방지)
          <button type="button" className={FAB_CLASS} disabled aria-hidden>
            <WidgetEyes />
          </button>
        )
      ) : view === 'form' ? (
        <JoinForm
          endpoint={endpoint}
          onCancel={byUser(showButton)}
          onJoined={(joined) => {
            saveFeedbackSession(joined);
            setSession(joined);
            userAction.current = true;
            setView('open');
          }}
        />
      ) : (
        <button
          ref={buttonRef}
          type="button"
          className={FAB_CLASS}
          aria-label={session ? text.open : text.join}
          title={session ? text.open : text.join}
          onClick={byUser(() => {
            setLoadFailed(false);
            setView(session ? 'open' : 'form');
          })}
        >
          <WidgetEyes />
        </button>
      )}
    </>
  );
}
