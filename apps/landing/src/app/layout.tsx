import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { FeedbackWidget } from '@app/feedback-widget';
import {
  IS_INDEXABLE,
  SITE_DESCRIPTION,
  SITE_NAME_FULL,
  SITE_OG_IMAGE,
  SITE_ORIGIN,
  SITE_TITLE,
} from '@/constants/site';
import { spoqaHanSansNeo } from './fonts/spoqaHanSansNeo';
import './globals.css';

export const metadata: Metadata = {
  // 상대 경로 공유 이미지·canonical을 운영 주소로 바꾸는 기준. 없으면 Actions 빌드에서 localhost가 됨
  metadataBase: new URL(SITE_ORIGIN),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME_FULL,
    locale: 'ko_KR',
    url: '/',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SITE_OG_IMAGE],
  },
  twitter: { card: 'summary_large_image', images: [SITE_OG_IMAGE.url] },
  // 탭 아이콘. /favicon.ico는 app/favicon.ico 파일로 따로 붙음. 그림은 web과 같은 앱 아이콘
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  // 검색 등록 확인 태그(값은 운영 배포 환경 변수, 없으면 넣지 않음)
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION && { google: process.env.GOOGLE_SITE_VERIFICATION }),
    ...(process.env.NAVER_SITE_VERIFICATION && {
      other: { 'naver-site-verification': process.env.NAVER_SITE_VERIFICATION },
    }),
  },
  ...(!IS_INDEXABLE && { robots: { index: false, follow: false } }),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body
        className={`${spoqaHanSansNeo.className} bg-surface-inversed-strong text-text-inversed scheme-dark`}
      >
        {children}
        {/* 팀원 피드백(docs/workflows/admin-feedback.md). 주소는 미리보기 빌드에만 있음 */}
        <FeedbackWidget endpoint={process.env.NEXT_PUBLIC_FEEDBACK_ENDPOINT} />
      </body>
    </html>
  );
}
