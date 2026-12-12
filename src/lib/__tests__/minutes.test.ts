import {
  addDays,
  daysInclusive,
  daysInMonth,
  iepToDateRange,
  isLeapYear,
  lastMonthRange,
  loggedSummary,
  monthRange,
  promisedMinutes,
  roundMinutes,
  summarizeService,
  summarizeServices,
  thisMonthRange,
  toDayNumber,
  type MinutesService,
  type MinutesSession,
} from '../minutes';
import { formatMinutes } from '../dates';

// 2026-09-01..2027-08-31 is 365 days.
const IEP = { iepStartDate: '2026-09-01', iepEndDate: '2027-08-31' };
// 2027-09-01..2028-08-31 is 366 days (contains Feb 29, 2028).
const LEAP_IEP = { iepStartDate: '2027-09-01', iepEndDate: '2028-08-31' };

const svc = (over: Partial<MinutesService> = {}): MinutesService => ({
  minutesRequired: 30,
  frequency: 'week',
  startDate: '2026-09-01',
  ...over,
});
const range = (start: string, end: string) => ({ start, end });

describe('date helpers', () => {
  it('computes day arithmetic across month/year/leap boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysInclusive('2026-09-01', '2026-09-01')).toBe(1);
    expect(daysInclusive('2026-09-02', '2026-09-01')).toBe(0);
    expect(daysInclusive(IEP.iepStartDate, IEP.iepEndDate)).toBe(365);
    expect(daysInclusive(LEAP_IEP.iepStartDate, LEAP_IEP.iepEndDate)).toBe(366);
  });

  it('is not affected by DST transitions', () => {
    expect(daysInclusive('2026-03-07', '2026-03-09')).toBe(3);
    expect(daysInclusive('2026-11-01', '2026-11-02')).toBe(2);
  });

  it('knows leap years and month lengths', () => {
    expect(isLeapYear(2028)).toBe(true);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(daysInMonth(2026, 9)).toBe(30);
  });

  it('rejects malformed or impossible dates', () => {
    expect(() => toDayNumber('2026-9-1')).toThrow();
    expect(() => toDayNumber('2027-02-29')).toThrow();
    expect(() => toDayNumber('2026-13-01')).toThrow();
    expect(() => toDayNumber('')).toThrow();
  });

  it('builds month and report ranges', () => {
    expect(monthRange('2028-02-10')).toEqual(range('2028-02-01', '2028-02-29'));
    expect(thisMonthRange('2026-09-15')).toEqual(range('2026-09-01', '2026-09-30'));
    expect(lastMonthRange('2026-09-15')).toEqual(range('2026-08-01', '2026-08-31'));
    expect(lastMonthRange('2027-01-05')).toEqual(range('2026-12-01', '2026-12-31'));
    expect(lastMonthRange('2028-03-31')).toEqual(range('2028-02-01', '2028-02-29'));
    expect(iepToDateRange(IEP, '2026-12-09')).toEqual(range('2026-09-01', '2026-12-09'));
    expect(iepToDateRange(IEP, '2028-01-01')).toEqual(range('2026-09-01', '2027-08-31'));
  });
});

describe('promisedMinutes: weekly', () => {
  it('gives the full amount per 7 days', () => {
    expect(promisedMinutes(svc(), range('2026-09-07', '2026-09-13'), IEP)).toBe(30);
    expect(promisedMinutes(svc(), range('2026-09-07', '2026-09-20'), IEP)).toBe(60);
  });

  it('prorates partial weeks by days/7', () => {
    expect(promisedMinutes(svc(), range('2026-09-07', '2026-09-09'), IEP)).toBeCloseTo(90 / 7, 10);
    expect(promisedMinutes(svc(), range('2026-09-07', '2026-09-07'), IEP)).toBeCloseTo(30 / 7, 10);
  });

  it('prorates a whole month by day count (30 days)', () => {
    expect(promisedMinutes(svc(), range('2026-09-01', '2026-09-30'), IEP)).toBeCloseTo(900 / 7, 10);
  });

  it('counts the 29th day of a leap February', () => {
    expect(
      promisedMinutes(
        svc({ startDate: '2028-01-01' }),
        range('2028-02-01', '2028-02-29'),
        LEAP_IEP,
      ),
    ).toBeCloseTo(870 / 7, 10);
    expect(
      promisedMinutes(svc({ startDate: '2027-01-01' }), range('2027-02-01', '2027-02-28'), IEP),
    ).toBe(120);
  });
});

