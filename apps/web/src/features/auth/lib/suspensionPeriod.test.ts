import { describe, expect, it } from 'vitest';
import { describeSuspension } from './suspensionPeriod';

describe('describeSuspension', () => {
  // 서버 예시: 12/1 14:00 KST에 30일 제한 → endsAt은 30일째 23:59:59 KST(UTC Z)
  const figmaExample = {
    type: 'TEMPORARY',
    reason: 'OTHER',
    startedAt: '2026-12-01T05:00:00Z',
    endsAt: '2026-12-30T14:59:59Z',
  } as const;

  it('기간제는 시작일을 1일째로 센 기간과 종료일 다음 날 00:00을 보여 준다(Figma 예시)', () => {
    expect(describeSuspension(figmaExample)).toEqual({
      title: '서비스 이용이 제한되었어요',
      description: '2026년 12월 31일 00:00부터 다시 이용할 수 있어요.',
      startedLabel: '2026.12.01 이용 제한',
      reason: '운영정책을 위반하는 댓글을 작성했어요.',
      period: '30일 (2026.12.01 - 2026.12.30 23:59)',
      scope:
        '번치의 모든 기록 및 활동 기능을 이용할 수 없어요. 제한이 해제되면 기존 기록과 함께 서비스를 다시 이용할 수 있어요.',
    });
  });

  it('날짜는 기기 시간대가 아닌 서울 날짜로 센다(UTC 전날 밤 = 서울 다음 날 새벽)', () => {
    const view = describeSuspension({
      ...figmaExample,
      startedAt: '2026-11-30T16:30:00Z',
      endsAt: '2026-12-07T14:59:59Z',
    });
    expect(view.startedLabel).toBe('2026.12.01 이용 제한');
    expect(view.period).toBe('7일 (2026.12.01 - 2026.12.07 23:59)');
    expect(view.description).toBe('2026년 12월 8일 00:00부터 다시 이용할 수 있어요.');
  });

  it('하루 제한은 1일이고, 다시 이용할 수 있는 날이 해를 넘기면 다음 해로 쓴다', () => {
    const view = describeSuspension({
      ...figmaExample,
      startedAt: '2026-12-31T01:00:00Z',
      endsAt: '2026-12-31T14:59:59Z',
    });
    expect(view.period).toBe('1일 (2026.12.31 - 2026.12.31 23:59)');
    expect(view.description).toBe('2027년 1월 1일 00:00부터 다시 이용할 수 있어요.');
  });

  it('영구는 기간 「영구」와 영구 문구를 보여 준다', () => {
    expect(
      describeSuspension({
        type: 'PERMANENT',
        reason: 'SPAM',
        startedAt: '2026-12-01T05:00:00Z',
        endsAt: null,
      }),
    ).toEqual({
      title: '서비스 이용이 영구 제한되었어요',
      description: '운영정책 위반으로 더 이상 번치를 이용할 수 없어요.',
      startedLabel: '2026.12.01 이용 제한',
      reason: '스팸성 댓글을 반복적으로 작성했어요.',
      period: '영구',
      scope: '번치, 번들, 사진함 등 서비스 내 모든 기록 및 활동 기능을 이용할 수 없어요.',
    });
  });

  it.each([
    ['SPAM', '스팸성 댓글을 반복적으로 작성했어요.'],
    ['INAPPROPRIATE', '음란하거나 부적절한 댓글을 작성했어요.'],
    ['HARASSMENT', '다른 사람을 괴롭히거나 욕설이 담긴 댓글을 작성했어요.'],
    ['PERSONAL_INFORMATION', '다른 사람의 개인정보가 담긴 댓글을 작성했어요.'],
    ['OTHER', '운영정책을 위반하는 댓글을 작성했어요.'],
  ] as const)('사유 %s는 정해진 문구로 보여 준다', (reason, text) => {
    expect(describeSuspension({ ...figmaExample, reason }).reason).toBe(text);
  });
});
