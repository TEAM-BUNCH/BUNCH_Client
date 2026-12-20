type ContextLossHandlers = {
  redraw: () => void;
  /** 끊기면 `true`, 돌아와 다시 그린 뒤 `false` */
  onLostChange: (isLost: boolean) => void;
};

/**
 * 다른 앱에 다녀오는 등으로 GPU 연결이 끊기거나 돌아오는 것을 살핌. 살피기를 그만두는 함수를 반환.
 * 끊기면 캔버스가 비고, 돌아온 뒤에도 다시 그려야 보임
 */
export function watchContextLoss(
  canvas: HTMLCanvasElement,
  { redraw, onLostChange }: ContextLossHandlers,
) {
  const handleLost = () => onLostChange(true);
  const handleRestored = () => {
    redraw();
    onLostChange(false);
  };
  canvas.addEventListener('webglcontextlost', handleLost);
  canvas.addEventListener('webglcontextrestored', handleRestored);

  return () => {
    canvas.removeEventListener('webglcontextlost', handleLost);
    canvas.removeEventListener('webglcontextrestored', handleRestored);
  };
}
