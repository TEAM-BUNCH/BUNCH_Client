import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { FeedbackWidget } from '@app/feedback-widget';
import { spoqaHanSansNeo } from './fonts/spoqaHanSansNeo';
import './globals.css';

export const metadata: Metadata = {
  title: 'BUNCH',
  description: '함께한 순간이 모이는 곳',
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