describe('promisedMinutes: monthly', () => {
  const monthly = svc({ frequency: 'month', minutesRequired: 60 });

  it('gives the full amount for a full calendar month', () => {
    expect(promisedMinutes(monthly, range('2026-09-01', '2026-09-30'), IEP)).toBe(60);
    expect(promisedMinutes(monthly, range('2026-10-01', '2026-10-31'), IEP)).toBe(60);
  });

  it('sums several full months', () => {
    expect(promisedMinutes(monthly, range('2026-09-01', '2026-11-30'), IEP)).toBe(180);
  });

  it('prorates a partial month by days in that month', () => {
    expect(promisedMinutes(monthly, range('2026-09-16', '2026-09-30'), IEP)).toBe(30);
    expect(promisedMinutes(monthly, range('2026-10-01', '2026-10-10'), IEP)).toBeCloseTo(
      600 / 31,
      10,
    );
  });

  it('prorates each month separately when a range spans two months', () => {
    // 15/30 of 60 + 15/31 of 60
    expect(promisedMinutes(monthly, range('2026-09-16', '2026-10-15'), IEP)).toBeCloseTo(
      30 + 900 / 31,
      10,
    );
  });

  it('uses 29 days for a leap February and 28 otherwise', () => {
    const m = svc({ frequency: 'month', minutesRequired: 58, startDate: '2027-09-01' });
    expect(promisedMinutes(m, range('2028-02-01', '2028-02-14'), LEAP_IEP)).toBe(28);
    expect(promisedMinutes(m, range('2028-02-01', '2028-02-29'), LEAP_IEP)).toBe(58);
    const m2 = svc({ frequency: 'month', minutesRequired: 58, startDate: '2026-09-01' });
    expect(promisedMinutes(m2, range('2027-02-01', '2027-02-14'), IEP)).toBe(29);
  });

  it('handles ranges that cross a year boundary', () => {
    expect(promisedMinutes(monthly, range('2026-12-01', '2027-01-31'), IEP)).toBe(120);
  });
});

describe('promisedMinutes: IEP period', () => {
  const period = svc({ frequency: 'iep_period', minutesRequired: 365 });

  it('gives the full amount across the whole IEP period', () => {
    expect(promisedMinutes(period, range('2026-09-01', '2027-08-31'), IEP)).toBe(365);
  });

  it('prorates by days of the IEP period', () => {
    expect(promisedMinutes(period, range('2026-09-01', '2026-09-30'), IEP)).toBe(30);
    expect(promisedMinutes(period, range('2026-09-01', '2026-09-01'), IEP)).toBe(1);
  });

  it('ignores days outside the IEP period', () => {
    expect(promisedMinutes(period, range('2026-08-01', '2026-09-30'), IEP)).toBe(30);
    expect(promisedMinutes(period, range('2027-08-01', '2027-12-31'), IEP)).toBe(31);
    expect(promisedMinutes(period, range('2025-01-01', '2025-12-31'), IEP)).toBe(0);
  });

  it('returns the unrounded value (no 2-decimal pre-rounding)', () => {
    // 2026-09-01..2026-10-10 is 40 days. 3 * 29 / 40 = 2.175 exactly; 7 * 27 / 40 = 4.725.
    const short = { iepStartDate: '2026-09-01', iepEndDate: '2026-10-10' };
    const p3 = svc({ frequency: 'iep_period', minutesRequired: 3 });
    const p7 = svc({ frequency: 'iep_period', minutesRequired: 7 });
    expect(promisedMinutes(p3, range('2026-09-01', '2026-09-29'), short)).toBe(87 / 40);
    expect(promisedMinutes(p7, range('2026-09-01', '2026-09-27'), short)).toBe(189 / 40);
  });

  it('uses 366 days for an IEP period that contains Feb 29', () => {
    const p = svc({ frequency: 'iep_period', minutesRequired: 366, startDate: '2027-09-01' });
    expect(promisedMinutes(p, range('2028-02-01', '2028-02-29'), LEAP_IEP)).toBe(29);
    expect(promisedMinutes(p, range('2027-09-01', '2028-08-31'), LEAP_IEP)).toBe(366);
  });
});

