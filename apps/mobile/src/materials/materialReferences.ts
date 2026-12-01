import type { MasterItem } from '../types/database';
import catalog from './materialRenderCatalog.json';
import { pipeTypeForFamily, type PipeType } from './plumbingMaterials';
import { SOURCE_RENDER_FAMILIES } from './catalogRenderBindings';
import { matchesMasterRubro } from '../utils/rubros';

export type MaterialReference = Omit<MasterItem, 'type' | 'suggested_price'> & {
  type: 'material';
  suggested_price: null;
  materialReference: { presentation: string; variants: string; pipeType?: PipeType };
  searchAliases: string;
};

export type CatalogEntry = MasterItem | MaterialReference;

export const isMaterialReference = (item: CatalogEntry): item is MaterialReference => 'materialReference' in item;

const tradeByRubroId: Record<string, string> = {
  'obra-gruesa': 'Estructuras de hormigón',
  armaduras: 'Estructuras de hormigón',
  mamposteria: 'Albañilería',
  revoques: 'Revoques',
  aislaciones: 'Aislaciones',
  impermeabilizacion: 'Impermeabilización',
  techos: 'Cubiertas y techos',
  electricidad: 'Electricidad',
  gas: 'Gas',
  climatizacion: 'Refrigeración y aire acondicionado',
  pisos: 'Pisos y revestimientos',
  pintura: 'Pintura',
  carpinteria: 'Carpintería',
  herreria: 'Herrería',
  'bano-cocina': 'Sanitarios',
};

const plumbingSystems: Record<string, [trade: string, label: string]> = {
  agua: ['Agua y cloaca', 'Agua'],
  desague: ['Agua y cloaca', 'Desagüe sanitario'],
  pluvial: ['Pluvial', 'Desagüe pluvial'],
  griferia: ['Sanitarios', 'Grifería'],
  almacenamiento: ['Agua y cloaca', 'Almacenamiento de agua'],
  bombeo: ['Agua y cloaca', 'Bombeo'],
  filtracion: ['Agua y cloaca', 'Filtración'],
  repuestos: ['Sanitarios', 'Repuestos'],
  montaje: ['Agua y cloaca', 'Montaje'],
};

const byName = (left: CatalogEntry, right: CatalogEntry) => left.name.localeCompare(right.name, 'es');

export const materialReferences: MaterialReference[] = catalog.map((item): MaterialReference => {
  const plumbing = item.system ? plumbingSystems[item.system] : undefined;
  return {
    id: item.id,
    name: item.name,
    type: 'material',
    unit: item.unit,
    suggested_price: null,
    category: plumbing?.[0] ?? tradeByRubroId[item.rubroId] ?? item.rubro,
    rubro: item.rubro,
    technical_notes: [
      `Familia: ${item.family}`,
      plumbing && `Sistema: ${plumbing[1]}`,
      item.connection && `Conexión: ${item.connection}`,
      `Presentación: ${item.presentation}`,
      item.variants && `Variantes: ${item.variants}`,
    ].filter(Boolean).join('\n'),
    materialReference: {
      presentation: item.presentation,
      variants: item.variants,
      pipeType: item.rubroId === 'sanitaria' ? pipeTypeForFamily(item.family) : undefined,
    },
    searchAliases: item.aliases ?? '',
  };
}).sort(byName);

const materialPipeTypes = new Map(materialReferences.map(item => [item.id, item.materialReference.pipeType]));

function catalogPipeType(item: CatalogEntry) {
  if (isMaterialReference(item)) return item.materialReference.pipeType;
  if (item.type === 'labor' || !item.source_ref) return undefined;
  return materialPipeTypes.get(SOURCE_RENDER_FAMILIES[item.source_ref]);
}

export function matchesPipeType(item: CatalogEntry, filter: string) {
  return filter === 'all' || catalogPipeType(item) === filter;
}

export function matchesCatalogRubro(item: CatalogEntry, rubro: string) {
  return matchesMasterRubro(item, rubro) || rubro === 'plomeria' && Boolean(catalogPipeType(item));
}

export function withMaterialReferences(items: readonly MasterItem[] | undefined): CatalogEntry[] {
  return items ? [...items, ...materialReferences].sort(byName) : materialReferences;
}
