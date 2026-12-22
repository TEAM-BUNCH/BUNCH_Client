import { LandingHeader } from '@/components/LandingHeader';
import { Stage } from './_scenes/stage/Stage';

export default function LandingPage() {
  return (
    <>
      <LandingHeader />
      <main>
        <Stage />
      </main>
    </>
  );
}