describe('promisedMinutes: service dates', () => {
  it('prorates a service that starts mid-range', () => {
    // Active 2026-09-16..30 = 15 days.
    const weekly = svc({ startDate: '2026-09-16' });
    expect(promisedMinutes(weekly, range('2026-09-01', '2026-09-30'), IEP)).toBeCloseTo(
      450 / 7,
      10,
    );
    const monthly = svc({ frequency: 'month', minutesRequired: 60, startDate: '2026-09-16' });
    expect(promisedMinutes(monthly, range('2026-09-01', '2026-09-30'), IEP)).toBe(30);
  });

  it('prorates an IEP-period service that starts mid-period', () => {
    // 2027-03-02..2027-08-31 = 183 days of 365.
    const p = svc({ frequency: 'iep_period', minutesRequired: 365, startDate: '2027-03-02' });
    expect(promisedMinutes(p, range('2026-09-01', '2027-08-31'), IEP)).toBe(183);
  });

  it('stops at the end date (inclusive)', () => {
    const weekly = svc({ endDate: '2026-09-14' });
    expect(promisedMinutes(weekly, range('2026-09-01', '2026-09-30'), IEP)).toBe(60);
    const monthly = svc({ frequency: 'month', minutesRequired: 60, endDate: '2026-09-15' });
    expect(promisedMinutes(monthly, range('2026-09-01', '2026-10-31'), IEP)).toBe(30);
  });

  it('treats null or empty end date as open-ended', () => {
    expect(promisedMinutes(svc({ endDate: null }), range('2026-09-07', '2026-09-13'), IEP)).toBe(
      30,
    );
    expect(promisedMinutes(svc({ endDate: '' }), range('2026-09-07', '2026-09-13'), IEP)).toBe(30);
  });

  it('returns 0 when the range is outside the active dates or inverted', () => {
    expect(promisedMinutes(svc(), range('2026-08-01', '2026-08-31'), IEP)).toBe(0);
    expect(
      promisedMinutes(svc({ endDate: '2026-09-30' }), range('2026-10-01', '2026-10-31'), IEP),
    ).toBe(0);
    expect(promisedMinutes(svc(), range('2026-09-30', '2026-09-01'), IEP)).toBe(0);
    expect(
      promisedMinutes(svc({ minutesRequired: 0 }), range('2026-09-01', '2026-09-30'), IEP),
    ).toBe(0);
  });

  it('does not let the archived flag change past promised minutes', () => {
    const archived = svc({ archived: true });
    expect(promisedMinutes(archived, range('2026-09-07', '2026-09-13'), IEP)).toBe(30);
  });
});

describe('loggedSummary', () => {
  const s = (date: string, status: MinutesSession['status'], minutes: number): MinutesSession => ({
    date,
    status,
    minutes,
  });

  it('counts delivered plus partial as logged; missed is counted, not converted', () => {
    const r = loggedSummary(
      [
        s('2026-09-02', 'delivered', 30),
        s('2026-09-09', 'delivered', 30),
        s('2026-09-16', 'partial', 15),
        s('2026-09-23', 'missed', 0),
        s('2026-09-30', 'missed', 30), // stray minutes on a missed session are ignored
      ],
      range('2026-09-01', '2026-09-30'),
    );
    expect(r).toEqual({
      loggedMinutes: 75,
      deliveredMinutes: 60,
      partialMinutes: 15,
      deliveredCount: 2,
      partialCount: 1,
      missedCount: 2,
      invalidCount: 0,
    });
  });

  it('includes both range boundaries and excludes dates outside', () => {
    const r = loggedSummary(
      [
        s('2026-08-31', 'delivered', 30),
        s('2026-09-01', 'delivered', 30),
        s('2026-09-30', 'delivered', 30),
        s('2026-10-01', 'delivered', 30),
      ],
      range('2026-09-01', '2026-09-30'),
    );
    expect(r.loggedMinutes).toBe(60);
    expect(r.deliveredCount).toBe(2);
  });

  it('returns zeros for empty data', () => {
    expect(loggedSummary([], range('2026-09-01', '2026-09-30'))).toEqual({
      loggedMinutes: 0,
      deliveredMinutes: 0,
      partialMinutes: 0,
      deliveredCount: 0,
      partialCount: 0,
      missedCount: 0,
      invalidCount: 0,
    });
  });
});

