import * as THREE from 'three';
import { MATERIALS_CATALOG } from '@/lib/materialsCatalog.js';
import { getMaterialVisual } from '@/lib/materialVisuals.js';
import { buildMaterialModel } from '@/lib/materialModel.js';
import { createMaterialPrimitives } from '@/lib/materialModelPrimitives.js';
import { createHouseDrawing, addDrawingElement, addDrawingOpening, addDrawingWalls, normalizeHouseDrawing, calculateHouseDrawing, updateDrawingOpening } from '@/lib/houseDrawing.js';
import { buildHouseDrawingModel } from '@/lib/houseDrawingModel.js';
import { drawingWallSystem } from '@/lib/houseDrawingConstruction.js';
import { disposeMaterialModel } from '@/lib/constructionMaterialModel.js';
import { createFurniture } from '@/lib/roomFurniture.js';
import { buildFurnitureModel } from '@/lib/roomFurnitureModel.js';
import { buildPaving } from '@/lib/siteSurfaceModels.js';
import { BURIED_WATER_EXAMPLES, drawBuriedWaterExample } from '@/lib/buriedWaterModels.js';
import { ELECTRICAL_WORK_EXAMPLES, drawElectricalWorkExample } from '@/lib/electricalWorkModels.js';
import { CLIMATE_INSPECTION, CLIMATE_WORK_EXAMPLES, drawClimateWorkExample } from '@/lib/climateWorkModels.js';
import { HEATING_INSPECTION, HEATING_WORK_EXAMPLES, drawHeatingWorkExample } from '@/lib/heatingWorkModels.js';
import { GAS_INSPECTION, GAS_WORK_EXAMPLES, drawGasWorkExample } from '@/lib/gasWorkModels.js';
import { WET_ROOM_EXAMPLES, WET_ROOM_INSPECTION, drawWetRoomExample } from '@/lib/wetRoomWorkModels.js';
import { CEILING_INSPECTION, CEILING_WORK_EXAMPLES, drawCeilingWorkExample } from '@/lib/ceilingWorkModels.js';
import { LIGHTING_INSPECTION, LIGHTING_WORK_EXAMPLES, drawLightingWorkExample } from '@/lib/lightingWorkModels.js';
import { SERVICE_EQUIPMENT_EXAMPLES, SERVICE_EQUIPMENT_INSPECTION, drawServiceEquipmentExample } from '@/lib/serviceEquipmentWorkModels.js';
import { ROOF_WORK_EXAMPLES, ROOF_WORK_INSPECTION, drawRoofWorkExample } from '@/lib/roofWorkModels.js';
import { FINISH_WORK_EXAMPLES, FINISH_WORK_INSPECTION, drawFinishWorkExample } from '@/lib/finishWorkModels.js';
import { STRUCTURE_WORK_EXAMPLES, STRUCTURE_WORK_INSPECTION, drawStructureWorkExample } from '@/lib/structureWorkModels.js';
import { DEMOLITION_WORK_EXAMPLES, DEMOLITION_WORK_INSPECTION, drawDemolitionWorkExample } from '@/lib/demolitionWorkModels.js';
import { SITE_WORK_EXAMPLES, SITE_WORK_INSPECTION, drawSiteWorkExample } from '@/lib/siteWorkModels.js';
import { PLUMBING_WORK_EXAMPLES, PLUMBING_WORK_INSPECTION, drawPlumbingWorkExample } from '@/lib/plumbingWorkModels.js';

export const WORK_INSPECTION = {
  ...CLIMATE_INSPECTION, ...HEATING_INSPECTION, ...GAS_INSPECTION,
  ...WET_ROOM_INSPECTION, ...CEILING_INSPECTION, ...LIGHTING_INSPECTION, ...SERVICE_EQUIPMENT_INSPECTION, ...ROOF_WORK_INSPECTION, ...FINISH_WORK_INSPECTION, ...STRUCTURE_WORK_INSPECTION, ...DEMOLITION_WORK_INSPECTION, ...SITE_WORK_INSPECTION, ...PLUMBING_WORK_INSPECTION,
};

