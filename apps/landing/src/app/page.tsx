import { LandingHeader } from '@/features/header/LandingHeader';
import { SceneStage } from '@/features/scenes/SceneStage';

export default function LandingPage() {
  return (
    <>
      <LandingHeader />
      <main>
        <SceneStage />
      </main>
    </>
  );
}
