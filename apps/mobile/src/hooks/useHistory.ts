import { useMemo, useState } from 'react';
import { useQuoteReads } from '../offline/useQuoteReads';
import type { QuoteListItem } from '../offline/quoteReads';
export type HistoryItem = QuoteListItem & { history_date: string; history_type: 'archived' | 'completed' };
export type HistorySection = { title: string; totalAmount: number | null; data: HistoryItem[] };
export function historyItems(quotes: QuoteListItem[]): HistoryItem[] {
  return quotes.filter(row => row.archived_at || row.status === 'completed').map(row => ({ ...row,
    history_date: String(row.archived_at || row.completed_at || ''), history_type: row.archived_at ? 'archived' as const : 'completed' as const,
  })).sort((a,b) => (Date.parse(b.history_date) || 0) - (Date.parse(a.history_date) || 0) || a.id.localeCompare(b.id));
}
export function historySections(items: HistoryItem[]): HistorySection[] {
  const groups = new Map<string, HistorySection>();
  for (const item of items) {
    const date = new Date(item.history_date);
    const title = Number.isFinite(date.getTime()) ? date.toLocaleDateString('es-AR', { month:'long', year:'numeric' }) : 'Sin fecha de cierre confirmada';
    const section = groups.get(title) || { title, totalAmount:0, data:[] };
    section.data.push(item);
    section.totalAmount = section.totalAmount === null || typeof item.total_amount !== 'number' || !Number.isFinite(item.total_amount) ? null : Math.round((section.totalAmount + item.total_amount) * 100) / 100;
    groups.set(title, section);
  }
  return [...groups.values()];
}
export const useHistory = () => {
  const quotes = useQuoteReads(true), [position,setPosition] = useState({owner:quotes.owner,page:1});
  const page = position.owner === quotes.owner ? position.page : 1;
  const items = useMemo(() => historyItems(quotes.rows), [quotes.rows]);
  const selected = items.slice(0,page*20);
  return { ...quotes, data: historySections(selected), shown:selected.length, total:items.length, hasMore:items.length>selected.length,
    more:()=>setPosition({owner:quotes.owner,page:page+1}) };
};
