import { useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus2 } from 'lucide-react';
import PipeNetworkViewer3D from '@/components/urbanfix/PipeNetworkViewer3D.jsx';
import { buildPipeNetwork, createCollectorQuote, DEFAULT_PIPE_NETWORK, MAX_NETWORK_OUTLETS, NETWORK_DIAMETERS, normalizePipeNetwork } from '@/lib/pipeNetwork.js';
import { calculateAreaMaterials, measureConstructionPanel } from '@/lib/constructionMaterialCalculation.js';
import { getNisnovichMaterialRules, getNisnovichSystem } from '@/lib/nisnovichMaterialTables.js';
import { DETAIL_FAMILIES, SYSTEM_CALCULATORS } from '@/lib/constructionSystems.js';
import { calculateDrywallMaterials, DRYWALL_SYSTEM_IDS } from '@/lib/drywallMaterials.js';
import { request } from './bridge.js';

const format = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3 });
const number = (text) => /^\d+(?:[.,]\d+)?$/.test(text.trim()) ? Number(text.replace(',', '.')) : NaN;

function Card({ title, children }) {
  return <section className="quick-card"><h2>{title}</h2>{children}</section>;
}

function Metrics({ values }) {
  return <dl className="quick-metrics" aria-live="polite">
    {values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>;
}

function Materials({ rows }) {
  return <ul className="quick-materials">
    {rows.map((row) => {
      const quantity = row.unit === 'u' ? Math.ceil(row.exactRequired ?? row.quantity) : row.quantity;
      const unit = row.unit === 'unidades' && quantity === 1 ? 'unidad' : row.unit;
      return <li key={row.key || row.id || row.name}>
        <div><strong>{row.name}</strong>{row.measure && <small>{row.measure}</small>}</div>
        <span>{format.format(quantity)} {unit}</span>
      </li>;
    })}
  </ul>;
}

function CommittedInput({ label, value, normalize, onCommit, numeric = false }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  const commit = () => {
    const next = normalize(draft) ?? value;
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };
  return <label className="field">{label}<input inputMode={numeric ? 'numeric' : 'text'}
    value={draft} maxLength={numeric ? 5 : 50} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>;
}

function PipeDimension({ label, value, min, max, onCommit }) {
  return <CommittedInput label={label} value={value} numeric onCommit={onCommit}
    normalize={(raw) => {
      const parsed = number(raw);
      return Number.isFinite(parsed) ? Math.round(Math.max(min, Math.min(max, parsed))) : undefined;
    }} />;
}

function DiameterField({ label, value, max = 63, onChange }) {
  return <label className="field">{label}<select aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))}>
    {NETWORK_DIAMETERS.filter((d) => d <= max).map((d) => <option key={d} value={d}>{d} mm</option>)}
  </select></label>;
}

