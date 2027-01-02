# Parcel zoning data

Parcel zoning data becomes useful when it is joined to the same canonical property record your application already uses.

Gridics examples preserve parcel IDs, APNs, addresses, Market/Place context, zoning codes, and optional development-related fields without collapsing missing values into zero or false.

## Good uses

- show zoning on a property profile;
- enrich a property portfolio;
- search parcels using supported parcel and zoning filters;
- build a zoning factsheet;
- pass structured property/zoning facts into an AI tool.

For a single subject property, use [property lookup](../../recipes/03-property-lookup/) followed by [zoning query](../../recipes/04-zoning-query/). For larger candidate sets, use [advanced parcel search](../../recipes/08-advanced-search/).
## Request only the fields you need

Use [expanded parcel detail](../../recipes/22-expanded-parcel-detail/) for a known parcel. Discover public field names and caller availability with `/v2/parcels/search-fields` before using selectors; the same credential must be authorized for the chosen parcel and group. Repeat `include` and `fields` for multiple groups or selectors. For a known available selector:

```sh
: "${GRIDICS_FIELD_SELECTOR:?Select a documented, caller-available field}"
: "${GRIDICS_FIELD_GROUP:?Select the matching documented include group}"
curl --fail-with-body --get \
  --header "x-api-key: ${GRIDICS_API_KEY}" \
  --data-urlencode "place_id=${GRIDICS_PLACE_ID}" \
  --data-urlencode "include=${GRIDICS_FIELD_GROUP}" \
  --data-urlencode "fields=${GRIDICS_FIELD_SELECTOR}" \
  --data-urlencode 'response_profile=expanded' \
  --data-urlencode 'unit_system=metric' \
  "${GRIDICS_API_BASE_URL:-https://api.gridics.com}/v2/parcels/${GRIDICS_PARCEL_ID}"
```

A selected field still has a resource state and may be unavailable. Keep reported zero values, use returned units, and preserve multiple buildings and sources. See the [request reference](../request-reference.md#parcel-detail-profiles-and-collection-filters).