describe('summarizeService / summarizeServices', () => {
  const r = range('2026-09-01', '2026-09-30');

  it('combines promised and logged and exposes no owed/remaining field', () => {
    const out = summarizeService(
      svc({ frequency: 'month', minutesRequired: 60 }),
      [{ date: '2026-09-05', status: 'delivered', minutes: 30 }],
      r,
      IEP,
    );
    expect(out.promisedMinutes).toBe(60);
    expect(out.loggedMinutes).toBe(30);
    expect(Object.keys(out).join(' ')).not.toMatch(/owed|remaining|shortfall|missing/i);
  });

  it('gives promised 0 and logged 0 for a service with no data in range', () => {
    const out = summarizeService(svc({ startDate: '2027-01-01' }), [], r, IEP);
    expect(out).toMatchObject({ promisedMinutes: 0, loggedMinutes: 0, missedCount: 0 });
  });

  it('matches sessions by serviceId and preserves service order', () => {
    const a = { ...svc({ frequency: 'month', minutesRequired: 60 }), id: 1 };
    const b = { ...svc({ frequency: 'month', minutesRequired: 30 }), id: 2 };
    const out = summarizeServices(
      [a, b],
      [
        { serviceId: 1, date: '2026-09-05', status: 'delivered', minutes: 20 },
        { serviceId: 2, date: '2026-09-06', status: 'missed', minutes: 0 },
      ],
      r,
      IEP,
    );
    expect(out.map((x) => x.service.id)).toEqual([1, 2]);
    expect(out[0]).toMatchObject({ promisedMinutes: 60, loggedMinutes: 20, missedCount: 0 });
    expect(out[1]).toMatchObject({ promisedMinutes: 30, loggedMinutes: 0, missedCount: 1 });
  });

  it('keeps archived services that have data in range and drops those without', () => {
    const ended = { ...svc({ endDate: '2026-08-31', archived: true }), id: 3 };
    const archivedActive = { ...svc({ archived: true }), id: 4 };
    const none = summarizeServices([ended], [], r, IEP);
    expect(none).toEqual([]);
    const kept = summarizeServices([archivedActive], [], r, IEP);
    expect(kept).toHaveLength(1);
    const withSession = summarizeServices(
      [ended],
      [{ serviceId: 3, date: '2026-09-02', status: 'delivered', minutes: 30 }],
      r,
      IEP,
    );
    expect(withSession[0]).toMatchObject({ promisedMinutes: 0, loggedMinutes: 30 });
  });

  it('returns an empty list for no services', () => {
    expect(summarizeServices([], [], r, IEP)).toEqual([]);
  });
});