function Toggle({ label, checked, onChange }) {
  return <label className="field"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

export function CollectorCalculator({ embedded = false, countryCode = 'AR' } = {}) {
  const [config, setConfig] = useState(DEFAULT_PIPE_NETWORK);
  const [selected, setSelected] = useState(config.outlets[0].id);
  const [view, setView] = useState('Modelo 3D');
  const [quoteBusy, setQuoteBusy] = useState(false), [quoteError, setQuoteError] = useState('');
  const quotePending = useRef(false);
  const outletSequence = useRef(config.outlets.length);
  const network = useMemo(() => buildPipeNetwork(config), [config]);
  const outlet = config.outlets.find((item) => item.id === selected) || config.outlets[0];
  const main = (key, value) => setConfig((previous) => normalizePipeNetwork({ ...previous, [key]: value }));
  const branch = (key, value) => setConfig((previous) => normalizePipeNetwork({
    ...previous, outlets: previous.outlets.map((item) => item.id === outlet.id ? { ...item, [key]: value } : item),
  }));
  const addOutlet = () => {
    if (config.outlets.length >= MAX_NETWORK_OUTLETS) return;
    const id = `salida-${++outletSequence.current}`;
    setConfig((previous) => normalizePipeNetwork({ ...previous, outlets: [
      ...previous.outlets, { ...DEFAULT_PIPE_NETWORK.outlets[0], id, label: `Ramal ${outletSequence.current}` },
    ] }));
    setSelected(id);
  };
  const removeOutlet = () => {
    if (config.outlets.length <= 1) return;
    const outlets = config.outlets.filter((item) => item.id !== outlet.id);
    setConfig((previous) => normalizePipeNetwork({ ...previous, outlets: previous.outlets.filter((item) => item.id !== outlet.id) }));
    setSelected(outlets[0].id);
  };
  const startQuote = async () => {
    if (quotePending.current || countryCode !== 'AR') return;
    quotePending.current = true;
    setQuoteBusy(true); setQuoteError('');
    try {
      await request('collector-quote', createCollectorQuote(network));
    } catch (error) {
      setQuoteError(error instanceof Error ? error.message : 'No se pudo abrir el presupuesto.');
    } finally {
      quotePending.current = false;
      setQuoteBusy(false);
    }
  };

  const content = <div className="quick-panel">
    <Metrics values={[
      ['Ramales', config.outlets.length],
      ['Caño neto', `${format.format(network.pipeLength)} m`],
      ['Accesorios', network.nodes.filter((node) => node.shape !== 'pipe').length],
    ]} />
    <div className="quick-nav" role="group" aria-label="Vistas del cálculo del colector">
      {['Medidas', 'Modelo 3D', 'Materiales'].map((label) => <button type="button" key={label}
        aria-pressed={view === label} onClick={() => setView(label)}>{label}</button>)}
    </div>
    {view === 'Medidas' && <>
      <Card title="Troncal">
        <DiameterField label="Diámetro principal" value={config.diameter} onChange={(value) => main('diameter', value)} />
        <div className="quick-fields">
          <PipeDimension label="Caño de entrada (mm)" value={config.inletLength} min={80} max={2000} onCommit={(v) => main('inletLength', v)} />
          <PipeDimension label="Caño entre tees (mm)" value={config.spacing} min={80} max={1500} onCommit={(v) => main('spacing', v)} />
        </div>
        <Toggle label="Llave de corte principal" checked={config.mainValve} onChange={(v) => main('mainValve', v)} />
        <Toggle label="Unión desmontable principal" checked={config.mainUnion} onChange={(v) => main('mainUnion', v)} />
      </Card>
      <Card title="Ramales">
        <div className="quick-nav quick-outlets" role="group" aria-label="Elegir ramal">
          {config.outlets.map((item) => <button type="button" key={item.id} aria-pressed={outlet.id === item.id}
            onClick={() => setSelected(item.id)}>{item.label}</button>)}
        </div>
        <div key={outlet.id}>
          <CommittedInput label="Destino del ramal" value={outlet.label} normalize={(v) => v.trim() || undefined} onCommit={(v) => branch('label', v)} />
          <div className="quick-fields">
            <DiameterField label="Diámetro de salida" value={outlet.diameter} max={config.diameter} onChange={(v) => branch('diameter', v)} />
            <PipeDimension label="Caño del ramal (mm)" value={outlet.length} min={120} max={2000} onCommit={(v) => branch('length', v)} />
          </div>
          <label className="field">Terminación<select aria-label="Terminación" value={outlet.end} onChange={(e) => branch('end', e.target.value)}>
            <option value="libre">Salida libre</option><option value="codo">Codo de 90°</option><option value="tapon">Tapón</option>
          </select></label>
          {outlet.end === 'codo' && <label className="field">Orientación del codo<select aria-label="Orientación del codo" value={outlet.turn} onChange={(e) => branch('turn', e.target.value)}>
            <option value="derecha">Derecha</option><option value="izquierda">Izquierda</option>
          </select></label>}
          <Toggle label="Llave de corte del ramal" checked={outlet.valve} onChange={(v) => branch('valve', v)} />
          <Toggle label="Unión desmontable del ramal" checked={outlet.union} onChange={(v) => branch('union', v)} />
        </div>
        <div className="quick-nav quick-outlets">
          <button type="button" disabled={config.outlets.length >= MAX_NETWORK_OUTLETS} onClick={addOutlet}>Agregar ramal</button>
          <button type="button" disabled={config.outlets.length <= 1} onClick={removeOutlet}>Quitar ramal</button>
        </div>
      </Card>
    </>}
    {view === 'Modelo 3D' && <div className="quick-viewer">
      <PipeNetworkViewer3D network={network} selectedId={outlet.id} onSelect={setSelected} />
    </div>}
    {view === 'Materiales' && <Card title="Materiales del colector">
      <Materials rows={network.materials} />
      <div className="collector-quote-action">
        <button className="primary" type="button" onClick={() => void startQuote()}
          disabled={quoteBusy || countryCode !== 'AR' || network.issues.length > 0 || !network.materials.length}>
          <FilePlus2 size={17} aria-hidden="true" />{quoteBusy ? 'Abriendo presupuesto…' : 'Agregar al presupuesto'}
        </button>
        <p className="muted">{countryCode === 'AR' ? 'Abre un presupuesto nuevo con las cantidades y los precios pendientes.' : 'El editor de presupuestos de la app trabaja en ARS.'}</p>
        {quoteError && <p role="alert" className="error">{quoteError}</p>}
      </div>
    </Card>}
    {network.issues.length > 0 && <p role="alert" className="error">{network.issues.join(' ')}</p>}
    <p className="muted">Cómputo geométrico del colector PP-R. Los tramos son longitudes libres. Las inserciones y el dimensionamiento hidráulico se verifican aparte.</p>
  </div>;
  return embedded ? content : <div className="app mobile-original"><main className="surface">{content}</main></div>;
}

const wallTypes = DETAIL_FAMILIES.filter((group) => ['medianeras', 'tabiques'].includes(group.id))
  .flatMap((group) => group.details).filter((detail) =>
    getNisnovichSystem(detail.id) || DRYWALL_SYSTEM_IDS.has(detail.id) || SYSTEM_CALCULATORS[detail.id]);
const wallFields = [
  ['length', 'Largo del muro (m)'], ['height', 'Altura del muro (m)'],
  ['openings', 'Aberturas a descontar (m²)'], ['waste', 'Merma (%)'],
];

export function WallMaterialsCalculator() {
  const [systemId, setSystem] = useState('ceramico-hueco');
  const [raw, setRaw] = useState({ length: '4', height: '2,6', openings: '0', waste: '5' });
  const [mortar, setMortar] = useState('lime-cement'), [finish, setFinish] = useState('none');
  const values = Object.fromEntries(wallFields.map(([key]) => [key, number(raw[key])]));
  const { length, height, openings, waste } = values;
  const valid = Object.values(values).every(Number.isFinite) && Number.isFinite(length * height)
    && length > 0 && height > 0 && openings < length * height && waste <= 30;
  const panel = valid ? measureConstructionPanel(values) : null;
  const documented = getNisnovichMaterialRules(systemId, { mortar, finish, waterproof: false });
  const drywall = DRYWALL_SYSTEM_IDS.has(systemId);
  const detail = wallTypes.find((item) => item.id === systemId);
  const rows = !panel ? [] : drywall
    ? calculateDrywallMaterials({ detailId: systemId, length, height, purchaseArea: panel.purchaseArea, perimeter: panel.perimeter, waste })
    : calculateAreaMaterials(documented?.rules || SYSTEM_CALCULATORS[systemId], panel);

  return <div className="app mobile-original"><main className="surface"><div className="quick-panel">
    <Card title="Tipo de muro">
      <label className="field">Sistema constructivo<select aria-label="Sistema constructivo" value={systemId} onChange={(e) => setSystem(e.target.value)}>
        {wallTypes.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <p className="muted">{documented ? `Pieza ${documented.system.pieceSize} · Junta ${format.format(documented.system.jointCm)} cm` : detail.thickness}</p>
    </Card>
    <Card title="Medidas del paño">
      <div className="quick-fields">{wallFields.map(([key, label]) => <label className="field" key={key}>{label}
        <input value={raw[key]} inputMode="decimal" maxLength={12}
          onChange={(e) => setRaw((previous) => ({ ...previous, [key]: e.target.value }))} />
      </label>)}</div>
      {documented && <details className="quick-details"><summary>Mezcla y revoque</summary>
        <label className="field">Mortero de asiento<select aria-label="Mortero de asiento" value={mortar} onChange={(e) => setMortar(e.target.value)}>
          <option value="lime-cement">Cal y cemento Portland</option><option value="masonry-cement">Cemento de albañilería</option>
        </select></label>
        <label className="field">Terminación<select aria-label="Terminación" value={finish} onChange={(e) => setFinish(e.target.value)}>
          <option value="none">Solo mampostería</option><option value="rough">Revoque grueso en ambas caras</option>
          <option value="full">Revoque grueso y fino en ambas caras</option>
        </select></label>
      </details>}
    </Card>
    {panel ? <>
      <Metrics values={[
        ['Superficie bruta', `${format.format(panel.grossArea)} m²`],
        ['Superficie neta', `${format.format(panel.netArea)} m²`],
        ['Con merma', `${format.format(panel.purchaseArea)} m²`],
      ]} />
      <Card title="Materiales estimados"><Materials rows={rows} /></Card>
    </> : <p role="status" className="error">Ingresá largo y altura mayores a cero, aberturas menores al área del muro y una merma de 0 a 30%.</p>}
    <p className="muted">Cómputo orientativo del paño. Fundaciones, refuerzos y dinteles se calculan aparte.</p>
  </div></main></div>;
}
