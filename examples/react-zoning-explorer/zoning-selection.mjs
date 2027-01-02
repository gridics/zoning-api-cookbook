function identifier(value, max) {
  return typeof value === 'string' && value.length > 0 && value.length <= max &&
    !/[\s\u0000-\u001f\u007f/\\%?#]/u.test(value) && value !== '.' && value !== '..';
}

// Pass the canonical identifiers exactly as returned, not a zip code, address,
// APN or a guessed county name/FIPS. The server validates the same shape.
export function checkParcelSelection(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !['parcel_id', 'place_id', 'unit_system'].includes(key)) ||
      !identifier(value.parcel_id, 256) || !identifier(value.place_id, 128) ||
      !['metric', 'imperial'].includes(value.unit_system)) {
    throw new Error('Select a property with a canonical parcel and county ID.');
  }
  return { parcel_id: value.parcel_id, place_id: value.place_id, unit_system: value.unit_system };
}

export function selectionFromLocation(feature, unitSystem) {
  const properties = feature?.properties;
  const countyId = properties?.context?.county?.id;
  if (properties?.place_id != null && countyId != null && properties.place_id !== countyId) {
    throw new Error('The selected parcel and county do not agree. Select the property again.');
  }
  return checkParcelSelection({ parcel_id: properties?.parcel_id, place_id: countyId ?? properties?.place_id, unit_system: unitSystem });
}

// Do not silently use the first feature when retrieve cannot identify exactly
// one property. Let the user refine or select another search result.
export function singlePropertyClient(client) {
  return {
    suggest: (...args) => client.suggest(...args),
    async retrieve(...args) {
      const result = await client.retrieve(...args);
      if (!Array.isArray(result?.features) || result.features.length !== 1) {
        throw new Error('Select an unambiguous property result before reading zoning.');
      }
      return result;
    },
  };
}