describe('review fixes', () => {
  it('clips week and month promised minutes to the IEP period', () => {
    const outside = range('2026-07-01', '2026-08-31');
    expect(promisedMinutes(svc({ startDate: '2026-01-01' }), outside, IEP)).toBe(0);
    expect(
      promisedMinutes(svc({ frequency: 'month', startDate: '2026-01-01' }), outside, IEP),
    ).toBe(0);
    // Straddling the IEP start: only 2026-09-01..2026-09-07 counts (7 days of 30 = one week).
    expect(
      promisedMinutes(svc({ startDate: '2026-01-01' }), range('2026-08-25', '2026-09-07'), IEP),
    ).toBe(30);
    // Month: Sep 16-30 is 15 of 30 days.
    expect(
      promisedMinutes(
        svc({ frequency: 'month', minutesRequired: 60, startDate: '2026-01-01' }),
        range('2026-08-01', '2026-09-15'),
        IEP,
      ),
    ).toBe(30);
    expect(
      promisedMinutes(svc({ startDate: '2026-01-01' }), range('2027-09-01', '2027-09-30'), IEP),
    ).toBe(0);
  });

  it('returns 0 for an unknown frequency', () => {
    const bad = svc({ frequency: 'daily' as never });
    expect(promisedMinutes(bad, range('2026-09-01', '2026-09-30'), IEP)).toBe(0);
  });

  it('iepToDateRange returns null before the IEP starts', () => {
    expect(iepToDateRange(IEP, '2026-08-31')).toBeNull();
    expect(iepToDateRange(IEP, '2026-09-01')).toEqual(range('2026-09-01', '2026-09-01'));
  });

  it('loggedSummary skips malformed rows and counts them', () => {
    const r = range('2026-09-01', '2026-09-30');
    const out = loggedSummary(
      [
        { date: '2026-09-02', status: 'delivered', minutes: 30 },
        { date: 'garbage', status: 'delivered', minutes: 30 },
        { date: '2026-02-30', status: 'missed', minutes: 0 },
        { date: '2026-09-03', status: 'cancelled' as never, minutes: 30 },
        { date: '2026-09-04', status: 'partial', minutes: -5 },
        { date: '2026-09-05', status: 'missed', minutes: 0 },
      ],
      r,
    );
    expect(out).toMatchObject({
      loggedMinutes: 30,
      deliveredCount: 1,
      partialCount: 0,
      missedCount: 1,
      invalidCount: 4,
    });
  });

  it('summarizeServices does not throw on a bad row and reports invalidCount', () => {
    const out = summarizeServices(
      [{ ...svc(), id: 1 }],
      [
        { serviceId: 1, date: 'nope', status: 'delivered', minutes: 10 },
        { serviceId: 1, date: '2026-09-02', status: 'delivered', minutes: 10 },
      ],
      range('2026-09-01', '2026-09-30'),
      IEP,
    );
    expect(out[0]).toMatchObject({ loggedMinutes: 10, invalidCount: 1 });
  });
});

