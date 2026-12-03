import * as THREE from 'three';
import { createMaterialPrimitives } from '@/lib/materialModelPrimitives.js';
import { createHouseDrawing, addDrawingElement, addDrawingOpening, addDrawingWalls, normalizeHouseDrawing, calculateHouseDrawing, updateDrawingOpening } from '@/lib/houseDrawing.js';
import { buildHouseDrawingModel } from '@/lib/houseDrawingModel.js';
import { drawingWallSystem } from '@/lib/houseDrawingConstruction.js';
import { disposeMaterialModel } from '@/lib/constructionMaterialModel.js';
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
import { JOINERY_WORK_EXAMPLES, JOINERY_WORK_INSPECTION, drawJoineryWorkExample } from '@/lib/joineryWorkModels.js';
import { TECHNICAL_WORK_EXAMPLES, TECHNICAL_WORK_INSPECTION, drawTechnicalWorkExample } from '@/lib/technicalWorkModels.js';

export const WORK_INSPECTION = {
  ...CLIMATE_INSPECTION, ...HEATING_INSPECTION, ...GAS_INSPECTION,
  ...WET_ROOM_INSPECTION, ...CEILING_INSPECTION, ...LIGHTING_INSPECTION, ...SERVICE_EQUIPMENT_INSPECTION,
  ...ROOF_WORK_INSPECTION, ...FINISH_WORK_INSPECTION, ...STRUCTURE_WORK_INSPECTION, ...DEMOLITION_WORK_INSPECTION,
  ...SITE_WORK_INSPECTION, ...PLUMBING_WORK_INSPECTION, ...JOINERY_WORK_INSPECTION, ...TECHNICAL_WORK_INSPECTION,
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
    } else if (ELECTRICAL_WORK_EXAMPLES.includes(id)) {
      drawElectricalWorkExample(c, id);
    } else if (LIGHTING_WORK_EXAMPLES.includes(id)) {
      drawLightingWorkExample(c, id);
    } else if (id === 'pavers') {
      c.model.add(buildPaving(2.9, 1.72, { thickness: .2, finish: 'pavers' }));
    } else if (CEILING_WORK_EXAMPLES.includes(id)) {
      drawCeilingWorkExample(c, id);
    } else if (JOINERY_WORK_EXAMPLES.includes(id)) {
      drawJoineryWorkExample(c, id);
    } else if (TECHNICAL_WORK_EXAMPLES.includes(id)) {
      drawTechnicalWorkExample(c, id);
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
