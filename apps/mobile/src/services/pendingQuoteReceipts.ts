import AsyncStorage from '@react-native-async-storage/async-storage';
import { validCashReceipt, type CashReceiptRequest } from './cashReceiptFields';

const keyFor = (owner: string, quoteId: string) => `urbanfix:pending-cash-receipt:v1:${owner}:${quoteId}`;

export async function readPendingQuoteReceipt(owner: string, quoteId: string) {
  const raw = await AsyncStorage.getItem(keyFor(owner, quoteId));
  if (!raw) return null;
  const entry = JSON.parse(raw);
  if (entry.owner !== owner || !validCashReceipt(entry.request) || entry.request.quote_id !== quoteId) {
    throw new Error('No pudimos validar el cobro pendiente en este dispositivo.');
  }
  return entry.request as CashReceiptRequest;
}

export async function savePendingQuoteReceipt(owner: string, request: CashReceiptRequest) {
  const previous = await readPendingQuoteReceipt(owner, request.quote_id);
  if (previous) return previous;
  await AsyncStorage.setItem(keyFor(owner, request.quote_id), JSON.stringify({ owner, request }));
  return request;
}

export async function clearPendingQuoteReceipt(owner: string, request: CashReceiptRequest) {
  const saved = await readPendingQuoteReceipt(owner, request.quote_id);
  if (saved?.request_id === request.request_id) await AsyncStorage.removeItem(keyFor(owner, request.quote_id));
}
