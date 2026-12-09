import type { Child, Service, Session } from '@/db/schema';
import {
  iepToDateRange,
  summarizeService,
  thisMonthRange,
  type ServiceSummary,
} from '@/lib/minutes';

export type ServiceCardData = {
  service: Service;
  month: ServiceSummary;
  /** null when today is before the IEP start. */
  iepToDate: ServiceSummary | null;
  lastLoggedDate: string | null;
};

export function buildServiceCards(
  child: Child,
  services: Service[],
  sessions: Session[],
  today: string,
): ServiceCardData[] {
  const iep = { iepStartDate: child.iepStartDate, iepEndDate: child.iepEndDate };
  const monthRange = thisMonthRange(today);
  const toDate = iepToDateRange(iep, today);
  return services.map((service) => {
    const own = sessions.filter((s) => s.serviceId === service.id);
    const lastLoggedDate = own.reduce<string | null>(
      (max, s) => (max === null || s.date > max ? s.date : max),
      null,
    );
    return {
      service,
      month: summarizeService(service, own, monthRange, iep),
      iepToDate: toDate ? summarizeService(service, own, toDate, iep) : null,
      lastLoggedDate,
    };
  });
}
