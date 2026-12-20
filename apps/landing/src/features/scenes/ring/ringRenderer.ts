import {
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from 'three';
import { watchContextLoss } from '../lib/contextLoss';
import { createPhotoTextures } from '../lib/photoTextures';
import { PANEL_STEP, RING, RING_CANVAS_HEIGHT, RING_PANELS } from './ringLayout';

const MAX_PIXEL_RATIO = 2;
// 곡면으로 보이도록 사진 한 장을 세로로 나누는 칸 수
const PANEL_SLICES = 24;
const { radius, perspective, panelAngle, panelHeight, panelRadius } = RING;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
// 원통에 감긴 사진을 편 길이. 모서리가 찌그러지지 않게 계산하는 기준
const PANEL_LENGTH = radius * toRadians(panelAngle);

// 평면을 원통에 감아 붙임. 정면 사진의 가운데가 깊이 0
const VERTEX_SHADER = `
uniform float angle;
varying vec2 at;

void main() {
  at = vec2(position.x + 0.5, 0.5 - position.y);
  float turned = angle + position.x * ${toRadians(panelAngle).toFixed(5)};
  vec3 point = vec3(
    sin(turned) * ${radius.toFixed(1)},
    position.y * ${panelHeight.toFixed(1)},
    (cos(turned) - 1.0) * ${radius.toFixed(1)}
  );
  gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.0);
}`;

const FRAGMENT_SHADER = `
uniform sampler2D photo;
varying vec2 at;

void main() {
  vec2 size = vec2(${PANEL_LENGTH.toFixed(1)}, ${panelHeight.toFixed(1)});
  vec2 corner = abs(at * size - size * 0.5) - (size * 0.5 - ${panelRadius.toFixed(1)});
  float edge = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - ${panelRadius.toFixed(1)};
  float inside = clamp(0.5 - edge / max(fwidth(edge), 0.0001), 0.0, 1.0);
  gl_FragColor = vec4(texture2D(photo, at).rgb * inside, inside);
}`;

/**
 * 사진이 붙은 원통을 WebGL로 그림. WebGL을 쓸 수 없으면 예외 발생.
 * 쓰는 중에 GPU 연결이 끊기거나 돌아오면 `onLostChange`로 알림
 */
export function createRingRenderer(
  canvas: HTMLCanvasElement,
  onLostChange: (isLost: boolean) => void,
) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new Scene();
  const fieldOfView = (Math.atan(RING_CANVAS_HEIGHT / 2 / perspective) * 360) / Math.PI;
  const camera = new PerspectiveCamera(fieldOfView, 1, 100, perspective + radius * 2);
  camera.position.z = perspective;
  const geometry = new PlaneGeometry(1, 1, PANEL_SLICES, 1);
  let lastAngle: number | undefined;

  const redraw = () => {
    if (lastAngle !== undefined) render(lastAngle);
  };
  // 같은 사진은 한 번만 받음
  const sources = [...new Set(RING_PANELS.map(({ photo }) => photo))];
  const photos = createPhotoTextures(
    renderer,
    sources.map(({ src }) => src),
    redraw,
  );
  const panels = RING_PANELS.flatMap(({ position, photo }) => {
    const texture = photos.textures[sources.indexOf(photo)];
    if (!texture) return [];
    const angle = { value: 0 };
    const material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: { photo: texture, angle },
      transparent: true,
      premultipliedAlpha: true,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return [{ mesh, texture, angle, position }];
  });

  const render = (angle: number) => {
    panels.forEach((panel) => {
      panel.angle.value = toRadians(panel.position * PANEL_STEP - angle);
      panel.mesh.visible = panel.texture.value !== null;
    });
    renderer.render(scene, camera);
    lastAngle = angle;
  };

  const unwatch = watchContextLoss(canvas, { redraw, onLostChange });
  photos.load(renderer.compileAsync(scene, camera));

  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    // 크기를 바꾸면 캔버스가 지워지므로 바로 다시 그림
    redraw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    draw(angle: number) {
      if (angle !== lastAngle) render(angle);
    },
    dispose() {
      unwatch();
      observer.disconnect();
      photos.dispose();
      panels.forEach(({ mesh }) => mesh.material.dispose());
      geometry.dispose();
      renderer.dispose();
    },
  };
}

export type RingRenderer = ReturnType<typeof createRingRenderer>;
