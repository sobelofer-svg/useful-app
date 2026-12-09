import { defaultIepEnd, formatMinutes, formatYmd, isValidYmd, toYmd, fromYmd } from '../dates';

it('formats local dates without UTC shift', () => {
  expect(toYmd(new Date(2026, 11, 9, 23, 59))).toBe('2026-12-09');
  expect(toYmd(fromYmd('2026-03-08'))).toBe('2026-03-08');
});
it('validates and formats', () => {
  expect(isValidYmd('2026-02-30')).toBe(false);
  expect(isValidYmd('2028-02-29')).toBe(true);
  expect(formatYmd('2026-12-04')).toBe('Dec 4, 2026');
  expect(defaultIepEnd('2026-09-01')).toBe('2027-08-31');
  expect(formatMinutes(1200.4)).toBe('1,200');
});
