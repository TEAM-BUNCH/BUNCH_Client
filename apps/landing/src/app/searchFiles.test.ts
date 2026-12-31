import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTACT_EMAIL, INSTAGRAM_URL } from '@/constants/footerLinks';
import { APP_STORE_URL } from '@/constants/headerLinks';
import { SITE_NAME_FULL, SITE_ORIGIN } from '@/constants/site';
import { STRUCTURED_DATA } from '@/constants/structuredData';
import { metadata } from './layout';

const PUBLIC_DIR = resolve(import.meta.dirname, '../../public');
const WORKFLOW = resolve(import.meta.dirname, '../../../../.github/workflows/landing-deploy.yml');

const read = (...path: string[]) => readFileSync(resolve(...path), 'utf8');

describe('검색 엔진용 정적 파일', () => {
  it('IndexNow 키 파일은 이름과 내용이 같고 배포 workflow가 같은 값을 보낸다', () => {
    const keyFiles = readdirSync(PUBLIC_DIR).filter((name) => /^[0-9a-f]{32}\.txt$/.test(name));
    expect(keyFiles).toHaveLength(1);

    const key = keyFiles[0]!.replace('.txt', '');
    expect(read(PUBLIC_DIR, `${key}.txt`)).toBe(key);
    expect(read(WORKFLOW)).toContain(`INDEXNOW_FILE: ${key}.txt`);
  });

  it('llms.txt의 주소와 연락처는 화면과 같다', () => {
    const llms = read(PUBLIC_DIR, 'llms.txt');

    [`${SITE_ORIGIN}/`, APP_STORE_URL, INSTAGRAM_URL, CONTACT_EMAIL].forEach((value) =>
      expect(llms).toContain(value),
    );
    expect(llms.split('\n')[0]).toBe(`# ${SITE_NAME_FULL}`);
  });

  it('공유 정보와 구조화 데이터는 사이트 이름을 한 표기로 쓰고 App Store는 앱 설치 주소에만 둔다', () => {
    const nodes = STRUCTURED_DATA['@graph'];
    const organization = nodes.find((node) => node['@type'] === 'Organization');
    const app = nodes.find((node) => node['@type'] === 'MobileApplication');

    expect(SITE_NAME_FULL).toBe('번치 (BUNCH)');
    nodes.forEach((node) => expect(node.name).toBe(SITE_NAME_FULL));
    expect(metadata.openGraph?.siteName).toBe(SITE_NAME_FULL);
    expect(organization && 'sameAs' in organization && organization.sameAs).toEqual([
      INSTAGRAM_URL,
    ]);
    expect(app && 'installUrl' in app && app.installUrl).toBe(APP_STORE_URL);
  });
});