const drawingScenes = {
  pillar: { element: 'pilar-luz' }, fence: { element: 'cerco' }, subfloor: { element: 'contrapiso-cascote' }, screed: { element: 'carpeta-cementicia' }, 'cement-finish': { element: 'alisado-cemento' }, tiles: { element: 'piso-ceramico' }, roof: { element: 'techo-chapa' }, foundation: { element: 'zapata-aislada' }, column: { element: 'columna' }, slab: { element: 'losa-maciza' }, beam: { element: 'viga' }, 'strip-foundation': { element: 'zapata-corrida' },
  'brick-wall': { wall: 'ladrillo-comun' }, 'hollow-wall': { wall: 'ceramico-hueco' }, 'block-wall': { wall: 'bloque-hormigon' }, drywall: { wall: 'tabique-yeso-simple' }, 'drywall-double': { wall: 'tabique-yeso-doble' }, 'drywall-insulated': { wall: 'tabique-acustico' }, 'drywall-rh': { wall: 'tabique-humedo' }, 'drywall-half': { wall: 'tabique-yeso-simple', height: 1.1 }, 'wall-finish': { wall: 'ladrillo-comun', finish: 'full' }, 'plaster-wall': { wall: 'ladrillo-comun', finish: 'rough' },
  'door-install': { wall: 'ladrillo-comun', finish: 'full', opening: { type: 'door', variant: 'door-hinged', open: 32 } },
  'window-install': { wall: 'ladrillo-comun', finish: 'rough', opening: { type: 'window', variant: 'window-sliding', open: 38, glazing: 'dvh' } },
};
const customIds = `ac-install ac-maintenance ac-preinstall ac-removal baseboard basin bath bath-accessories bidet breaker-mount cable-tray carpet ceiling ceiling-fan cement-wall cistern concrete-demolition concrete-tank concrete-wall conduit-surface conduit-wall countertop deck documentation downpipe drain-chamber drain-maintenance drain-network drywall-frame earthing electric-buried electric-control electric-panel excavation extinguisher faucet faucet-repair flat-roof floor-removal gas-heater gas-network gas-regulator gas-valve generator glazing green-roof grid-ceiling hcca-wall heater-maintenance hood hydrant infiltration inspection instant-heater insulation intercom joinery-paint kitchen-cabinet landscape lighting pavers pendant-light pipe-repair plaster-removal pressure-test pump railing reinforcement rooftop-ac septic service-time sink site-cleaning site-fence site-hut site-layout site-sign skip soak-pit solar-heater stairs steel-frame stove switch-outlet tank tank-float tank-maintenance tile-roof tiled-wall toilet tube-light tv-mount wall-chase wall-demolition wardrobe washer water-buried water-heater water-network water-valve waterproof-wall wood-ceiling wood-floor`.split(' ');
export const WORK_SCENE_IDS = [...Object.keys(drawingScenes), ...customIds];

function drawingModel(spec) {
  let project = createHouseDrawing();
  if (spec.element) project = addDrawingElement(project, spec.element, [0, 0]);
  else {
    project = addDrawingWalls(project, [[[0, 0], [3, 0]], [[3, 0], [3, 1.2]]]);
    project = normalizeHouseDrawing({ ...project, walls: project.walls.map((wall) => ({ ...wall, height: spec.height || 2.4, thickness: drawingWallSystem(spec.wall).thickness, construction: { system: spec.wall, finish: spec.finish || 'none' } })) });
    if (spec.opening) {
      const { type, variant, open, glazing } = spec.opening;
      project = addDrawingOpening(project, project.walls[0].id, [1.5, 0], type, variant);
      const wall = project.walls[0], opening = wall.openings[0];
      project = updateDrawingOpening(project, wall.id, opening.id, { assembly: { ...opening.assembly, open, glazing } });
    }
  }
  return buildHouseDrawingModel(calculateHouseDrawing(project), { showLot: false });
}

