import { PROJECT_TOOLS, type ProjectMeta } from './projectWorkspace';

export type ProjectListAction = 'archive' | 'trash' | 'restore';
export type ProjectListView = 'active' | 'archived' | 'trash';
export type ProjectListFlags = { archived: boolean; trashed: boolean };
export type ProjectListEntry = ProjectListFlags & {
  owner_user_id: string;
  country_code: ProjectMeta['countryCode'];
  tool: ProjectMeta['tool'];
  project_key: string;
};
export const ACTIVE_PROJECT: ProjectListFlags = { archived: false, trashed: false };

export function projectListKey(row: Pick<ProjectMeta, 'countryCode' | 'tool' | 'projectKey'>) {
  return JSON.stringify([row.countryCode, row.tool, row.projectKey]);
}

export function entryKey(row: ProjectListEntry) {
  return projectListKey({ countryCode: row.country_code, tool: row.tool, projectKey: row.project_key });
}

export function validProjectListState(value: unknown, owner: string): value is ProjectListEntry[] {
  if (!Array.isArray(value)) return false;
  return value.every(row => row && row.owner_user_id === owner && ['AR', 'UY'].includes(row.country_code)
    && Object.hasOwn(PROJECT_TOOLS, row.tool) && typeof row.project_key === 'string'
    && row.project_key.length >= 1 && row.project_key.length <= 200
    && typeof row.archived === 'boolean' && typeof row.trashed === 'boolean')
    && new Set(value.map(entryKey)).size === value.length;
}

export const projectListView = (flags: ProjectListFlags): ProjectListView => (
  flags.trashed ? 'trash' : flags.archived ? 'archived' : 'active'
);

export function nextProjectListState(action: ProjectListAction, flags: ProjectListFlags): ProjectListFlags {
  if (action === 'archive' && projectListView(flags) === 'active') return { archived: true, trashed: false };
  if (action === 'trash' && !flags.trashed) return { archived: flags.archived, trashed: true };
  if (action === 'restore' && (flags.trashed || flags.archived)) return { archived: flags.trashed && flags.archived, trashed: false };
  throw Error('Revisá el estado de los proyectos seleccionados.');
}
