import React from 'react';
import { createServer } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from './App.jsx';
import { createZoningClient } from './zoning-client.mjs';
import { createZoningMiddleware } from './zoning-server.mjs';
import { ZONING_GROUPS } from './zoning-projection.mjs';

// Synthetic public response, not a real customer or parcel. Actual requests run
// only between two transient loopback servers. The upstream fetch dependency
// redirects locally *inside this test*, not in the application.
const fakeKey = 'fixture_key_not_secret';
const selection = {parcel_id: 'parcel_example_001', place_id: 'place_example_county', unit_system: 'metric'};
const property = {
  properties: {full_address: '100 Example Ave', parcel_id: selection.parcel_id, apn: '000000000001',
    context: {county: {id: selection.place_id, name: 'Example County'}}},
  geometry: {coordinates: [-80, 25]},
};
const response = {
  data: {
    identity: {id: selection.parcel_id, place_id: selection.place_id},
    buildings: [
      {id: 'alpha', zoning: {districts: [{code: 'SYN-R', description: 'Synthetic district'}]},
        standards: {max_height: {state: 'available', value: 18.288, units: 'm'}},
        setbacks: {primary_frontage: {state: 'conditional', value: [0,5], units: 'm'}},
        development_capacity: {max_building_area: {state: 'available', value: 0, units: 'sqm', source_path: 'synthetic.capacity'}},
        uses: {allowed: 0, not_allowed: 1, total: 1}},
      {id: 'beta', zoning: {districts: [{code: 'SYN-C'}]},
        standards: {max_height: {state: 'not_regulated'}},
        development_capacity: {max_building_area: {state: 'not_available', units: 'sqm', source_path: 'synthetic.capacity'}}},
    ],
    uses: [{id: 'synthetic-use', building_id: 'alpha', name: 'Synthetic use', permission: 'conditional'}],
    zoning_code: {name: 'Synthetic public code', regulation_url: 'https://example.com/code'},
    calculation_provenance: {last_updated: '2026-01-01'},
  },
  meta: {request_id: 'fixture-request', response_profile: 'expanded', unit_system: 'metric',
    included_groups: [...ZONING_GROUPS], selected_fields: [],
    resource_states: {zoning: 'available', standards: 'available', setbacks: 'conditional', uses: 'available', development_capacity: 'available'}},
};

const openServers = [];
afterEach(async () => {
  cleanup();
  await Promise.all(openServers.splice(0).map(server => new Promise(resolve => {
    server.close(resolve); server.closeAllConnections();
  })));
});
async function start(handler) {
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  openServers.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}
async function setup({ upstreamStatus = 200, payload = response, apiKey = fakeKey, redirect = false } = {}) {
  const calls = [];
  const upstream = await start((req, res) => {
    calls.push({url: req.url, headers: req.headers});
    if (redirect) { res.writeHead(302, {Location: '/redirect-target'}); res.end(); return; }
    res.writeHead(upstreamStatus, {'Content-Type': 'application/json'});
    res.end(JSON.stringify(payload));
  });
  const fetcher = vi.fn((url, options) => {
    // Any upstream URL constructed by the adapter must use its single public origin.
    expect(url.origin).toBe('https://api.gridics.com');
    return fetch(new URL(url.pathname + url.search, upstream), options);
  });
  const middleware = createZoningMiddleware({apiKey, fetcher});
  const proxy = await start((req,res) => middleware(req,res,() => { res.writeHead(404); res.end(); }));
  return {proxy: `${proxy}/api/zoning`, calls, fetcher};
}
function post(proxy, body, headers = {}) {
  return fetch(proxy, {method: 'POST', headers: {'Content-Type': 'application/json', ...headers}, body: JSON.stringify(body)});
}

