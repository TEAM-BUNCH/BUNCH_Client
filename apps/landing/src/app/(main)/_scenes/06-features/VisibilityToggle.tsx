/**
 * 노브가 공개로 갔다가 비공개로 돌아오는 그림.
 * 노브의 자리와 폭이 함께 바뀌므로 흰 면을 칸 모양으로 잘라 옮김
 */
export function VisibilityToggle() {
  return (
    <div className="bg-primitive-gray-700 typography-caption-2-regular desktop:typography-label-2-medium desktop:top-273 desktop:left-243 desktop:h-58 desktop:w-189 desktop:[--pad:--spacing(6)] desktop:[--public:--spacing(78)] desktop:[--private:--spacing(93)] absolute top-148 left-155 h-44 w-160 rounded-full text-center [--pad:--spacing(4)] [--private:--spacing(74)] [--public:--spacing(74)]">
      <div className="bg-surface-primary play:animate-knob absolute inset-0 [--knob-private:inset(var(--pad)_var(--pad)_var(--pad)_calc(2*var(--pad)+var(--public))_round_999px)] [--knob-public:inset(var(--pad)_calc(2*var(--pad)+var(--private))_var(--pad)_var(--pad)_round_999px)] [clip-path:var(--knob-private)]" />
      <div className="absolute inset-(--pad) flex items-center gap-(--pad)">
        <span className="play:animate-knob-text w-(--public) text-(--rest) [--moved:var(--color-primitive-gray-700)] [--rest:var(--color-primitive-gray-400)]">
          공개
        </span>
        <span className="play:animate-knob-text w-(--private) text-(--rest) [--moved:var(--color-primitive-gray-400)] [--rest:var(--color-primitive-gray-700)]">
          비공개
        </span>
      </div>
    </div>
  );
}
