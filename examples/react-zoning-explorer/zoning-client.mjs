import { projectZoning, ZONING_GROUPS } from './zoning-projection.mjs';
import { selectionFromLocation } from './zoning-selection.mjs';

export const FIXTURE_SELECTION = {parcel_id: 'parcel_example_001', place_id: 'place_example_county', unit_system: 'imperial'};
export const FIXTURE_RESPONSE = {
  data: {
    identity: {id: FIXTURE_SELECTION.parcel_id, place_id: FIXTURE_SELECTION.place_id},
    buildings: [{
      id: 'synthetic_building',
      zoning: {districts: [{code: 'R-4', description: 'Synthetic residential zoning example'}]},
      // These unknowns are deliberate: the default example is not a zoning determination.
      standards: {max_height: {state: 'not_available'}},
      setbacks: {primary_frontage: {state: 'conditional'}},
      development_capacity: {max_building_area: {state: 'not_available', units: 'sqft', source_path: 'synthetic.example'}},
    }],
    uses: null,
  },
  meta: {request_id: 'synthetic-example', included_groups: [...ZONING_GROUPS], selected_fields: [],
    response_profile: 'expanded', unit_system: 'imperial',
    resource_states: {zoning: 'available', standards: 'not_available', setbacks: 'conditional', uses: 'not_available', development_capacity: 'not_available'}},
};

const messages = {
  400: 'Select a property with a canonical parcel and county ID.',
  401: 'Check the server-side Gridics API key.',
  403: 'Check the plan and entitled county for the requested zoning groups.',
  404: 'No accessible parcel was found for this selection.',
  422: 'The selected parcel or requested zoning groups are invalid.',
  429: 'Gridics quota or rate limit reached. Try again later.',
  503: 'The zoning API or server configuration is unavailable.',
  504: 'The zoning API timed out.',
};

export function createZoningClient({ fixture = true, proxyUrl = '/api/zoning', unitSystem = 'imperial', fetcher = fetch } = {}) {
  return {
    async getZoning(property, { signal } = {}) {
      if (signal?.aborted) throw new DOMException('Zoning request aborted', 'AbortError');
      if (fixture) return projectZoning(FIXTURE_RESPONSE, FIXTURE_SELECTION, {fixture: true});
      const selection = selectionFromLocation(property, unitSystem);
      const response = await fetcher(proxyUrl, {
        method: 'POST', signal, headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(selection),
      });
      if (!response.ok) throw new Error(messages[response.status] ?? 'Unable to load zoning from the server adapter.');
      const result = await response.json();
      if (result?.fixture !== false || result.identity?.parcelId !== selection.parcel_id || result.identity?.placeId !== selection.place_id ||
          !result.requestId || (result.buildings !== null && !Array.isArray(result.buildings))) {
        throw new Error('The server adapter returned an unexpected parcel detail response.');
      }
      return result;
    },
  };
}
