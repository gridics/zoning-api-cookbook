import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LocationSearchTextbox } from '../react-location-search/LocationSearchTextbox.jsx';
import { createClient } from '../browser-location-autocomplete/client.mjs';
import { createZoningClient } from './zoning-client.mjs';
import { formatMeasurement, formatState } from './zoning-projection.mjs';
import { singlePropertyClient } from './zoning-selection.mjs';
import './style.css';

const fixture = import.meta.env.VITE_FIXTURE !== 'false';
const defaultLocationClient = createClient({
  fixture,
  baseUrl: import.meta.env.VITE_GRIDICS_API_BASE_URL,
  publishableToken: import.meta.env.VITE_GRIDICS_PUBLISHABLE_TOKEN
});
const defaultZoningClient = createZoningClient({
  fixture,
  proxyUrl: import.meta.env.VITE_ZONING_PROXY_URL || '/api/zoning',
  unitSystem: import.meta.env.VITE_GRIDICS_UNIT_SYSTEM || 'imperial'
});

export function App({ apiClient = defaultLocationClient, zoningClient = defaultZoningClient }) {
  const locationClient = useMemo(() => singlePropertyClient(apiClient), [apiClient]);
  const [property, setProperty] = useState(null);
  const [zoning, setZoning] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const requestVersion = useRef(0);
  const pendingRequest = useRef(null);

  useEffect(() => () => {
    requestVersion.current += 1;
    pendingRequest.current?.abort();
  }, []);

  function clearProperty() {
    requestVersion.current += 1;
    pendingRequest.current?.abort();
    pendingRequest.current = null;
    setProperty(null);
    setZoning(null);
    setError('');
    setLoading(false);
  }

  async function onResolved(next) {
    const version = ++requestVersion.current;
    pendingRequest.current?.abort();
    const controller = new AbortController();
    pendingRequest.current = controller;
    const isCurrent = () => requestVersion.current === version && !controller.signal.aborted;
    setProperty(next);
    setZoning(null);
    setError('');
    setLoading(true);
    try {
      const result = await zoningClient.getZoning(next, { signal: controller.signal });
      if (isCurrent()) setZoning(result);
    } catch (e) {
      if (isCurrent()) setError(e instanceof Error ? e.message : 'Unable to load zoning.');
    } finally {
      if (isCurrent()) {
        pendingRequest.current = null;
        setLoading(false);
      }
    }
  }

  const coords = useMemo(() => property?.geometry?.coordinates?.join(', ') ?? 'Not returned', [property]);

  return <main>
    <header className="hero">
      <p className="eyebrow">Gridics developer example</p>
      <h1>Zoning Explorer</h1>
      <p>Resolve an address or APN, inspect the canonical parcel, then present zoning and development facts without exposing a secret API key in the browser.</p>
    </header>

    <section className="search-card">
      <LocationSearchTextbox apiClient={locationClient} onResolved={onResolved} onClear={clearProperty} />
    </section>

    <div className="grid">
      <section className="panel" aria-label="Property">
        <h2>Property</h2>
        {property ? <dl>
          <dt>Address</dt><dd>{property.properties.full_address}</dd>
          <dt>Parcel</dt><dd>{property.properties.parcel_id ?? 'Not returned'}</dd>
          <dt>APN</dt><dd>{property.properties.apn ?? 'Not returned'}</dd>
          <dt>Coordinates</dt><dd>{coords}</dd>
          <dt>County / region</dt><dd>{property.properties.context?.county?.name ?? '—'} / {property.properties.context?.region?.name ?? '—'}</dd>
          <dt>County Place ID</dt><dd>{property.properties.context?.county?.id ?? 'Not returned'}</dd>
        </dl> : <p>Search and select a property to begin.</p>}
      </section>

      <section className="panel zoning" aria-label="Zoning">
        <h2>Zoning</h2>
        {loading && <p role="status">Loading zoning…</p>}
        {error && <p role="alert">{error}</p>}
        {zoning && <ZoningDetails zoning={zoning} />}
        {!zoning && !loading && !error && <p>Zoning appears after property resolution.</p>}
      </section>
    </div>
  </main>;
}

