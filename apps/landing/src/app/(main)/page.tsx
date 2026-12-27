import { LandingHeader } from '@/components/LandingHeader';
import { STRUCTURED_DATA } from '@/constants/structuredData';
import { Stage } from './_scenes/stage/Stage';

export default function LandingPage() {
  return (
    <>
      {/* 고정 값만 담아 외부 입력이 섞이지 않음 */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />
      <LandingHeader />
      <main>
        <Stage />
      </main>
    </>
  );
}
