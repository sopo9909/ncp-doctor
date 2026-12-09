import { NcpCollector } from './collector.js';
import type { AuditSession } from './session.js';
import { kstMonth, round } from './util.js';

export interface ServiceCost {
  code: string;
  name: string;
  previous: number;
  current: number;
  delta: number;
  /** `null` when the service had no cost in the previous month. */
  changePercent: number | null;
}

export interface CostSummary {
  previousMonth: string;
  currentMonth: string;
  currency: 'KRW';
  totalPrevious: number;
  totalCurrent: number;
  items: ServiceCost[];
}

/** Compares the last two complete billing months (KST), per service code. */
export async function computeCostSummary(collector: NcpCollector, now: Date): Promise<CostSummary> {
  const currentMonth = kstMonth(now, 1);
  const previousMonth = kstMonth(now, 2);
  const rows = await collector.productCosts(previousMonth, currentMonth);

  const byCode = new Map<string, { name: string; previous: number; current: number }>();
  for (const row of rows) {
    const code = row.productDemandType?.code ?? 'UNKNOWN';
    const entry = byCode.get(code) ?? { name: row.productDemandType?.codeName ?? code, previous: 0, current: 0 };
    const amount = Number(row.demandAmount ?? row.useAmount ?? 0);
    if (row.demandMonth === previousMonth) entry.previous += amount;
    else if (row.demandMonth === currentMonth) entry.current += amount;
    byCode.set(code, entry);
  }

  const items: ServiceCost[] = [...byCode.entries()]
    .map(([code, { name, previous, current }]) => ({
      code,
      name,
      previous,
      current,
      delta: current - previous,
      changePercent: previous > 0 ? round(((current - previous) / previous) * 100) : null,
    }))
    .sort((a, b) => b.current - a.current || a.code.localeCompare(b.code));

  return {
    previousMonth,
    currentMonth,
    currency: 'KRW',
    totalPrevious: items.reduce((sum, i) => sum + i.previous, 0),
    totalCurrent: items.reduce((sum, i) => sum + i.current, 0),
    items,
  };
}

export function costSummary(session: AuditSession): Promise<CostSummary> {
  const collector = new NcpCollector(session.transport, { region: session.region, now: session.now });
  return computeCostSummary(collector, session.now);
}