export function buildWorkScene(id) {
  if (!WORK_SCENE_IDS.includes(id)) throw new Error('Trabajo sin escena definida');
  if (drawingScenes[id]) return drawingModel(drawingScenes[id]);
  const c = createMaterialPrimitives({ shape: 'workScene', material: 'white' });
  const { box, round, cyl, rod, path, surface, mat } = c;
  const concrete = surface('concrete'), steel = surface('steel'), white = surface('white'), dark = surface('rubber'), wood = surface('wood');
  const material = (key, size, p, rotation = [0, 0, 0]) => {
    const item = MATERIALS_CATALOG.find((row) => row.id === key);
    if (!item) throw new Error(`Work scene material missing: ${key}`);
    const model = buildMaterialModel(getMaterialVisual(item));
    const extent = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    model.scale.setScalar(size / Math.max(extent.x, extent.y, extent.z)); model.position.set(...p); model.rotation.set(...rotation); c.model.add(model); return model;
  };
  const floor = (color = concrete) => box([3.2, .1, 2.1], [0, -.15, 0], color);
  const wall = (color = surface('gypsum', '#dedbd2')) => box([2.9, 2, .1], [0, .9, -.58], color);
  const furnishing = (type, dimensions, position, { showInterior = false, angle = 0 } = {}) => {
    const model = buildFurnitureModel(createFurniture(type, dimensions), { showInterior });
    model.position.set(...position);
    model.rotation.y = angle;
    c.model.add(model);
  };
  try {
    if (WET_ROOM_EXAMPLES.includes(id)) {
      drawWetRoomExample(c, id);
    } else if (STRUCTURE_WORK_EXAMPLES.includes(id)) {
      drawStructureWorkExample(c, id);
    } else if (DEMOLITION_WORK_EXAMPLES.includes(id)) {
      drawDemolitionWorkExample(c, id);
    } else if (FINISH_WORK_EXAMPLES.includes(id)) {
      drawFinishWorkExample(c, id);
    } else if (ROOF_WORK_EXAMPLES.includes(id)) {
      drawRoofWorkExample(c, id);
    } else if (SERVICE_EQUIPMENT_EXAMPLES.includes(id)) {
      drawServiceEquipmentExample(c, id);
    } else if (GAS_WORK_EXAMPLES.includes(id)) {
      drawGasWorkExample(c, id);
    } else if (PLUMBING_WORK_EXAMPLES.includes(id)) {
      drawPlumbingWorkExample(c, id);
    } else if (BURIED_WATER_EXAMPLES.includes(id)) {
      drawBuriedWaterExample(c, id);
    } else if (CLIMATE_WORK_EXAMPLES.includes(id)) {
      drawClimateWorkExample(c, id);
    } else if (HEATING_WORK_EXAMPLES.includes(id)) {
      drawHeatingWorkExample(c, id);
    } else if (id === 'stove') {
      floor(); wall();
      furnishing('cocina', { width: 1.23, depth: .94, height: 1.34 }, [0, -.1, 0]);
    } else if (ELECTRICAL_WORK_EXAMPLES.includes(id)) {
      drawElectricalWorkExample(c, id);
    } else if (LIGHTING_WORK_EXAMPLES.includes(id)) {
      drawLightingWorkExample(c, id);
    } else if (['kitchen-cabinet', 'wardrobe', 'countertop'].includes(id)) {
      floor();
      wall();
      if (id === 'wardrobe') furnishing('placard', { width: 2.18, height: 1.84, depth: .68 }, [0, -.1, .005], { showInterior: true });
      else furnishing('bajomesada', { width: 2.32, depth: .77, height: .98 }, [0, -.1, .005]);
      if (id === 'kitchen-cabinet') furnishing('alacena', { width: 2.20, depth: .37, height: .50 }, [0, 1.27, -.37]);
    } else if (id === 'pavers') {
      c.model.add(buildPaving(2.9, 1.72, { thickness: .2, finish: 'pavers' }));
    } else if (CEILING_WORK_EXAMPLES.includes(id)) {
      drawCeilingWorkExample(c, id);
    } else if (id === 'glazing') {
      floor();
      material('aberturas-vidrio-laminado', 2.1, [0, 1, 0]);
    } else if (['documentation', 'service-time', 'inspection'].includes(id)) {
      box([2.8, .12, 1.7], [0, 0, 0], wood);
      if (id === 'documentation') { round([1.45, .07, 1.5], [-.4, .1, 0], mat('#61767b')); box([1.25, .015, 1.25], [-.4, .15, 0], white); for (let i = 0; i < 6; i++) box([.75 + i % 2 * .25, .005, .015], [-.4, .16, -.4 + i * .16], mat('#88989b')); box([.4, .07, .13], [-.4, .2, -.67], steel); rod([.55, .15, -.5], [1.05, .15, .45], .03, mat('#d38d3f')); }
      else if (id === 'service-time') { material('seguridad-casco-de-seguridad', .95, [-.6, .45, 0]); cyl(.5, .12, [.65, .58, .1], white, [0, 0, 1]); rod([.65, .58, .18], [.65, .94, .18], .018, dark); rod([.65, .58, .18], [.95, .45, .18], .018, dark); }
      else { round([.7, 1.05, .2], [-.5, .56, .1], mat('#bd8a42')); box([.48, .3, .025], [-.5, .84, .22], mat('#92ac9c')); cyl(.17, .04, [-.5, .45, .23], dark, [0, 0, 1]); for (const x of [-.65, -.35]) path([[x, .1, .17], [x + .8, .05, .3], [x + 1.2, .15, .1]], .02, x < -.5 ? dark : mat('#b45a50')); }
    } else if (SITE_WORK_EXAMPLES.includes(id)) {
      drawSiteWorkExample(c, id);
    } else throw new Error(`Work scene not implemented: ${id}`);
    const model = c.finish();
    model.userData.workScene = id;
    const detail = WORK_INSPECTION[id];
    if (detail) {
      model.updateMatrixWorld(true);
      model.userData.inspectionBounds = new THREE.Box3().setFromObject(model.getObjectByName(detail.target));
      model.userData.inspectionDirection = detail.direction;
    }
    return model;
  } catch (error) { disposeMaterialModel(c.model); c.disposeUnused(); throw error; }
}
