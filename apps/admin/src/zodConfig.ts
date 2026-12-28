import { z } from 'zod';

// zod의 파서 컴파일(new Function) 시험이 CSP 위반으로 보고되지 않게 끔(web instrumentation-client.ts와 같음)
z.config({ jitless: true });
