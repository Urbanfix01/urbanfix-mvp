import { PROJECT_TOOLS, type ProjectMeta, type ProjectTool } from './projectWorkspace';

const editorOptions = Object.entries(PROJECT_TOOLS).map(([value, label]) => ({ value: value as ProjectTool, label }));
export const PROJECT_TYPE_OPTIONS = [{ value: '' as const, label: 'Todos los editores' }, ...editorOptions];
export const PROJECT_BACKUP_OPTIONS = [
  { value: '', label: 'Todos' }, { value: 'pending', label: 'Respaldo pendiente' }, { value: 'synced', label: 'Respaldados' },
] as const;
export const PROJECT_ORDER_OPTIONS = [
  { value: 'recent', label: 'Más recientes' }, { value: 'name', label: 'Nombre A–Z' },
] as const;

export type ProjectFilters = {
  tool: ProjectTool | '';
  backup: typeof PROJECT_BACKUP_OPTIONS[number]['value'];
  order: typeof PROJECT_ORDER_OPTIONS[number]['value'];
};

export const DEFAULT_PROJECT_FILTERS: ProjectFilters = { tool: '', backup: '', order: 'recent' };
const searchable = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
const byName = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

export function filterProjectList(projects: ProjectMeta[], search: string, filters: ProjectFilters) {
  const tokens = searchable(search).trim().split(/\s+/).filter(Boolean);
  const rows = projects.filter(row => {
    if (filters.tool && row.tool !== filters.tool) return false;
    if (filters.backup && row.synced !== (filters.backup === 'synced')) return false;
    const label = searchable(`${row.name} ${PROJECT_TOOLS[row.tool]}`);
    return tokens.every(token => label.includes(token));
  });
  if (filters.order === 'name') rows.sort((a, b) => byName.compare(a.name, b.name));
  return rows;
}
