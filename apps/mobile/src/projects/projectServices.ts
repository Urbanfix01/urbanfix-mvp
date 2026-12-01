import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { supabase } from '../lib/supabase';
import { runAuthTransition } from '../lib/authTransitions';
import { withStartupDeadline } from '../navigation/accountBoot';
import { createProjectRepository, validateMeta, validateScope, ProjectCloud, ProjectMeta, ProjectRecord, ProjectScope } from './projectWorkspace';
import { entryKey, nextProjectListState, validProjectListState, type ProjectListAction, type ProjectListEntry } from './projectListState';

const columns = 'id,owner_user_id,country_code,tool,project_key,name,captured_at,label,digest';
type DbRow = { id: string; owner_user_id: string; country_code: 'AR' | 'UY'; tool: ProjectMeta['tool']; project_key: string; name: string; captured_at: string; label: string; digest: string; document: ProjectRecord['document'] };
type Query = (signal: AbortSignal) => PromiseLike<{ data: unknown; error: { code?: string } | null; count?: number | null }>;
const timed = (query: Query) => withStartupDeadline(signal => Promise.resolve(query(signal)), { timeout: 12000 });
const unpack = (row: DbRow): ProjectMeta => ({ id: row.id, owner: row.owner_user_id, countryCode: row.country_code, tool: row.tool,
  projectKey: row.project_key, name: row.name, capturedAt: row.captured_at, label: row.label, digest: row.digest, synced: true });

export function createProjectCloud(client = supabase): ProjectCloud {
  const currentOwner = async () => withStartupDeadline(async () => {
    const result = await runAuthTransition(() => client.auth.getSession());
    return result.error ? null : result.data.session?.user.id || null;
  }, { timeout: 12000 });
  const assertOwner = async (scope: ProjectScope) => { validateScope(scope); if (await currentOwner() !== scope.owner) throw Error('La sesión cambió. La copia local se conserva para su cuenta.'); };
  const pageRows = async (scope: ProjectScope, table: string, tool?: ProjectMeta['tool'], projectKey?: string, page?: number) => {
    await assertOwner(scope);
    const start = page === undefined ? 0 : page * 50, size = page === undefined ? 100 : 50;
    let total: number | null = null;
    const result: ProjectMeta[] = [];
    for (;;) {
      const response = await timed(signal => {
        let query = client.from(table).select(columns, { count: 'exact' }).eq('owner_user_id', scope.owner).eq('country_code', scope.countryCode);
        if (tool && projectKey) query = query.eq('tool', tool).eq('project_key', projectKey);
        return query.order('captured_at', { ascending: false }).order('id').range(start + result.length, page === undefined ? start + result.length + size - 1 : start + size - 1).abortSignal(signal);
      });
      if (response.error || !Array.isArray(response.data) || !Number.isSafeInteger(response.count) || response.count! < 0 || total !== null && response.count !== total) throw Error('No se confirmó el historial completo de la cuenta. Las copias locales siguen disponibles.');
      total = response.count!;
      const rows = (response.data as DbRow[]).map(row => validateMeta(unpack(row), scope));
      if (rows.some(row => tool && (row.tool !== tool || row.projectKey !== projectKey))) throw Error('La respuesta contiene versiones de otro proyecto.');
      result.push(...rows);
      const expected = page === undefined ? total : Math.max(0, Math.min(size, total - start));
      if (new Set(result.map(row => row.id)).size !== result.length || result.length > expected) throw Error('El historial cambió o contiene versiones repetidas. Actualizá para consultarlo.');
      if (result.length === expected) break;
      if (!rows.length) throw Error('La consulta está incompleta; no se confirmó que el historial esté vacío.');
    }
    await assertOwner(scope);
    return result;
  };
  return {
    currentOwner,
    list: scope => pageRows(scope, 'design_project_latest'),
    versions(scope, row, page) {
      validateMeta(row, scope);
      if (!Number.isSafeInteger(page) || page < 0 || page > 9999) throw Error('Página de historial inválida.');
      return pageRows(scope, 'design_project_history', row.tool, row.projectKey, page);
    },
    async get(scope, id) {
      await assertOwner(scope);
      const { data, error } = await timed(signal => client.from('design_project_history').select(`${columns},document`).eq('owner_user_id', scope.owner)
        .eq('country_code', scope.countryCode).eq('id', id).abortSignal(signal).single());
      if (error || !data) throw Error('No se pudo recuperar esta versión de la cuenta.');
      const row = data as DbRow;
      const meta = validateMeta(unpack(row), scope);
      if (meta.id !== id) throw Error('La versión no coincide con la solicitada.');
      await assertOwner(scope);
      return { ...meta, document: row.document };
    },
    async insert(scope, record) {
      await assertOwner(scope);
      const { data, error } = await timed(signal => client.from('design_project_history').insert({ id: record.id, owner_user_id: scope.owner,
        country_code: scope.countryCode, tool: record.tool, project_key: record.projectKey, name: record.name,
        captured_at: record.capturedAt, label: record.label, digest: record.digest, document: record.document }).select(columns).abortSignal(signal).single());
      const matches = (value: unknown) => { if (!value) return false; const row = validateMeta(unpack(value as DbRow), scope); return row.id === record.id && row.projectKey === record.projectKey && row.tool === record.tool && row.digest === record.digest; };
      if (!error && matches(data)) { await assertOwner(scope); return; }
      if (error?.code === '23505') {
        const response = await timed(signal => client.from('design_project_history').select(columns).eq('id', record.id).eq('owner_user_id', scope.owner)
          .eq('country_code', scope.countryCode).eq('tool', record.tool).eq('project_key', record.projectKey).abortSignal(signal).single());
        if (!response.error && matches(response.data)) { await assertOwner(scope); return; }
      }
      throw Error('Respaldo en cuenta pendiente. La copia local se conserva; podés reintentar.');
    },
  };
}
const cloud = createProjectCloud();
export const projectRepository = createProjectRepository({ storage: AsyncStorage, cloud, randomUUID: () => Crypto.randomUUID(),
  digest: value => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value), now: () => new Date().toISOString() });