describe('Zoning Explorer and its local HTTP adapter', () => {
  it('runs a selected parcel through the server and renders every source building with typed values', async () => {
    const {proxy, calls, fetcher} = await setup();
    const apiClient = {
      suggest: async () => ({suggestions:[{gridics_id: 'fixture-one', name: '100 Example Ave'}]}),
      retrieve: async () => ({features:[property]}),
    };
    render(<App apiClient={apiClient} zoningClient={createZoningClient({fixture: false, proxyUrl: proxy, unitSystem: 'metric'})} />);
    fireEvent.change(screen.getByRole('combobox'), {target:{value:'100 Example'}});
    fireEvent.click(await screen.findByRole('option', {name:'100 Example Ave'}));
    await screen.findByText('SYN-R');
    expect(screen.getByText('SYN-C')).toBeTruthy();
    expect(screen.getByText('18.288 m')).toBeTruthy();
    expect(screen.getByText('Conditional (0 / 5 m)')).toBeTruthy();
    expect(screen.getByText('0 sqm')).toBeTruthy();
    expect(screen.getByText('Not regulated')).toBeTruthy();
    expect(screen.getByText(/Allowed: 0/)).toBeTruthy();
    expect(screen.getByText('Show 1 returned use records')).toBeTruthy();
    expect(screen.getByText('Synthetic use')).toBeTruthy();
    expect(screen.getByText(/Request ID: fixture-request/)).toBeTruthy();
    expect(screen.queryByText('Synthetic fixture — not a live zoning determination')).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(1);
    const url = new URL(calls[0].url, 'https://example.com');
    expect(url.pathname).toBe('/v2/parcels/parcel_example_001');
    expect(url.searchParams.get('place_id')).toBe(selection.place_id);
    expect(url.searchParams.get('unit_system')).toBe('metric');
    expect(url.searchParams.get('response_profile')).toBe('expanded');
    expect(url.searchParams.getAll('include')).toEqual(ZONING_GROUPS);
    expect(calls[0].headers['x-api-key']).toBe(fakeKey);
    expect(document.body.textContent).not.toContain(fakeKey);
  });

  it('rejects malformed, arbitrary, and cross-origin requests without calling the API', async () => {
    const {proxy, fetcher} = await setup();
    for (const body of [
      {...selection, place_id: ''}, {...selection, parcel_id: '..'}, {...selection, parcel_id: 'test/foreign'},
      {...selection, unit_system: 'unknown'}, {...selection, endpoint: 'https://example.com'},
    ]) expect((await post(proxy, body)).status).toBe(400);
    expect((await post(proxy, selection, {Origin: 'https://example.com'})).status).toBe(403);
    expect((await fetch(proxy)).status).toBe(405);
    expect((await fetch(proxy, {method:'POST', body:'not json'})).status).toBe(415);
    expect((await post(proxy, {...selection, parcel_id: 'a'.repeat(3000)})).status).toBe(413);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([401,403,404,429,503])('preserves public API status %s without provider response leakage', async status => {
    const {proxy, calls} = await setup({upstreamStatus: status, payload: {message: 'fixture upstream detail', value: fakeKey}});
    const result = await post(proxy, selection);
    expect(result.status).toBe(status);
    expect(result.headers.get('cache-control')).toBe('no-store');
    const content = await result.text();
    expect(content).not.toContain(fakeKey);
    expect(content).not.toContain('fixture upstream detail');
    expect(calls).toHaveLength(1); // No automatic upstream retry, including 429/503.
  });

  it('does not send credentials when an API key has not been configured', async () => {
    const {proxy, fetcher} = await setup({apiKey: ''});
    expect((await post(proxy, selection)).status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects a response that belongs to a different county', async () => {
    const mismatched = structuredClone(response);
    mismatched.data.identity.place_id = 'place_other_county';
    const {proxy, calls} = await setup({payload: mismatched});
    expect((await post(proxy, selection)).status).toBe(502);
    expect(calls).toHaveLength(1);
  });

  it('does not follow a credentialed upstream redirect', async () => {
    const {proxy, calls} = await setup({redirect: true});
    expect((await post(proxy, selection)).status).toBe(502);
    expect(calls).toHaveLength(1);
  });
});
