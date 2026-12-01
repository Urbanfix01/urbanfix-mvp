import type { CalculatorUnit } from '../utils/masterItems';
import type { ProjectTrade } from './projectWorkType';
import { normalizePoint, type ProjectRecord, type SitePoint } from './projectWorkspace';

export type ProjectQuoteEntry = { kind: 'catalog'; itemId?: string } | { kind: 'calculator'; unit: CalculatorUnit };
export type ProjectQuoteContext = {
  owner: string;
  countryCode: ProjectRecord['countryCode'];
  projectKey: string;
  tool: ProjectRecord['tool'];
  trade: ProjectTrade;
  title: string;
  clientName: string;
  address: string;
  location: { lat: number; lng: number };
  entry?: ProjectQuoteEntry;
};

export function projectQuoteContext(record: ProjectRecord, trade: ProjectTrade, entry?: ProjectQuoteEntry): ProjectQuoteContext {
  const info = record.document.draft.projectInfo ?? {};
  let site: SitePoint | null = null;
  try { site = normalizePoint(info.siteLocation); } catch { /* The quote can use the address without coordinates. */ }
  return {
    owner: record.owner,
    countryCode: record.countryCode,
    projectKey: record.projectKey,
    tool: record.tool,
    trade,
    title: record.name,
    clientName: typeof info.clientName === 'string' ? info.clientName : '',
    address: typeof info.location === 'string' ? info.location.trim() : '',
    location: { lat: site?.lat ?? 0, lng: site?.lng ?? 0 },
    entry,
  };
}
