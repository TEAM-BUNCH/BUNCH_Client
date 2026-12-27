import { securityHeaders } from './src/lib/securityHeaders.mjs';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactCompiler: true,
  // CI는 앞 단계(tsc)에서 타입 검사를 하므로 빌드 안의 검사를 건너뜀. 배포 빌드는 이 값이 없어 그대로 검사(결정 036)
  typescript: { ignoreBuildErrors: process.env.NEXT_SKIP_TYPECHECK === 'true' },
  // next dev가 AGENTS.md에 넣는 안내 블록 끄기(저장소 agent 문서는 docs/·AGENTS.md 라우팅이 정본)
  agentRules: false,
  headers: async () => [
    // 보안 헤더는 모든 응답에(src/lib/securityHeaders.mjs)
    { source: '/:path*', headers: securityHeaders(process.env) },
    // public/의 영상 프레임·아이콘은 이름에 해시가 없어(같은 이름으로 교체) 하루만 캐시하고 그 뒤 일주일은 받아 둔 것을 쓰며 뒤에서 확인(web과 같은 기준)
    ...['/video/:path*', '/icons/:path*'].map((source) => ({
      source,
      headers: [
        { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
      ],
    })),
  ],
};

export default nextConfig;
