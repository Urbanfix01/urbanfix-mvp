import { useEffect, useRef, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronRight, Search } from 'lucide-react';
import ConstructionSystemsPage from '@/pages/ConstructionSystemsPage.jsx';
import { ConstructionDraftOnlyContext, DesignCountryContext } from '@/components/urbanfix/DesignWorkspaceContext.jsx';
import { DETAIL_FAMILIES, DETAIL_FAMILY_GROUPS } from '@/lib/constructionSystems.js';
import previews from './constructionLibraryPreviews.json';
import { constructionLibraryTrades } from './constructionLibraryTrades.mjs';
import { CollectorCalculator } from './ProjectCalculators.jsx';
import WorkSceneViewer from './WorkSceneViewer.jsx';
import { request } from './bridge.js';
import ResidentialExamplesPanel from '@/components/urbanfix/ResidentialExamplesPanel.jsx';

const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const index = new Map([...DETAIL_FAMILIES, ...constructionLibraryTrades].map((family) => [family.id, family]));
const groupOverrides = { pilares: 'Electricidad', techos: 'Cubiertas y techos' };
const groups = new Map([['Plomería', []]]);
for (const { name, ids } of DETAIL_FAMILY_GROUPS) {
  for (const id of ids) {
    const group = groupOverrides[id] || (name === 'Pisos y cubiertas' ? 'Pisos y bases' : name);
    groups.set(group, [...(groups.get(group) || []), index.get(id)]);
  }
}
for (const entry of constructionLibraryTrades) {
  groups.set(entry.group, [...(groups.get(entry.group) || []), entry]);
}

function ConstructionFamilyCard({ entry, onOpen, term }) {
  const featured = entry.details.find((detail) => term && normalize(detail.name).includes(term)) || entry.details[0];
  return <article className="construction-family">
    <button type="button" className="construction-entry" aria-label={entry.label} onClick={() => onOpen(featured.id)}>
      <img className="construction-cover" src={previews[featured.id]} alt="" width="288" height="216" decoding="async" />
      <span><strong>{entry.label}</strong><small>{featured.name}</small></span>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
    {entry.details.length > 1 && <details className="construction-variants">
      <summary aria-label={`Ilustraciones de ${entry.label}`}>
        {entry.details.length} ilustraciones <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <ul className="construction-gallery" aria-label={`Detalles de ${entry.label}`}>
        {entry.details.map((detail) => <li key={detail.id}>
          {entry.type === 'reference' ? <button type="button" className="construction-reference-tile"
            aria-label={`Abrir ${detail.name}`} onClick={() => onOpen(detail.id)}>
            <img src={previews[detail.id]} alt="" width="288" height="216" decoding="async" loading="lazy" />
            <span className="construction-variant-name">{detail.name}</span>
          </button> : <figure>
            <img src={previews[detail.id]} alt="" width="288" height="216" decoding="async" loading="lazy" />
            <figcaption className="construction-variant-name">{detail.name}</figcaption>
          </figure>}
        </li>)}
      </ul>
    </details>}
  </article>;
}

