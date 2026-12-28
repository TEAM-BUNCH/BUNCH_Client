import { describe, expect, it } from 'vitest';
import { buildCsp, securityHeaders } from './securityHeaders.mjs';

const directive = (csp: string, name: string) =>
  csp.split('; ').find((part) => part.startsWith(`${name} `));

describe('랜딩 보안 헤더', () => {
  it('운영 빌드는 외부 출처로 Cloudflare 방문 통계만 허용하고 iframe 삽입을 막는다', () => {
    const csp = buildCsp({ NODE_ENV: 'production' });

    expect(directive(csp, 'script-src')).toBe(
      "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com",
    );
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self' https://cloudflareinsights.com");
    expect(directive(csp, 'frame-ancestors')).toBe("frame-ancestors 'none'");
    expect(directive(csp, 'img-src')).toBe("img-src 'self' data: blob:");
    expect(csp).not.toContain('unsafe-eval');
    expect(directive(csp, 'script-src')).not.toContain('blob:');
  });

  it('미리보기 빌드에 피드백 서버가 있으면 위젯 실행과 연결을 허용한다', () => {
    const csp = buildCsp({
      NODE_ENV: 'production',
      NEXT_PUBLIC_FEEDBACK_ENDPOINT: 'https://feedback.bunch.example/feedback',
    });

    expect(directive(csp, 'script-src')).toContain('blob:');
    expect(directive(csp, 'connect-src')).toContain('https://feedback.bunch.example');
    expect(directive(csp, 'img-src')).toBe(
      "img-src 'self' data: blob: https://feedback.bunch.example https://ppugwbuctotkjpdzmnjo.supabase.co/storage/v1/object/sign/feedback/landing/",
    );
    expect(directive(csp, 'connect-src')).not.toContain('supabase.co');
  });

  it('형식이 틀린 피드백 주소는 출처로 넣지 않는다', () => {
    const csp = buildCsp({ NEXT_PUBLIC_FEEDBACK_ENDPOINT: 'not-a-url' });
    expect(csp).not.toContain('supabase.co');

    expect(directive(csp, 'script-src')).not.toContain('blob:');
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self' https://cloudflareinsights.com");
  });

  it('개발 서버에서만 eval을 허용한다', () => {
    expect(directive(buildCsp({ NODE_ENV: 'development' }), 'script-src')).toContain(
      "'unsafe-eval'",
    );
  });

  it('모든 응답에 붙일 헤더 이름을 돌려준다', () => {
    expect(securityHeaders({}).map(({ key }) => key)).toEqual([
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'Content-Security-Policy',
    ]);
  });
});
