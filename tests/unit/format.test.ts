import { describe, expect, it } from 'vitest';
import { safeDestination } from '@/lib/auth/config';
import { dateKey, seoulTime, validDateKey, won } from '@/lib/booking/format';

describe('예약 날짜와 원화', () => {
  it('자정 경계를 서울 기준으로 표시한다', () => {
    const at = '2026-12-17T15:00:00Z';
    expect(dateKey(new Date(at))).toBe('2026-12-18');
    expect(seoulTime(at)).toBe('00:00');
    expect(won(32000)).toBe('32,000원');
  });
  it('없는 날짜와 정규화가 필요한 입력을 거절한다', () => {
    expect(validDateKey('2028-02-29')).toBe(true);
    expect(validDateKey('2027-02-29')).toBe(false);
    expect(validDateKey('2026-13-02')).toBe(false);
    expect(validDateKey('2026-1-02')).toBe(false);
  });
});

describe('인증 후 복귀경로', () => {
  it('같은 서비스의 예약 경로와 쿼리를 보존한다', () => {
    expect(safeDestination('/book?day=2026-12-18')).toBe('/book?day=2026-12-18');
  });
  it.each(['https://example.org', '//example.org', '/\\example.org', '/\texample.org'])('외부 리다이렉트 후보 %s를 거절한다', path => {
    expect(safeDestination(path)).toBe('/account');
  });
});