function ReferenceDetail({ family, initialDetail }) {
  const [id, setId] = useState(initialDetail);
  const [showModel, setShowModel] = useState(false);
  const detail = family.details.find((item) => item.id === id) || family.details[0];
  return <main className="quick-panel" aria-label={family.label}>
    <header className="construction-detail-heading">
      <h1>{family.label}</h1>
      {family.details.length > 1 && <label className="construction-reference-select">
        Detalle
        <select value={detail.id} onChange={(event) => setId(event.target.value)}>
          {family.details.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>}
    </header>
    <div className="quick-nav" role="group" aria-label="Vista del detalle">
      <button type="button" aria-pressed={!showModel} onClick={() => setShowModel(false)}>Ilustración</button>
      <button type="button" aria-pressed={showModel} onClick={() => setShowModel(true)}>Modelo 3D</button>
    </div>
    {showModel ? <div className="quick-viewer"><WorkSceneViewer key={detail.scene} workId={detail.scene} /></div>
      : <figure className="construction-reference-image">
        <img src={previews[detail.id]} alt={detail.name} width="320" height="240" />
      </figure>}
    <section className="quick-card">
      <h2>{detail.name}</h2>
      <p className="muted">{detail.description}</p>
      <p className="muted mt-2">{family.notice || 'Modelo de referencia. Confirmá materiales y dimensiones con la documentación de obra.'}</p>
    </section>
  </main>;
}

export default function ConstructionLibrary() {
  const [selection, setSelection] = useState(null), [query, setQuery] = useState('');
  const [exampleId, setExampleId] = useState(null);
  const [rubro, setRubro] = useState('');
  const [country, setCountry] = useState('AR'), [error, setError] = useState('');
  const surface = useRef(null), actionPending = useRef(false);
  const family = index.get(selection?.familyId);
  const term = normalize(query.trim());
  const terms = term.split(/\s+/).filter(Boolean);
  const visible = [...groups].filter(([group]) => !rubro || rubro === group)
    .map(([group, entries]) => [group, entries.filter((entry) => {
      const text = normalize([group, entry.rubro, entry.label, entry.description,
        ...entry.details.map((detail) => `${detail.name} ${detail.description || ''}`)].join(' '));
      return terms.every((word) => text.includes(word));
    })])
    .filter(([, entries]) => entries.length > 0);
  const shownFamilies = visible.flatMap(([, families]) => families);
  const totalDetails = shownFamilies.reduce((count, item) => count + item.details.length, 0);
  useEffect(() => { surface.current?.scrollTo(0, 0); setError(''); }, [family]);

  const handoff = async (method, value) => {
    if (actionPending.current) return;
    actionPending.current = true;
    setError('');
    try { await request(method, value); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo abrir el contenido.'); }
    finally { actionPending.current = false; }
  };

  return <div className="app mobile-original construction-library"><div className="surface" ref={surface}>
    {exampleId ? <ResidentialExamplesPanel exampleId={exampleId} onSelect={setExampleId}
      back={<button type="button" className="outline" onClick={() => setExampleId(null)}>Volver a los detalles</button>} />
    : family ? <>
      <div className="construction-return"><button type="button" onClick={() => setSelection(null)}>
        <ArrowLeft size={17} aria-hidden="true" /> Volver a las familias
      </button></div>
      {error && <p role="alert" className="error">{error}</p>}
      {family.type === 'collector' ? <>
        <div className="quick-panel construction-collector-heading">
          <header className="construction-detail-heading">
            <h1>{family.label}</h1>
            <p>Configurá los ramales y consultá el cómputo de caños y accesorios.</p>
          </header>
        </div>
        <CollectorCalculator embedded />
      </> : family.type === 'reference' ? <ReferenceDetail family={family} initialDetail={selection.detailId} />
      : <DesignCountryContext.Provider value={[country, setCountry]}>
        <ConstructionDraftOnlyContext.Provider value>
          <MemoryRouter initialEntries={[`/diseno-y-obra/sistemas?detalle=${family.id}`]}>
            <ConstructionSystemsPage embedded
              onCatalogEntry={(entry, countryCode) => void handoff('construction-catalog', { ...entry, countryCode })}
              onQuoteAction={(payload, countryCode) => void handoff('construction-quote', {
                form: payload.form, items: payload.items, countryCode,
              })} />
          </MemoryRouter>
        </ConstructionDraftOnlyContext.Provider>
      </DesignCountryContext.Provider>}
    </> : <main className="quick-panel">
      <button type="button" className="outline" onClick={() => setExampleId('inicio')}>Ver viviendas de ejemplo</button>
      <label className="construction-search"><Search size={18} aria-hidden="true" />
        <input aria-label="Buscar detalle constructivo" placeholder="Buscá un sistema o detalle" value={query}
          onChange={(event) => setQuery(event.target.value)} maxLength={100} />
      </label>
      <label className="construction-rubro">
        Rubro
        <select aria-label="Rubro de detalles constructivos" value={rubro} onChange={(event) => setRubro(event.target.value)}>
          <option value="">Todos los rubros</option>
          {[...groups.keys()].map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <p className="muted" aria-live="polite">
        {shownFamilies.length} {shownFamilies.length === 1 ? 'familia' : 'familias'} · {totalDetails} {totalDetails === 1 ? 'detalle' : 'detalles'}
      </p>
      {visible.map(([name, families]) => <section className="construction-group" key={name}>
        <h2>{name}</h2>
        {families.map((entry) => <ConstructionFamilyCard key={entry.id} entry={entry} term={term}
          onOpen={(detailId) => setSelection({ familyId: entry.id, detailId })} />)}
      </section>)}
      {!visible.length && <p role="status" className="muted">No encontramos detalles con esa búsqueda.</p>}
    </main>}
  </div></div>;
}
