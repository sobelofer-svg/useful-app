import type { Service } from '@/db/schema';
import { LIMITS } from '@/features/backup';

import { buildServiceCards } from '../homeData';
import { validateChildForm } from '../childForm';
import {
  changeStatus,
  newSessionForm,
  sessionFormToInput,
  validateSessionForm,
} from '../sessionForm';
import {
  parseMinutes,
  presetForName,
  serviceFormToInput,
  validateServiceForm,
} from '../serviceForm';

const service: Service = {
  id: 1,
  childId: 1,
  name: 'Speech',
  minutesRequired: 30,
  frequency: 'week',
  provider: null,
  setting: null,
  startDate: '2026-09-01',
  endDate: null,
  archived: false,
  sortOrder: 0,
};

describe('child form', () => {
  it('requires a name and ordered dates', () => {
    expect(
      validateChildForm({ name: ' ', iepStartDate: '2026-09-01', iepEndDate: '2026-08-01' }),
    ).toEqual({
      name: expect.any(String),
      iepEndDate: expect.any(String),
    });
    expect(
      validateChildForm({ name: 'Sam', iepStartDate: '2026-09-01', iepEndDate: '2027-08-31' }),
    ).toEqual({});
  });
});

describe('service form', () => {
  it('parses whole minutes only', () => {
    expect(parseMinutes('30', 1)).toBe(30);
    expect(parseMinutes('0', 1)).toBeNull();
    expect(parseMinutes('1.5', 1)).toBeNull();
    expect(parseMinutes('', 0)).toBeNull();
  });
  it('rejects minutes above the backup limit with a neutral message', () => {
    expect(parseMinutes(String(LIMITS.minutes), 1)).toBe(LIMITS.minutes);
    expect(parseMinutes(String(LIMITS.minutes + 1), 1)).toBeNull();
    const over = String(LIMITS.minutes + 1);
    expect(
      validateServiceForm({
        name: 'OT',
        minutes: over,
        frequency: 'week',
        provider: '',
        setting: '',
      }).minutesRequired,
    ).toBe('Enter 100,000 minutes or fewer');
    expect(
      validateServiceForm({
        name: 'OT',
        minutes: String(LIMITS.minutes),
        frequency: 'week',
        provider: '',
        setting: '',
      }),
    ).toEqual({});
  });
  it('validates and maps to repo input', () => {
    expect(
      validateServiceForm({ name: '', minutes: 'x', frequency: 'week', provider: '', setting: '' }),
    ).toEqual({
      name: expect.any(String),
      minutesRequired: expect.any(String),
    });
    expect(
      serviceFormToInput({
        name: ' OT ',
        minutes: '45',
        frequency: 'month',
        provider: ' ',
        setting: 'Group',
      }),
    ).toEqual({
      name: 'OT',
      minutesRequired: 45,
      frequency: 'month',
      provider: null,
      setting: 'Group',
    });
  });
  it('maps names to presets', () => {
    expect(presetForName('speech')).toBe('Speech');
    expect(presetForName('Vision')).toBe('Other');
    expect(presetForName('')).toBeNull();
  });
});

describe('session form', () => {
  it('prefills Delivered with service minutes and today', () => {
    expect(newSessionForm(service, '2026-12-09')).toMatchObject({
      status: 'delivered',
      minutes: '30',
      date: '2026-12-09',
    });
  });
  it('Missed forces 0 and leaving Missed restores service minutes', () => {
    const base = newSessionForm(service, '2026-12-09');
    const missed = changeStatus(base, 'missed', service);
    expect(missed.minutes).toBe('0');
    expect(sessionFormToInput({ ...missed, minutes: '99' }).minutes).toBe(0);
    expect(changeStatus(missed, 'partial', service).minutes).toBe('30');
    expect(changeStatus({ ...base, minutes: '12' }, 'partial', service).minutes).toBe('12');
  });
  it('requires minutes unless Missed', () => {
    const base = { ...newSessionForm(service, '2026-12-09'), minutes: '0' };
    expect(validateSessionForm(base).minutes).toBeTruthy();
    expect(validateSessionForm({ ...base, status: 'missed' })).toEqual({});
  });
  it('rejects session minutes above the backup limit', () => {
    const base = newSessionForm(service, '2026-12-09');
    expect(validateSessionForm({ ...base, minutes: String(LIMITS.minutes + 1) }).minutes).toBe(
      'Enter 100,000 minutes or fewer',
    );
    expect(validateSessionForm({ ...base, minutes: String(LIMITS.minutes) })).toEqual({});
  });
});

describe('buildServiceCards', () => {
  const child = {
    id: 1,
    name: 'Sam',
    iepStartDate: '2026-09-01',
    iepEndDate: '2027-08-31',
    createdAt: '',
  };
  const session = (date: string, minutes: number) => ({
    id: 1,
    serviceId: 1,
    date,
    status: 'delivered' as const,
    minutes,
    note: null,
    photoPath: null,
    createdAt: '',
    updatedAt: '',
  });
  it('sums this month and IEP to date and finds the last logged date', () => {
    const [card] = buildServiceCards(
      child,
      [service],
      [session('2026-11-20', 30), session('2026-12-03', 30), session('2026-12-04', 30)],
      '2026-12-09',
    );
    expect(card.month.loggedMinutes).toBe(60);
    expect(card.iepToDate?.loggedMinutes).toBe(90);
    expect(card.lastLoggedDate).toBe('2026-12-04');
  });
  it('returns null IEP-to-date before the IEP starts', () => {
    const [card] = buildServiceCards(child, [service], [], '2026-08-15');
    expect(card.iepToDate).toBeNull();
    expect(card.lastLoggedDate).toBeNull();
  });
});