describe('edge cases', () => {
  const sess = (
    date: string,
    status: MinutesSession['status'],
    minutes: number,
  ): MinutesSession => ({
    serviceId: 1,
    date,
    status,
    minutes,
  });

  it('counts only sessions inside the range, whatever the service or IEP dates are', () => {
    const service = { ...svc({ endDate: '2026-10-31' }), id: 1 };
    const sessions = [
      sess('2026-08-31', 'delivered', 30), // before service and IEP
      sess('2026-09-15', 'delivered', 30),
      sess('2026-12-01', 'delivered', 30), // after the service ended
      sess('2027-09-01', 'partial', 10), // after the IEP ended
    ];
    const wide = range('2026-01-01', '2028-12-31');
    const [row] = summarizeServices([service], sessions, wide, IEP);
    // Logged minutes are facts as entered; only the report range filters them.
    expect(row.loggedMinutes).toBe(100);
    // Promised is clipped to service and IEP dates: 2026-09-01..2026-10-31 = 61 days.
    expect(row.promisedMinutes).toBeCloseTo((30 * 61) / 7, 10);
    const narrow = summarizeService(service, sessions, range('2026-09-01', '2027-08-31'), IEP);
    expect(narrow.loggedMinutes).toBe(60);
  });

  it('promises nothing for a range wholly outside the IEP, but still lists logged sessions', () => {
    const out = summarizeService(
      svc({ startDate: '2025-01-01' }),
      [sess('2027-09-10', 'delivered', 30)],
      range('2027-09-01', '2027-09-30'),
      IEP,
    );
    expect(out.promisedMinutes).toBe(0);
    expect(out.loggedMinutes).toBe(30);
  });

  it('a partial session with 0 minutes counts as partial, adds no minutes, and is not invalid', () => {
    const out = loggedSummary(
      [sess('2026-09-02', 'partial', 0), sess('2026-09-03', 'delivered', 30)],
      range('2026-09-01', '2026-09-30'),
    );
    expect(out).toMatchObject({
      loggedMinutes: 30,
      partialMinutes: 0,
      partialCount: 1,
      deliveredCount: 1,
      invalidCount: 0,
    });
  });

  it('a service that starts before the IEP is clipped to the IEP for every frequency', () => {
    const start = { startDate: '2026-06-01' };
    const r = range('2026-08-01', '2026-09-30');
    // Only 2026-09-01..2026-09-30 (30 days) is inside the IEP.
    expect(promisedMinutes(svc({ ...start, frequency: 'week' }), r, IEP)).toBeCloseTo(900 / 7, 10);
    expect(promisedMinutes(svc({ ...start, frequency: 'month' }), r, IEP)).toBe(30);
    expect(promisedMinutes(svc({ ...start, frequency: 'iep_period' }), r, IEP)).toBeCloseTo(
      900 / 365,
      10,
    );
  });

  it('a one-day range', () => {
    const day = range('2026-09-02', '2026-09-02');
    expect(promisedMinutes(svc(), day, IEP)).toBeCloseTo(30 / 7, 10);
    expect(promisedMinutes(svc({ frequency: 'month', minutesRequired: 60 }), day, IEP)).toBe(2); // 60 / 30
    expect(promisedMinutes(svc({ frequency: 'iep_period', minutesRequired: 365 }), day, IEP)).toBe(
      1,
    );
    expect(daysInclusive('2026-09-02', '2026-09-02')).toBe(1);
    expect(
      loggedSummary([sess('2026-09-02', 'delivered', 20), sess('2026-09-03', 'delivered', 5)], day)
        .loggedMinutes,
    ).toBe(20);
  });

  it('a range spanning several years incl. a leap year', () => {
    const multi = { iepStartDate: '2026-01-01', iepEndDate: '2030-12-31' };
    const all = range('2026-01-01', '2030-12-31');
    // 5 years incl. 2028 leap: 1826 days.
    expect(daysInclusive('2026-01-01', '2030-12-31')).toBe(1826);
    expect(promisedMinutes(svc({ startDate: '2026-01-01', minutesRequired: 70 }), all, multi)).toBe(
      18260,
    );
    // Whole calendar months are exact: 60 months * 100 = 6000, however long each month is.
    expect(
      promisedMinutes(
        svc({ startDate: '2026-01-01', frequency: 'month', minutesRequired: 100 }),
        all,
        multi,
      ),
    ).toBe(6000);
    expect(
      promisedMinutes(
        svc({ startDate: '2026-01-01', frequency: 'iep_period', minutesRequired: 1826 }),
        all,
        multi,
      ),
    ).toBe(1826);
    // Feb 2028 has 29 days: 1 day is 1/29 of the month.
    expect(
      promisedMinutes(
        svc({ frequency: 'month', minutesRequired: 29, startDate: '2026-01-01' }),
        range('2028-02-29', '2028-02-29'),
        multi,
      ),
    ).toBe(1);
    // Leap day inside a single year-long range.
    expect(daysInclusive('2028-01-01', '2028-12-31')).toBe(366);
  });
});

