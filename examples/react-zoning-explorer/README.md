# React Zoning Explorer

This is the flagship visual cookbook example: address/APN resolution on the left, parcel-specific zoning and development facts on the right.

## Run immediately with synthetic data

Use Node.js 22.12+ or 24. From the repository root:

~~~bash
cd examples/react-zoning-explorer
npm ci
npm run dev
~~~

Fixture mode is the default. It makes no live zoning request and uses the same synthetic Location Search behavior as the other browser example.

The address/APN field is interactive autocomplete: it suggests candidates and retrieves the selected one with the same search session. For a one-off server resolution without a picker, use [Location Search forward](../../recipes/18-location-search/) instead. The zoning panel uses an intentionally synthetic V2-shaped response in fixture mode. No live zoning or Location Search calls are made.

## Try the example

1. Open the local URL printed by Vite.
2. Enter `100 Example` in **Address or parcel number** and choose the suggested property.
3. Inspect the resolved parcel and the synthetic **R-4** zoning panel. Use the clear button to start another search.

![Zoning Explorer with a synthetic property, canonical parcel and APN, and an explicitly labelled synthetic zoning panel.](preview.png)

This screenshot shows the default synthetic fixture. It demonstrates the interface;
it is not a zoning determination, live API response, or proof of coverage for an address.
The example does not require an account or API key in fixture mode.

## Use the built-in server adapter with live data

This example includes a small Node.js HTTP adapter, mounted on the local Vite development server (`/api/zoning`). You do not need to deploy a second service or write a proxy to try it. To use live data:

1. In the [Developer Portal](https://developer.gridics.com/), obtain a scoped Location Search publishable token and a server-side API key with parcel/zoning access in the desired county. Authorize the exact browser origin printed by Vite, normally `http://127.0.0.1:5173`, for the publishable token.
2. From `examples/react-zoning-explorer`, copy `.env.example` to `.env.local` (ignored by Git). Set `VITE_FIXTURE=false`, your `VITE_GRIDICS_PUBLISHABLE_TOKEN`, and `GRIDICS_API_KEY`. Leave `VITE_ZONING_PROXY_URL=/api/zoning`. Choose `VITE_GRIDICS_UNIT_SYSTEM=imperial` or `metric` for unit-neutral measurements.
3. Run `npm run dev`, enter an address/APN, and select the property. The server calls the public API once per selected parcel. A refused, unavailable, or ambiguous response is not replaced with the synthetic example.

Only the scoped publishable token belongs in browser settings. **Never prefix the server secret with `VITE_`**, put it into browser configuration, or paste it into a URL. The adapter loads it only in the Node process. Do not copy the example to a public hosting environment: the included adapter is intentionally loopback-only for local learning. In your own app, use its existing authenticated server boundary, access rules, per-user usage limits and credential storage. No new authentication system is needed to understand this example.

### How the request flows

1. Browser Location Search uses its scoped publishable token for suggest → retrieve with a single fresh session. The user selects a single result. The application rejects ambiguous retrievals instead of choosing the first feature.
2. The browser sends the returned canonical parcel ID and county Place ID, along with the desired unit system, to its same-origin adapter. County context IDs and an explicit returned `place_id` must agree when both are present. An APN, county name or ZIP code is never substituted for a county ID.
3. The server verifies the request shape, fixes the origin to `https://api.gridics.com`, and makes the public [parcel detail](https://developer.gridics.com/docs?operation=getParcelDetail&version=v2) request with `x-api-key` and explicit response groups:

   ```http
   GET /v2/parcels/{parcel_id}?place_id={place_id}&response_profile=expanded&unit_system=imperial&include=zoning&include=uses&include=setbacks&include=standards&include=development_capacity
   ```

   Includes never grant permission. The API still verifies the actual parcel and county entitlement. There are no automatic retries, additional lookups, or redirected credentialed requests. The local adapter keeps one bounded request per selection, a ten-second upstream timeout, an 8 MiB response limit, and rejects unexpected identity or response envelopes. Raw provider errors and credentials do not enter the UI.
4. [The presentation projection](zoning-projection.mjs) renders all returned source buildings and districts, typed measurement states and explicit units, selected standards, setbacks, use records and capacity values. It retains the public request ID and source update information. Multiple source-building calculations are alternatives, not additive development entitlements. Missing, unavailable, conditional and zero values remain distinct. The use list shows returned permissions, not an independent legal conclusion.

This path requires the current plan's parcel and zoning capabilities. Location Search has its own usage accounting; the parcel-detail request normally uses one standard request and one parcel row. Every new selection may consume usage. See the [Developer Portal](https://developer.gridics.com/docs) for the applicable current plan, quota, and billing rules. The example asks for detailed fields; a capability denial may require a plan with those fields or a narrower recipe. No additional call is silently issued on a denial.

### Use your own server adapter

The included adapter works with `npm run dev` locally and is also mounted in `npm run preview` for a locally built example (with matching live-mode settings). A static bundle alone contains no server proxy and must not hold an API key. To integrate the UI with your own authenticated server, set `VITE_ZONING_PROXY_URL` to that HTTPS endpoint and follow the same request/response contract as [zoning-server.mjs](zoning-server.mjs) and [zoning-projection.mjs](zoning-projection.mjs). Preserve the canonical identifier pair, unit system, multiple source buildings, source provenance and explicit availability states.

For other server-side workflows, see [recipe 19](../../recipes/19-address-to-zoning/) for direct address-to-zoning and [recipe 20](../../recipes/20-parcel-zoning/) for known-parcel zoning using `/v2/parcels/{parcel_id}/zoning`. The UI uses parcel detail with explicit groups to show a wider set of returned facts together in one request.

## Validation and limitations

```bash
npm test
npm run build
```

Tests exercise browser selection through an actual local HTTP adapter and a loopback synthetic API, including multiple buildings, metric units, conditional/unknown values, zero, scoped identifiers, bounded requests, denial statuses, redaction and redirect rejection. This does not constitute a live production acceptance check or a guarantee of geographic coverage. The default fixture remains usable without credentials.

## Changing or clearing a selection

Only the current property selection can update its zoning panel. Changing or
clearing a selection cancels the pending browser request and discards late
results or errors, including from custom adapters that cannot cancel their
underlying work. Cancellation does not reverse work already completed by your
server. Clearing also resets the loading state; unmounting stops the pending
browser request.
