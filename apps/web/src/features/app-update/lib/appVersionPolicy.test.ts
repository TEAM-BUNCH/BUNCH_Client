import { describe, expect, it } from 'vitest';
import { isUpdateAvailable, isUpdateRequired, LATEST_APP_VERSION } from './appVersionPolicy';

const minimum = { version: '1.2.0', build: '3' };

describe('isUpdateRequired', () => {
  it('최소 버전보다 낮으면 업데이트, 같거나 높으면 통과한다', () => {
    expect(isUpdateRequired({ version: '1.1.9', build: '99' }, minimum)).toBe(true);
    expect(isUpdateRequired({ version: '1.2.1', build: '1' }, minimum)).toBe(false);
    expect(isUpdateRequired({ version: '2.0', build: '1' }, minimum)).toBe(false);
  });

  it('같은 버전이면 빌드 번호를 숫자로 비교한다', () => {
    expect(isUpdateRequired({ version: '1.2.0', build: '2' }, minimum)).toBe(true);
    expect(isUpdateRequired({ version: '1.2', build: '3' }, minimum)).toBe(false);
    expect(isUpdateRequired({ version: '1.2.0', build: '10' }, minimum)).toBe(false);
  });

  it('이전 쉘은 마지막 이전 쉘(1.1.1 빌드 1)로 보고 비교한다', () => {
    expect(isUpdateRequired('legacy', { version: '1.1.1', build: '1' })).toBe(false);
    expect(isUpdateRequired('legacy', { version: '1.1.1', build: '2' })).toBe(true);
    expect(isUpdateRequired('legacy', minimum)).toBe(true);
  });

  it('지금 정책은 1.2.6 미만(이전 쉘 포함)을 막고 1.2.6부터는 막지 않는다(#751)', () => {
    expect(isUpdateRequired({ version: '1.2.5', build: '9' })).toBe(true);
    expect(isUpdateRequired({ version: '1.2.5', build: '99' })).toBe(true);
    expect(isUpdateRequired('legacy')).toBe(true);
    expect(isUpdateRequired({ version: '1.2.6', build: '0' })).toBe(false);
    expect(isUpdateRequired({ version: '1.2.6', build: '1' })).toBe(false);
    expect(isUpdateRequired({ version: '1.3.0', build: '1' })).toBe(false);
  });
});

describe('isUpdateAvailable', () => {
  it('최신 버전보다 낮으면 안내하고, 빌드 번호와 관계없이 같거나 높으면 안내하지 않는다', () => {
    expect(isUpdateAvailable({ version: '1.2.6', build: '99' }, '1.3.0')).toBe(true);
    expect(isUpdateAvailable({ version: '1.3', build: '1' }, '1.3.0')).toBe(false);
    expect(isUpdateAvailable({ version: '1.3.1', build: '1' }, '1.3.0')).toBe(false);
    expect(isUpdateAvailable('legacy', '1.3.0')).toBe(true);
  });

  it('지금 정책은 1.2.6에 막지 않고 안내만 하고 1.3.0에는 안내하지 않는다', () => {
    const previous = { version: '1.2.6', build: '1' };
    expect(isUpdateRequired(previous)).toBe(false);
    expect(isUpdateAvailable(previous, LATEST_APP_VERSION)).toBe(true);
    expect(isUpdateAvailable({ version: '1.3.0', build: '3' }, LATEST_APP_VERSION)).toBe(false);
  });
});
