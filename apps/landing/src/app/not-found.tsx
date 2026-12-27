import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: '페이지를 찾을 수 없어요',
  robots: { index: false },
  alternates: { canonical: null },
};

/** 없는 주소의 404. 문구는 web의 404와 같음 */
export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="typography-title-1-bold">페이지를 찾을 수 없어요</h1>
      <p className="typography-body-2-regular text-primitive-gray-400 break-keep">
        주소가 바뀌었거나 더 이상 볼 수 없는 화면이에요.
      </p>
      {/* 보이는 글자는 그대로 두고 누르는 영역만 사방 12px 넓혀 44px 이상 */}
      <Link
        href="/"
        className="typography-body-2-regular relative mt-3 underline underline-offset-4 after:absolute after:-inset-3 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      >
        첫 화면으로 가기
      </Link>
    </main>
  );
}
