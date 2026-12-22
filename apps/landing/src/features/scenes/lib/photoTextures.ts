import { ImageBitmapLoader, Texture, type WebGLRenderer } from 'three';

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** 사진을 받아 GPU에 올림. `textures`는 사진 순서대로 셰이더에 넘길 값이고, 도착하기 전에는 `null` */
export function createPhotoTextures(
  renderer: WebGLRenderer,
  sources: string[],
  onUpload: () => void,
) {
  // 압축을 풀 때 화면이 멈추지 않게 메인 스레드 밖에서 처리
  const loader = new ImageBitmapLoader();
  loader.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const textures = sources.map((): { value: Texture | null } => ({ value: null }));
  let isDisposed = false;

  const upload = async (bitmap: ImageBitmap, texture: (typeof textures)[number]) => {
    await nextFrame();
    if (isDisposed) {
      bitmap.close();
      return;
    }
    const loaded = new Texture(bitmap);
    loaded.flipY = false;
    loaded.needsUpdate = true;
    renderer.initTexture(loaded);
    texture.value = loaded;
    onUpload();
  };

  return {
    textures,
    /** 한 프레임에 여러 장을 올리면 끊기므로, 받는 것은 동시에 하고 `ready` 뒤에 도착한 순서대로 한 장씩 올림 */
    load(ready: Promise<unknown>) {
      let uploads = ready;
      sources.forEach((source, index) => {
        const texture = textures[index];
        if (!texture) return;
        loader.loadAsync(source).then(
          (bitmap) => {
            uploads = uploads.then(() => upload(bitmap, texture));
          },
          // 받지 못한 사진의 자리만 비움
          () => undefined,
        );
      });
    },
    dispose() {
      isDisposed = true;
      textures.forEach(({ value }) => {
        value?.dispose();
        // three.js가 닫지 않아 압축을 푼 사진이 메모리에 남음
        if (value?.image instanceof ImageBitmap) value.image.close();
      });
    },
  };
}
