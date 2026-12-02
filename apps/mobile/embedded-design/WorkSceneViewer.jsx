import { useMemo } from 'react';
import Viewer from '@/components/urbanfix/SubfloorViewer3D.jsx';
import { WORK_INSPECTION, WORK_SCENE_IDS, buildWorkScene } from './workScenes.js';

const buildWork = (result) => buildWorkScene(result.workId);

export default function WorkSceneViewer({ workId }) {
  const result = useMemo(() => ({
    workId, system: { shortName: 'trabajo', viewerName: 'Trabajo' }, config: { excludedArea: 0 },
  }), [workId]);
  if (!WORK_SCENE_IDS.includes(workId)) return <p role="alert" className="error">No hay un modelo 3D disponible para este detalle.</p>;
  return <div data-work-scene={workId}>
    <Viewer result={result} modelBuilder={buildWork} hideBaseToggle hideLayerToggle
      dimensionLabel="Vista orientativa del trabajo" layerLabel="Escena de referencia, sin cantidades computadas"
      viewKey={workId} inspectionLabel={WORK_INSPECTION[workId]?.label} onDownload={() => {}} />
  </div>;
}
