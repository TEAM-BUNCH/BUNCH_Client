// @ts-check
// 랜딩의 모든 응답에 붙이는 보안 헤더(next.config.mjs headers, #921). 기준은 web의 securityHeaders.mjs
// 외부 출처는 Cloudflare 방문 통계와, 미리보기 빌드의 피드백 위젯(docs/workflows/admin-feedback.md)뿐

/** @param {string | undefined} raw */
const originOf = (raw) => {
  try {
    return raw ? new URL(raw).origin : undefined;
  } catch {
    return undefined;
  }
};

// Cloudflare Web Analytics(프록시가 페이지에 넣는 수집 스크립트): 스크립트를 받는 곳과 보내는 곳
const CLOUDFLARE_ANALYTICS_SCRIPT = 'https://static.cloudflareinsights.com';
const CLOUDFLARE_ANALYTICS_BEACON = 'https://cloudflareinsights.com';

// 피드백 본문과 댓글에 첨부한 사진의 서명 주소
const FEEDBACK_IMAGES =
  'https://ppugwbuctotkjpdzmnjo.supabase.co/storage/v1/object/sign/feedback/landing/';

/** @param {Record<string, string | undefined>} env */
export const buildCsp = (env) => {
  const feedback = originOf(env.NEXT_PUBLIC_FEEDBACK_ENDPOINT);
  // Next 인라인 스크립트(하이드레이션 데이터)는 nonce 없이 'unsafe-inline'. nonce를 쓰면 정적 페이지가 동적 렌더가 됨
  const scriptSrc = ["'self'", "'unsafe-inline'", CLOUDFLARE_ANALYTICS_SCRIPT];
  // 피드백 위젯은 서버에서 받은 코드를 blob 주소로 실행
  const imgSrc = ["'self'", 'data:', 'blob:'];
  if (feedback) {
    scriptSrc.push('blob:');
    imgSrc.push(feedback, FEEDBACK_IMAGES);
  }
  if (env.NODE_ENV === 'development') scriptSrc.push("'unsafe-eval'");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    // 장면 움직임이 style 속성을 직접 씀
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSrc.join(' ')}`,
    "font-src 'self'",
    "media-src 'self'",
    `connect-src ${["'self'", CLOUDFLARE_ANALYTICS_BEACON, feedback].filter(Boolean).join(' ')}`,
    "worker-src 'self' blob:",
    "frame-src 'none'",
    // 다른 사이트의 iframe 삽입 차단
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
};

/** @param {Record<string, string | undefined>} env */
export const securityHeaders = (env) => [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // 쓰지 않는 기기 권한 차단
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
  { key: 'Content-Security-Policy', value: buildCsp(env) },
];