describe('display rounding happens exactly once', () => {
  // Round-half-up of the exact rational p/q (p, q non-negative integers), in integer math only.
  const roundExact = (p: number, q: number) => {
    const a = 2 * p + q;
    const b = 2 * q;
    return (a - (a % b)) / b;
  };
  const shown = (n: number) => formatMinutes(n);
  const fmt = (whole: number) => whole.toLocaleString('en-US');
  const MONTH_LCM = 377_580; // lcm(28, 29, 30, 31)

  it('regression: 7 min per IEP period over 26 of 365 days shows 0, not 1', () => {
    // Exact 7 * 26 / 365 = 0.4986... Rounding to 0.50 first, then to whole minutes, showed 1.
    const p = svc({ frequency: 'iep_period', minutesRequired: 7 });
    const v = promisedMinutes(p, range('2026-09-01', '2026-09-26'), IEP);
    expect(v).toBeCloseTo((7 * 26) / 365, 12);
    expect(roundMinutes(v)).toBe(0);
    expect(shown(v)).toBe('0');
  });

  it('exact halves still round up (no float drift below .5)', () => {
    // 1 of 2 IEP days; 15 of 30 September days; monthly sum that is exactly 1.5.
    const two = { iepStartDate: '2026-09-01', iepEndDate: '2026-09-02' };
    const p1 = svc({ frequency: 'iep_period', minutesRequired: 1 });
    expect(shown(promisedMinutes(p1, range('2026-09-01', '2026-09-01'), two))).toBe('1');
    const m1 = svc({ frequency: 'month', minutesRequired: 1 });
    expect(shown(promisedMinutes(m1, range('2026-09-16', '2026-09-30'), IEP))).toBe('1');
    // Sep 16..30 (15/30) + all of Oct (31/31) = 1.5 months of 1 minute.
    expect(shown(promisedMinutes(m1, range('2026-09-16', '2026-10-31'), IEP))).toBe('2');
  });

  it('weekly: display equals rounding the exact value (brute force)', () => {
    for (let req = 1; req <= 120; req++) {
      for (let days = 1; days <= 60; days++) {
        const r = range('2026-09-01', addDays('2026-09-01', days - 1));
        const v = promisedMinutes(svc({ minutesRequired: req }), r, IEP);
        expect(shown(v)).toBe(fmt(roundExact(req * days, 7)));
      }
    }
  });

  it('iep_period: display equals rounding the exact value (brute force)', () => {
    const start = '2026-09-01';
    for (const total of [...Array.from({ length: 40 }, (_, i) => i + 1), 365, 366]) {
      const iep = { iepStartDate: start, iepEndDate: addDays(start, total - 1) };
      for (let req = 1; req <= 30; req++) {
        for (let days = 1; days <= Math.min(total, 60); days++) {
          const p = svc({ frequency: 'iep_period', minutesRequired: req });
          const v = promisedMinutes(p, range(start, addDays(start, days - 1)), iep);
          expect(shown(v)).toBe(fmt(roundExact(req * days, total)));
        }
      }
    }
  });

  it('month: display equals rounding the exact value (brute force, day-by-day oracle)', () => {
    const wide = { iepStartDate: '2026-01-01', iepEndDate: '2030-12-31' };
    // Starts every 5 days from Dec 2027 through Mar 2028 (crosses year end and leap February).
    for (let s = 0; s <= 120; s += 5) {
      const from = addDays('2027-12-01', s);
      // Oracle: each day contributes req / daysInItsMonth, i.e. MONTH_LCM / dim units.
      let units = 0;
      for (let days = 1; days <= 62; days++) {
        const d = addDays(from, days - 1);
        units += MONTH_LCM / daysInMonth(Number(d.slice(0, 4)), Number(d.slice(5, 7)));
        for (const req of [1, 2, 3, 5, 7, 11, 29, 30, 31, 45, 58, 60, 90, 120]) {
          const m = svc({ frequency: 'month', minutesRequired: req, startDate: '2026-01-01' });
          const v = promisedMinutes(m, range(from, d), wide);
          expect(shown(v)).toBe(fmt(roundExact(req * units, MONTH_LCM)));
        }
      }
    }
  });
});

describe('IEP that started today (web W1 check of "Since IEP start 30 of 4 min")', () => {
  it('promises one day of a weekly service and counts all minutes logged that day', () => {
    const iep = { iepStartDate: '2026-12-12', iepEndDate: '2027-12-11' };
    const service = svc({ minutesRequired: 30, frequency: 'week', startDate: '2026-12-12' });
    const toDate = iepToDateRange(iep, '2026-12-12')!;
    expect(toDate).toEqual({ start: '2026-12-12', end: '2026-12-12' });
    const s = summarizeService(
      service,
      [{ date: '2026-12-12', status: 'delivered', minutes: 30 }],
      toDate,
      iep,
    );
    // 30 * 1 day / 7 = 4.29: prorated by design, so "30 of 4 min" on day one is expected.
    expect(roundMinutes(s.promisedMinutes)).toBe(4);
    expect(s.loggedMinutes).toBe(30);
    // This month (Dec 12..31 = 20 days inside the IEP): 30 * 20 / 7 = 85.7.
    expect(roundMinutes(promisedMinutes(service, monthRange('2026-12-12'), iep))).toBe(86);
  });
});
