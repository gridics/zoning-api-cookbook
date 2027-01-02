
# 21. Read abutting parcel zoning and directions

**Level:** intermediate

## Business outcome

Inspect up to 100 neighboring parcels with centroid directions and building-specific zoning.

Start with [property lookup](../03-property-lookup/) to obtain the canonical parcel and county IDs. The standalone Python [abutting example](../../examples/abutting-parcels/) also shows a focused summary.

## API operations

- `GET /v2/parcels/{parcel_id}/abutting`

## Before you run it

Complete the repository [Getting started](../../README.md#get-an-api-key), copy `.env.example` to `.env`, and replace the synthetic Market, Place, parcel, and address values with IDs returned for your Organization. The examples never discover an ID and then assume that it grants access.

## cURL

### Abutting

```bash
curl --fail-with-body --request GET \
  --url "${GRIDICS_API_BASE_URL}/v2/parcels/${GRIDICS_PARCEL_ID}/abutting?place_id=${GRIDICS_PLACE_ID}&unit_system=metric" \
  --header "x-api-key: ${GRIDICS_API_KEY}"
```

## Run a port

### Python 3.11+

```bash
cd recipes/21-abutting-parcels/python
python3 main.py
```
### Node.js 20+

```bash
cd recipes/21-abutting-parcels/nodejs
node main.mjs
```
### TypeScript 7 / Node.js 22+

```bash
cd recipes/21-abutting-parcels/typescript
npm --prefix ../../.. ci
npm --prefix ../../.. run build
node ../../../dist/recipes/21-abutting-parcels/typescript/main.js
```
### PHP 8.2+

```bash
cd recipes/21-abutting-parcels/php
php main.php
```
### .NET 8+

```bash
cd recipes/21-abutting-parcels/csharp
dotnet run
```
### Java 21+

```bash
cd recipes/21-abutting-parcels/java
javac -d build ../../../languages/java/GridicsCookbook.java Main.java && java -cp build Main
```
### Go 1.22+

```bash
cd recipes/21-abutting-parcels/go
go run .
```

All ports write the same normalized JSON envelope to stdout. Use `GRIDICS_DRY_RUN=1` to inspect requests without sending them. Use `GRIDICS_FIXTURE_MODE=1` with the test server for deterministic examples.

## Usage and limits

One standard request; reserves up to 100 result rows, charges returned neighbors. Requires parcel and zoning access.

These are cookbook safety defaults. Your current plan, capabilities, geography, quotas, and pricing are authoritative in the Gridics Developer Portal.

## Important behavior

Directions are centroid-to-centroid (eight compass sectors), not boundaries or frontage. Missing and coincident centroids have no direction; preserve `direction_state`. Neighbor setbacks belong to that neighbor, not subject-parcel transition requirements. Retain `setback_relative_to_subject` and any stated unavailable reason; never infer a shared-boundary classification. Preserve `meta.resource_states.abutting` and the distinction between empty and unavailable adjacency.

## Expected result

The command exits `0` only when every required step succeeds. Output includes the recipe ID, API base URL, request count, per-step HTTP status, returned data, and a `fixture` or `live` execution label. Optional capability-gated steps are reported as `unavailable`; they are never filled with invented values.

## Tests

From the repository root, run `python3 tests/validate_repository.py` and the language command documented in [CONTRIBUTING.md](../../CONTRIBUTING.md). Normal tests use synthetic fixtures and make no paid requests.