function MeasurementCards({ values }) {
  return <div className="facts">{(values ?? []).map(({ label, measurement, requireUnit }) => <div key={label}>
    <span>{label}</span><strong>{formatMeasurement(measurement, requireUnit)}</strong>
  </div>)}</div>;
}

function StateLabel({ zoning, group }) {
  return <small className="group-state">{formatState(zoning.resourceStates?.[group])}</small>;
}

function SourceBuilding({ building, index, zoning }) {
  const districts = building.districts ?? [];
  return <section className="source-building">
    <h3>Source building {building.id ?? `#${index + 1}`}</h3>
    <div className="district"><span>Districts</span><strong>{districts.map(district => district.code).filter(Boolean).join(' · ') || 'Not returned'}</strong></div>
    {districts.map((district, i) => <p key={i}>{[district.description, district.jurisdiction].filter(Boolean).join(' · ')}</p>)}
    {!!building.overlays?.length && <p>Overlays: {building.overlays.map(overlay => `${overlay.code ?? overlay.name ?? 'Unlabelled overlay'}${overlay.classification ? ` (${overlay.classification})` : ''}`).join(' · ')}</p>}
    {building.codeName && <p>{building.codeUrl ? <a href={building.codeUrl} target="_blank" rel="noreferrer">{building.codeName}</a> : building.codeName}</p>}
    <h4>Standards <StateLabel zoning={zoning} group="standards" /></h4>
    <MeasurementCards values={building.standards} />
    <h4>Setbacks <StateLabel zoning={zoning} group="setbacks" /></h4>
    <MeasurementCards values={building.setbacks} />
    <h4>Development capacity <StateLabel zoning={zoning} group="development_capacity" /></h4>
    <MeasurementCards values={building.development} />
    <p className="group-state">Capacity is a source-building alternative, not an additive parcel entitlement.</p>
    <h4>Use allowance summary <StateLabel zoning={zoning} group="uses" /></h4>
    {building.useSummary == null ? <p>Not returned</p> : <p>
      Allowed: {building.useSummary.allowed ?? 'Not returned'} · Not allowed: {building.useSummary.notAllowed ?? 'Not returned'} · Total records: {building.useSummary.total ?? 'Not returned'}
    </p>}
  </section>;
}

function ZoningDetails({ zoning }) {
  return <>
    {zoning.fixture && <p className="provenance">Synthetic fixture — not a live zoning determination</p>}
    <p className="group-state">Zoning: {formatState(zoning.resourceStates?.zoning)} · Units: {zoning.unitSystem ?? 'Not returned'} · Profile: {zoning.responseProfile ?? 'Not returned'}</p>
    {zoning.buildings == null ? <p>Source building data not returned.</p> : zoning.buildings.length ?
      zoning.buildings.map((building, index) => <SourceBuilding key={`${building.id ?? 'building'}-${index}`} building={building} index={index} zoning={zoning} />) :
      <p>No source building records returned.</p>}
    <h3>Parcel use records <StateLabel zoning={zoning} group="uses" /></h3>
    {zoning.uses == null ? <p>Not returned</p> : zoning.uses.length === 0 ? <p>No use records returned.</p> :
      <details className="use-records"><summary>Show {zoning.uses.length} returned use records</summary>
        <ul>{zoning.uses.map((use, index) => <li key={`${use.id ?? 'use'}-${index}`}><strong>{use.label ?? use.id ?? 'Unlabelled use'}</strong>: {use.permission ?? 'Not returned'}{use.buildingId != null && ` (source building ${use.buildingId})`}{use.description && <span> — {use.description}</span>}</li>)}</ul>
      </details>}
    {zoning.source?.name && <p>Code source: {zoning.source.url ? <a href={zoning.source.url} target="_blank" rel="noreferrer">{zoning.source.name}</a> : zoning.source.name}</p>}
    <p className="provenance">Source updated: {zoning.source?.updatedAt ?? 'Not returned'} · Request ID: {zoning.requestId}</p>
  </>;
}