const listStateColumns = 'owner_user_id,country_code,tool,project_key,archived,trashed';
export const assertProjectListOwner = (owner: string) => projectRepository.assertCurrent({ owner, countryCode: 'AR' });

export async function loadProjectListState(owner: string): Promise<ProjectListEntry[]> {
  const state: ProjectListEntry[] = [];
  let total: number | null = null;
  for (;;) {
    const response = await timed(signal => supabase.from('design_project_list_state').select(listStateColumns, { count: 'exact' })
      .eq('owner_user_id', owner).order('country_code').order('tool').order('project_key')
      .range(state.length, state.length + 99).abortSignal(signal));
    if (response.error) throw Object.assign(new Error('No pudimos consultar los estados de tus proyectos.'), response.error);
    if (!validProjectListState(response.data, owner) || !Number.isSafeInteger(response.count) || response.count! < 0
      || total !== null && response.count !== total) throw Error('No se confirmó el estado de los proyectos.');
    total = response.count!;
    state.push(...response.data);
    if (state.length > total || !response.data.length && state.length < total) throw Error('No se confirmó el estado de todos los proyectos.');
    if (state.length === total) break;
  }
  if (!validProjectListState(state, owner)) throw Error('Los estados cambiaron durante la consulta. Actualizá la lista.');
  return state;
}

export async function changeProjectListState(owner: string, action: ProjectListAction, selected: ProjectListEntry[]) {
  if (!selected.length || selected.length > 1000 || !validProjectListState(selected, owner)) throw Error('Revisá los proyectos seleccionados.');
  const expected = new Map(selected.map(row => [entryKey(row), nextProjectListState(action, row)]));
  await assertProjectListOwner(owner);
  const response = await timed(signal => supabase.rpc('change_design_project_list_state', {
    p_owner: owner, p_action: action, p_projects: selected.map(({ owner_user_id, ...row }) => row),
  }).abortSignal(signal));
  await assertProjectListOwner(owner);
  if (response.error?.code === 'PT409') throw Error('Cambió el estado de un proyecto. Revisá la lista y volvé a seleccionar.');
  if (response.error || !validProjectListState(response.data, owner) || response.data.length !== expected.size
    || response.data.some(row => {
      const next = expected.get(entryKey(row));
      return !next || next.archived !== row.archived || next.trashed !== row.trashed;
    })) throw Error('No pudimos confirmar el cambio. Revisá el estado de los proyectos antes de reintentar.');
  return response.data;
}

export type ProjectClient = { id: string; name: string; email: string; phone: string; address: string };
export async function loadProjectClients(scope: ProjectScope): Promise<ProjectClient[]> {
  validateScope(scope);
  if (await cloud.currentOwner() !== scope.owner) throw Error('La sesión cambió.');
  const clients: ProjectClient[] = [];
  let total: number | null = null;
  for (;;) {
    const response = await timed(signal => supabase.from('technician_clients').select('id,technician_user_id,name,email,phone,address', { count: 'exact' })
      .eq('technician_user_id', scope.owner).order('last_used_at', { ascending: false, nullsFirst: false }).order('updated_at', { ascending: false }).order('id')
      .range(clients.length, clients.length + 99).abortSignal(signal));
    if (response.error || !Array.isArray(response.data) || !Number.isSafeInteger(response.count) || response.count! < 0 || total !== null && total !== response.count) throw Error('No se pudo consultar todo el historial de clientes. Podés reintentar o continuar con un nombre manual.');
    total = response.count!;
    const rows = response.data as Array<Record<string, any>>;
    if (rows.some(row => !row || row.technician_user_id !== scope.owner || typeof row.id !== 'string' || typeof row.name !== 'string')) throw Error('No pudimos validar los clientes de esta cuenta.');
    clients.push(...rows.map(row => ({ id: row.id, name: row.name, email: typeof row.email === 'string' ? row.email : '', phone: typeof row.phone === 'string' ? row.phone : '', address: typeof row.address === 'string' ? row.address : '' })));
    if (new Set(clients.map(row => row.id)).size !== clients.length || clients.length > total) throw Error('La lista de clientes cambió. Reintentá antes de elegir uno.');
    if (clients.length === total) break;
    if (!rows.length) throw Error('No se confirmó el listado completo de clientes.');
  }
  if (await cloud.currentOwner() !== scope.owner) throw Error('La sesión cambió.');
  return clients;
}
