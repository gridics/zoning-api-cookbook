
# 22. Compose expanded parcel and zoning details

**Level:** intermediate

## Business outcome

Select parcel details, uses, setbacks, standards and available development capacity with explicit units and response profiles.

Use the same canonical parcel and matching address returned from a successful lookup. These requests illustrate client-selected detail and unit systems; inspect returned metadata rather than assuming both operations are identical.

## API operations

- `GET /v2/parcels/{parcel_id}`
- `POST /v2/zoning/lookup`

## Before you run it

Complete the repository [Getting started](../../README.md#get-an-api-key), copy `.env.example` to `.env`, and replace the synthetic Market, Place, parcel, and address values with IDs returned for your Organization. The examples never discover an ID and then assume that it grants access.

## cURL

### Parcel Detail

```bash
curl --fail-with-body --request GET \
  --url "${GRIDICS_API_BASE_URL}/v2/parcels/${GRIDICS_PARCEL_ID}?place_id=${GRIDICS_PLACE_ID}&include=lot&include=buildings&include=zoning&include=uses&include=setbacks&include=standards&include=development_capacity&response_profile=expanded&unit_system=metric" \
  --header "x-api-key: ${GRIDICS_API_KEY}"
```
### Zoning

```bash
curl --fail-with-body --request POST \
  --url "${GRIDICS_API_BASE_URL}/v2/zoning/lookup" \
  --header "x-api-key: ${GRIDICS_API_KEY}" \
  --header "Content-Type: application/json" \
  --data "{\"address\":\"${GRIDICS_ADDRESS}\",\"response_profile\":\"expanded\",\"unit_system\":\"imperial\"}"
```

## Run a port

### Python 3.11+

```bash
cd recipes/22-expanded-parcel-detail/python
python3 main.py
```
### Node.js 20+

```bash
cd recipes/22-expanded-parcel-detail/nodejs
node main.mjs
```
### TypeScript 7 / Node.js 22+

```bash
cd recipes/22-expanded-parcel-detail/typescript
npm --prefix ../../.. ci
npm --prefix ../../.. run build
node ../../../dist/recipes/22-expanded-parcel-detail/typescript/main.js
```
### PHP 8.2+

```bash
cd recipes/22-expanded-parcel-detail/php
php main.php
```
### .NET 8+

```bash
cd recipes/22-expanded-parcel-detail/csharp
dotnet run
```
### Java 21+

```bash
cd recipes/22-expanded-parcel-detail/java
javac -d build ../../../languages/java/GridicsCookbook.java Main.java && java -cp build Main
```
### Go 1.22+

```bash
cd recipes/22-expanded-parcel-detail/go
go run .
```

All ports write the same normalized JSON envelope to stdout. Use `GRIDICS_DRY_RUN=1` to inspect requests without sending them. Use `GRIDICS_FIXTURE_MODE=1` with the test server for deterministic examples.

## Usage and limits

Two bounded requests; no automatic retry. Plan, geography and quota apply. The expanded detail request excludes abutting parcels.

These are cookbook safety defaults. Your current plan, capabilities, geography, quotas, and pricing are authoritative in the Gridics Developer Portal.

## Important behavior

The first request selects several resource groups with repeated `include` parameters. The second demonstrates expanded zoning with imperial units from an address. Preserve each returned building/district; read explicit `units`, `state`, and `value` instead of assuming feet or interpreting null as zero. Development capacity is a sourced estimate where available, not an entitlement. The parcel detail `uses` group includes up to 500 records; zoning resources can return a bounded uses list with `uses_has_more`. See [request reference](../../docs/request-reference.md#parcel-detail-profiles-and-collection-filters) for documented collection-filter structure and limitations.

## Expected result

The command exits `0` only when every required step succeeds. Output includes the recipe ID, API base URL, request count, per-step HTTP status, returned data, and a `fixture` or `live` execution label. Optional capability-gated steps are reported as `unavailable`; they are never filled with invented values.

## Tests

From the repository root, run `python3 tests/validate_repository.py` and the language command documented in [CONTRIBUTING.md](../../CONTRIBUTING.md). Normal tests use synthetic fixtures and make no paid requests.
