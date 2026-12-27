import type { MouseEvent } from 'react';
import Image from 'next/image';
import { Wordmark } from '@/components/Wordmark';
import {
  CONTACT_EMAIL,
  FOOTER_LINKS,
  GMAIL_COMPOSE_URL,
  INSTAGRAM_URL,
  MAIL_URL,
} from '@/constants/footerLinks';

const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' } as const;
// 테두리 색은 늘 흰색으로 둬서, 색 전환이 있는 버튼에서도 포커스 테두리가 어두운 색에서 시작하지 않음
const FOCUS = 'outline-white focus-visible:outline-2 focus-visible:outline-offset-2';
const SOCIAL_BUTTON = `desktop:size-40 desktop:border-primitive-gray-400 border-primitive-gray-700 flex size-36 items-center justify-center rounded-full border transition-colors duration-200 ease-out desktop:hover:border-primitive-gray-200 desktop:hover:bg-primitive-white-alpha-5 ${FOCUS}`;
const SOCIAL_ICON = 'desktop:size-20 size-18';
const TEXT = 'typography-caption-3-regular desktop:text-primitive-gray-300 text-primitive-gray-500';

/** 마우스로 보는 PC는 Gmail 웹 작성 화면, 그 밖에는 기기의 메일 앱 */
function openMail(event: MouseEvent<HTMLAnchorElement>) {
  if (!window.matchMedia('(pointer: fine)').matches) return;
  event.preventDefault();
  window.open(GMAIL_COMPOSE_URL, '_blank', 'noopener,noreferrer');
}

/**
 * 10 CTA 맨 아래 푸터(시안 11). 모바일은 링크 아래 저작권, PC는 저작권 왼쪽·링크 오른쪽.
 * 주소창이 펼쳐진 화면(svh) 아래 끝에 붙여 주소창이 접혀도 가리지 않음. PC 위 선은 무대보다 넓은 창에서도 화면 끝까지
 * PC 아래 여백 64.5 = 시안 56 + (무대 900 − 시안 883) / 2
 */
export function CtaFooter({ className }: { className: string }) {
  return (
    <footer
      data-cta="footer"
      className={`desktop:gap-28 desktop:px-120 desktop:before:absolute desktop:before:-top-px desktop:before:left-[calc(50%-50vw)] desktop:before:w-screen desktop:before:border-t desktop:before:border-primitive-gray-800 desktop:pb-64.5 absolute inset-x-0 bottom-[calc(50%-50svh)] flex flex-col gap-16 px-20 pb-28 ${className}`}
    >
      <div className="flex items-center justify-between">
        <Wordmark aria-hidden="true" className="desktop:w-92 h-auto w-76 text-white" />
        <ul className="desktop:gap-10 flex gap-8">
          <li>
            <a href={MAIL_URL} onClick={openMail} className={SOCIAL_BUTTON}>
              <Image src="/icons/gmail.svg" alt="" width={20} height={20} className={SOCIAL_ICON} />
              <span className="sr-only">이메일 {CONTACT_EMAIL}로 메일 쓰기 (작성 화면 열림)</span>
            </a>
          </li>
          <li>
            <a href={INSTAGRAM_URL} {...NEW_TAB} className={SOCIAL_BUTTON}>
              <Image
                src="/icons/instagram.svg"
                alt=""
                width={20}
                height={20}
                className={SOCIAL_ICON}
              />
              <span className="sr-only">인스타그램 @bunchteam (새 창)</span>
            </a>
          </li>
        </ul>
      </div>
      <div className="desktop:flex-row-reverse desktop:items-center desktop:justify-between flex flex-col gap-8">
        <ul className="desktop:gap-24 flex gap-16">
          {FOOTER_LINKS.map(({ label, href }) => (
            <li key={href}>
              <a href={href} {...NEW_TAB} className={`${TEXT} block whitespace-nowrap ${FOCUS}`}>
                {label}
                <span className="sr-only"> (새 창)</span>
              </a>
            </li>
          ))}
        </ul>
        <p className={TEXT}>© 2026 BUNCH. All rights reserved.</p>
      </div>
    </footer>
  );
}
