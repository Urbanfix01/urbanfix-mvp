import { supabase } from '../lib/supabase';
import { assertQuoteOwner, fetchOwnedQuote } from '../offline/quoteReads';
import { withStartupDeadline } from '../navigation/accountBoot';
import { operationId } from './professionalOperationFields';
import { quoteTemplateFromQuote, readQuoteTemplate, type PreparedQuoteTemplate } from '../utils/quoteReuse';

export async function listQuoteTemplates(owner: string, signal?: AbortSignal): Promise<PreparedQuoteTemplate[]> {
  await assertQuoteOwner(owner);
  return withStartupDeadline(async requestSignal => {
    const rows: PreparedQuoteTemplate[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await supabase.from('quote_templates').select('id,owner_id,name,content')
        .eq('owner_id', owner).order('created_at', { ascending: false }).order('id', { ascending: false })
        .range(offset, offset + 99).abortSignal(requestSignal);
      if (error) throw error;
      if (!Array.isArray(data)) throw new Error('No pudimos consultar tus plantillas.');
      for (const row of data) {
        const content = readQuoteTemplate(row.content);
        if (!content || !operationId(row.id) || row.owner_id !== owner || typeof row.name !== 'string') {
          throw new Error('No pudimos validar una plantilla de tu cuenta.');
        }
        rows.push({ id: row.id, name: row.name, content });
      }
      if (data.length < 100) break;
    }
    await assertQuoteOwner(owner);
    return rows;
  }, { signal });
}

export async function saveQuoteTemplate(owner: string, quoteId: string, inputName: string) {
  const name = inputName.trim();
  if (!name || name.length > 80) throw new Error('Ingresá un nombre de hasta 80 caracteres.');
  await assertQuoteOwner(owner);
  const quote = await fetchOwnedQuote(owner, quoteId);
  const content = quoteTemplateFromQuote(quote);
  if (!content.items.length) throw new Error('Agregá una partida al presupuesto antes de guardarlo como plantilla.');
  await assertQuoteOwner(owner);
  const { error } = await supabase.from('quote_templates').insert({ owner_id: owner, name, content });
  if (error?.code === '23505') throw new Error('Ya tenés una plantilla con ese nombre. Elegí otro.');
  if (error) throw new Error('No pudimos guardar la plantilla. Volvé a intentar.');
  await assertQuoteOwner(owner);
}
