// A small presentation projection of the public ParcelDetailResponse. Keep the
// source building, resource state, and measurement unit; do not total capacity
// alternatives or treat a missing value as zero.
const STATES = new Set(['available', 'not_available', 'not_applicable', 'no_records', 'unlimited', 'not_regulated', 'conditional']);
const GROUPS = ['zoning', 'uses', 'setbacks', 'standards', 'development_capacity'];
const text = value => typeof value === 'string' && value.length ? value : null;
const number = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
const list = (value, project) => Array.isArray(value) ? value.map(project) : null;
const state = value => STATES.has(value) ? value : null;
const safeUrl = value => {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* Missing or non-web source URL. */ }
  return null;
};

export const ZONING_GROUPS = Object.freeze([...GROUPS]);

function measurement(resource) {
  if (!resource || typeof resource !== 'object') return null;
  const value = Array.isArray(resource.value) && resource.value.every(item => number(item) !== null)
    ? [...resource.value] : number(resource.value);
  return {
    state: state(resource.state), value, units: text(resource.units),
    interpretation: text(resource.interpretation), sourcePath: text(resource.source_path),
  };
}

const measurements = (group, fields) => fields.map(([label, key, requireUnit = true]) => ({label, requireUnit, measurement: measurement(group?.[key])}));

function projectBuilding(building) {
  return {
    id: text(building?.id),
    districts: list(building?.zoning?.districts, district => ({
      code: text(district?.code), description: text(district?.description), jurisdiction: text(district?.jurisdiction),
    })),
    codeName: text(building?.zoning?.code_name), codeUrl: safeUrl(building?.zoning?.code_url),
    overlays: list(building?.zoning?.regulatory_overlays ?? building?.zoning?.overlays, overlay => ({
      code: text(overlay?.code), name: text(overlay?.name), classification: text(overlay?.classification),
    })),
    standards: measurements(building?.standards, [
      ['Maximum height', 'max_height'], ['Maximum stories', 'max_stories', false],
      ['Floor area ratio', 'floor_area_ratio', false], ['Residential density', 'residential_density'],
    ]),
    setbacks: measurements(building?.setbacks, [
      ['Primary frontage', 'primary_frontage'], ['Secondary frontage', 'secondary_frontage'],
      ['Side', 'side'], ['Rear', 'rear'], ['Water', 'water'],
    ]),
    development: measurements(building?.development_capacity, [
      ['Maximum building area', 'max_building_area'], ['Maximum footprint', 'max_building_footprint'],
      ['Maximum dwelling units', 'max_dwelling_units'], ['Maximum commercial area', 'max_commercial_area'],
    ]),
    useSummary: building?.uses == null ? null : {
      allowed: number(building.uses.allowed), notAllowed: number(building.uses.not_allowed), total: number(building.uses.total),
    },
  };
}

export function projectZoning(payload, expected, { fixture = false } = {}) {
  const { data, meta } = payload ?? {};
  if (!data || !meta || data.identity?.id !== expected.parcel_id || data.identity?.place_id !== expected.place_id ||
      !text(meta.request_id) || !Array.isArray(meta.included_groups) || !Array.isArray(meta.selected_fields) ||
      (data.buildings !== undefined && (!Array.isArray(data.buildings) ||
        data.buildings.some(building => !building || typeof building !== 'object' || Array.isArray(building)))) ||
      (data.uses != null && (!Array.isArray(data.uses) ||
        data.uses.some(use => !text(use?.id) || !text(use?.permission))))) {
    throw new Error('Public API returned an unexpected parcel detail response.');
  }
  return {
    fixture, identity: { parcelId: data.identity.id, placeId: data.identity.place_id },
    requestId: meta.request_id,
    responseProfile: text(meta.response_profile),
    unitSystem: ['imperial', 'metric'].includes(meta.unit_system) ? meta.unit_system : null,
    resourceStates: Object.fromEntries(GROUPS.map(group => [group, state(meta.resource_states?.[group])])),
    buildings: list(data.buildings, projectBuilding),
    uses: list(data.uses, use => ({
      id: text(use?.id), buildingId: text(use?.building_id), label: text(use?.name) ?? text(use?.label),
      permission: text(use?.permission), description: text(use?.description),
    })),
    source: {
      name: text(data.zoning_code?.regulation_name) ?? text(data.zoning_code?.name),
      url: safeUrl(data.zoning_code?.regulation_url),
      updatedAt: text(data.calculation_provenance?.last_updated),
    },
  };
}

export function formatState(value) {
  if (!STATES.has(value)) return 'Not returned';
  return ({ available: 'Available', not_available: 'Unavailable', not_applicable: 'Not applicable',
    no_records: 'No records', unlimited: 'Unlimited', not_regulated: 'Not regulated', conditional: 'Conditional' })[value] ?? 'Not returned';
}

export function formatMeasurement(resource, requireUnit = false) {
  if (!resource) return 'Not returned';
  if (resource.interpretation === 'legacy_ambiguous') return 'Ambiguous; verify source';
  const stateLabel = formatState(resource.state);
  if (!['available', 'conditional'].includes(resource.state)) return stateLabel;
  if (resource.value == null || (Array.isArray(resource.value) && resource.value.length === 0)) {
    return resource.state === 'available' ? 'Available; value not returned' : stateLabel;
  }
  const numberLabel = Array.isArray(resource.value) ? resource.value.join(' / ') : String(resource.value);
  const rendered = resource.units ? `${numberLabel} ${resource.units}` : `${numberLabel}${requireUnit ? ' (unit not returned)' : ''}`;
  return resource.state === 'conditional' ? `Conditional (${rendered})` : rendered;
}
