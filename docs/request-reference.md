# Public request conventions

Server-side data recipes use HTTPS and send the complete API key in the `x-api-key` header. JSON requests also send `Content-Type: application/json`. Browser Location Search alone may use the scoped `X-Gridics-Publishable-Key` header and an exact allowed Origin; never expose a server API key.

Use Market IDs returned by `/v2/markets` and county/Place IDs returned by `/v2/markets/{market_id}/places`. Catalog coverage is informational and does not grant access.

Property lookup accepts one county/Place plus exactly one locator: parcel ID, APN, address and postal code, or longitude/latitude. Keep APNs as strings. A `404` does not reveal whether an out-of-scope parcel exists; a `409` is ambiguous and needs better input; a `422` means the request shape is invalid.

Simple search supports common county-scoped filters. Advanced search uses the authoritative `/v2/parcels/search-fields` response for field names, supported operators, units, projection, sorting, and availability. Never send private backend aliases or raw query syntax.

Use `/v2/locations/suggest` followed by `/v2/locations/retrieve/{gridics_id}` for interactive autocomplete. Use `/v2/locations/forward` for a one-off text resolution. Use `/v2/parcels/lookup` when you have an exact locator and entitled county. Use `/v2/parcels/simple-search` for common filters; use `/v2/parcels/search` only after checking its typed field/operator availability. Ranking and arbitrary sorting are not established by the published examples.

Pagination cursors are opaque. Send them back unchanged with the same scope/query. Stop on an absent or repeated cursor and enforce page and row limits. Do not describe traversal as a point-in-time snapshot unless the public API explicitly guarantees that behavior.

Error handling distinguishes `401` authentication, `403` capability/entitlement, `404` hidden or missing resources, `409` ambiguity, `422` validation, `429` limits, `502` upstream failure, and `503` temporarily unavailable authorization/catalog/usage/release state. Runners retry only bounded transient statuses and honor `Retry-After` when present.

Search field discovery distinguishes projection availability (`caller_available`) from filter availability (`filter_caller_available`). A returned lot-area value does not imply that lot-area filtering is released. Default searches use vacancy; check discovery before adding lot-area or zoning constraints. Capacity screening skips its search when the capacity projection is unavailable. Only a 403 on an optional request is classified as capability unavailable; validation, missing resources, and service failures remain errors.

Paged results use `pagination.next_cursor`; exports stop at their page/row budget and preserve whether a cursor remains.

`sortable` describes a field's supported operation, but the caller and market release gates still apply. Default examples omit sorting; an unreleased sort returns `sort_not_available`.


## Parcel detail profiles and collection filters

For an already resolved parcel, use [recipe 22](../recipes/22-expanded-parcel-detail/) and keep the parcel's canonical `place_id`. The published parcel detail route supports repeated `include` values (`lot`, `buildings`, `zoning`, `uses`, `setbacks`, `standards`, `development_capacity`, and other documented groups), optional `fields`, `response_profile` (`legacy`, `compact`, `expanded`), and `unit_system` (`imperial`, `metric`). Location/parcel field discovery still governs search filters; a projection does not grant authorization. `uses` on parcel detail includes up to 500 records when available. The smaller typed zoning resource may truncate its uses list and expose `uses_has_more`.

Use the returned `meta` and each resource's `state`, `units`, and `value` to render measurements and unavailable values. Preserve each building, not just the first one. Do not mix explicit legacy-foot fields with unit-neutral fields or infer that missing capacity is zero. Development capacity reflects available source calculations, not guaranteed development rights. For simple search, the neutral `minimum_lot_area` and `maximum_lot_area` bounds use the requested `unit_system`; submit only filters explicitly available for the caller and market.

The parcel detail endpoint also accepts repeated `collection_filter` JSON query values, with `collection`, `scope` (`records` or `attributes`), and `where`. This example shows how to send a reviewed filter supplied by the caller. The published contract describes the outer shape but does not enumerate every supported `where` predicate; use a predicate confirmed by current public documentation or a bounded entitled request, rather than inventing one. The default executable recipes do not send a guessed predicate.

```bash
# Set GRIDICS_COLLECTION_FILTER_JSON to a documented, validated filter object.
: "${GRIDICS_COLLECTION_FILTER_JSON:?Provide a reviewed collection_filter JSON object}"
jq -e 'type == "object" and has("collection") and (.scope == "records" or .scope == "attributes") and has("where")' \
  <<< "$GRIDICS_COLLECTION_FILTER_JSON" >/dev/null
curl --fail-with-body --get \
  "${GRIDICS_API_BASE_URL:-https://api.gridics.com}/v2/parcels/${GRIDICS_PARCEL_ID}" \
  --header "x-api-key: ${GRIDICS_API_KEY}" \
  --data-urlencode "place_id=${GRIDICS_PLACE_ID}" \
  --data-urlencode 'include=uses' \
  --data-urlencode 'response_profile=expanded' \
  --data-urlencode "collection_filter=${GRIDICS_COLLECTION_FILTER_JSON}"
```

Match the chosen include group to the collection being filtered, use one `--data-urlencode` per filter, and retain errors instead of retrying an unsupported predicate unfiltered. For abutting parcel details, [recipe 21](../recipes/21-abutting-parcels/) reserves up to 100 result rows and exposes neighbor-specific facts. It does not determine subject-parcel transition requirements from directions.
