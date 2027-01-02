#!/usr/bin/env python3
"""Synthetic Gridics V2 fixture server. It never proxies a live request."""

from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs

FIXTURE_KEY = "fixture_key_not_secret"


def zoning_resource() -> dict:
    """A synthetic minimal response shaped like the public zoning resource."""
    return {
        "data": {"identity": {"id": "parcel_example_001", "place_id": "place_example_county", "address": "100 Example Ave", "apn": "000000000001"}, "buildings": [], "uses": [], "uses_has_more": False},
        "meta": {"request_id": "fixture-request-001", "resource_state": "no_records"},
    }


def market_catalog() -> dict:
    return {"data": [{"id": "market_example", "market_key": "example", "name": "Example State", "market_type": "state", "country_code": "US", "state_code": "EX", "place_count": 1, "metadata": {}, "entitled": True}], "pagination": {"next_cursor": None, "has_more": False}, "meta": {"request_id": "fixture-request-001"}}


def market_places() -> dict:
    return {"data": [{"id": "place_example_county", "name": "Example County", "place_type": "county", "country_code": "US", "state_code": "EX", "county_name": "Example County", "timezone": "America/New_York", "gridics_place_id": None, "custom_gridics_place_id": None, "fips_code": None, "gridics_data_status": "available", "gridics_data_checked_at": None, "role": "member"}], "pagination": {"next_cursor": None, "has_more": False}, "meta": {"request_id": "fixture-request-001"}}


def expanded_zoning(unit_system="metric") -> dict:
    length, area = ("m", "sqm") if unit_system == "metric" else ("ft", "sqft")
    height, setback, capacity = (10, 3, 500) if unit_system == "metric" else (32.8084, 9.84252, 5381.955)
    payload = zoning_resource()
    payload["data"].update(buildings=[{
        "id": "synthetic-building-1",
        "zoning": {"districts": [{"code": "EX-R", "description": "Synthetic district"}]},
        "standards": {"max_height": {"state": "available", "value": height, "units": length}},
        "setbacks": {"primary_frontage": {"state": "available", "value": [setback], "units": length}, "rear": {"state": "not_available", "value": None, "units": length}},
        "development_capacity": {"max_building_area": {"state": "available", "value": capacity, "units": area, "source_path": "development_capacity.max_building_area"}},
    }, {"id": "synthetic-building-2", "zoning": {"districts": [{"code": "EX-M", "description": "Synthetic second district"}]}, "standards": {"max_height": {"state": "not_available", "value": None, "units": length}}}], uses=[{"id": "synthetic-use-1", "name": "Example residential use", "permission": "allowed"}], uses_has_more=False)
    payload["meta"].update(resource_state="available", response_profile="expanded", unit_system=unit_system, source_unit_system="imperial")
    return payload


def expanded_detail() -> dict:
    zoning = expanded_zoning("metric")
    data = zoning["data"]
    data.pop("uses_has_more")
    data["lot"] = {"area": {"state": "available", "value": 700, "units": "sqm"}}
    return {"data": data, "meta": {"request_id": "fixture-request-001", "included_groups": ["lot", "buildings", "zoning", "uses", "setbacks", "standards", "development_capacity"], "selected_fields": [], "response_profile": "expanded", "unit_system": "metric", "source_unit_system": "imperial"}}


class Handler(BaseHTTPRequestHandler):
    server_version = "GridicsCookbookFixture/1.0"

    def log_message(self, *_args):
        return

    def _json(self, status: int, payload: dict) -> None:
        data = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("x-request-id", "fixture-request-001")
        self.end_headers()
        self.wfile.write(data)

    def _body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        return json.loads(self.rfile.read(length) or b"{}")

    def _authorized(self) -> bool:
        if self.headers.get("x-api-key") == FIXTURE_KEY:
            return True
        self._json(401, {"status": "ERROR", "messages": ["invalid fixture API key"]})
        return False

    def do_GET(self):
        if not self._authorized():
            return
        path = urlparse(self.path).path
        if path.startswith('/v2/locations/'):
            query = parse_qs(urlparse(self.path).query)
            context = {'country': {'name': 'United States', 'country_code': 'US'}, 'region': {'name': 'Example State', 'region_code': 'EX'}, 'county': {'id': 'place_example_county', 'name': 'Example County'}}
            suggestion = {'name': '100 Example Ave', 'gridics_id': 'fixture-location-001', 'full_address': '100 Example Ave, Example City', 'place_formatted': 'Example City, Example State', 'feature_type': 'address', 'matched_by': 'apn' if query.get('q', [''])[0].startswith('000') else 'address', 'context': context}
            if path.endswith('/suggest'):
                self._json(200, {'suggestions': [suggestion], 'response_id': 'fixture-request-001'})
            else:
                properties = dict(suggestion, parcel_id='parcel_example_001', apn='000000000001')
                self._json(200, {'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [-80.0, 25.0]}, 'properties': properties}], 'response_id': 'fixture-request-001'})
        elif path == "/v2/me":
            self._json(200, {"data": {"principal_type": "api_key", "organization_id": "org_fixture", "capabilities": ["standard_parcel_access", "parcel_search", "zoning_query"]}, "meta": {"request_id": "fixture-request-001"}})
        elif path == "/v2/market-catalog":
            self._json(200, market_catalog())
        elif path == "/v2/markets":
            self._json(200, {"data": [{"id": "market_example", "name": "Example State"}], "meta": {"next_cursor": None, "request_id": "fixture-request-001"}})
        elif path == "/v2/markets/market_example/places":
            self._json(200, market_places())
        elif path == "/v2/parcels/search-fields":
            self._json(200, {"data": [
                {"name": "parcel.id", "filterable": True, "selectable": True, "availability": "enabled"},
                {"name": "parcel.address", "filterable": True, "selectable": True, "availability": "enabled"},
                {"name": "parcel.lot_area", "filterable": True, "selectable": True, "sortable": True, "units": ["sqft", "acre"], "availability": "market_dependent"},
                {"name": "development.max_buildable_area", "filterable": True, "selectable": True, "availability": "enabled" if getattr(self.server, "capacity_available", False) else "not_yet_proven", "caller_available": getattr(self.server, "capacity_available", False), "required_capability": "capacity_fields"}
            ], "meta": {"request_id": "fixture-request-001"}})
        elif path == "/v2/parcels/parcel_example_001/abutting":
            query = parse_qs(urlparse(self.path).query)
            if query.get("place_id") != ["place_example_county"] or query.get("unit_system") != ["metric"]:
                self._json(422, {"status": "ERROR", "messages": ["abutting fixture requires canonical county and metric units"]})
            else:
                payload = json.loads((Path(__file__).resolve().parents[1] / "examples/abutting-parcels/response.json").read_text())
                payload["data"]["identity"]["id"] = "parcel_example_001"
                payload["meta"]["unit_system"] = "metric"
                self._json(200, payload)
        elif path == "/v2/parcels/parcel_example_001":
            query = parse_qs(urlparse(self.path).query)
            if query.get("place_id") != ["place_example_county"] or query.get("unit_system") != ["metric"] or query.get("response_profile") != ["expanded"] or query.get("include") != ["lot", "buildings", "zoning", "uses", "setbacks", "standards", "development_capacity"]:
                self._json(422, {"status": "ERROR", "messages": ["expanded fixture requires exact repeated inclusion parameters, profile, and units"]})
            else:
                self._json(200, expanded_detail())
        elif path == "/v2/parcels/parcel_example_001/zoning":
            if parse_qs(urlparse(self.path).query).get("place_id") != ["place_example_county"]:
                self._json(404, {"status": "ERROR", "messages": ["parcel not found in requested fixture county"]})
            else:
                self._json(200, zoning_resource())
        else:
            self._json(404, {"status": "ERROR", "messages": ["fixture route not found"]})

    def do_POST(self):
        if not self._authorized():
            return
        path = urlparse(self.path).path
        body = self._body()
        if path == "/v2/parcels/lookup":
            if body.get("place_id") != "place_example_county":
                self._json(404, {"status": "ERROR", "messages": [f"parcel not found in requested fixture county {body.get('place_id')}"]})
                return
            self._json(200, {"data": {"id": "parcel_example_001", "group_id": "parcel_example_001", "place_id": "place_example_county", "market_ids": ["market_example"], "apn": str(body.get("apn") or "000000000001"), "address": "100 Example Ave", "lot_area": 7500, "vacant": True, "zoning_code": "EX-1"}, "meta": {"request_id": "fixture-request-001", "restricted_by_entitlement": True}})
        elif path == "/v2/zoning/lookup":
            if sum(bool(body.get(locator)) for locator in ("address", "apn", "coordinates")) != 1:
                self._json(422, {"status": "ERROR", "messages": ["provide one locator"]})
            elif body.get("place_id") not in (None, "place_example_county"):
                self._json(404, {"status": "ERROR", "messages": ["parcel not found in requested fixture county"]})
            elif body.get("response_profile") == "expanded":
                self._json(200, expanded_zoning(body.get("unit_system", "imperial")))
            else:
                self._json(200, zoning_resource())
        elif path == "/v2/parcels/simple-search":
            if body.get("filters", {}).get("minimum_lot_area_sqft") is not None:
                self._json(422, {"status": "ERROR", "messages": ["field_not_available"]})
                return
            cursor = body.get("cursor")
            parcel_id = "parcel_example_002" if cursor == "fixture-page-2" else "parcel_example_001"
            next_cursor = None if cursor == "fixture-page-2" else "fixture-page-2"
            self._json(200, {"data": [{"id": parcel_id, "place_id": "place_example_county", "apn": "000000000002" if cursor else "000000000001", "address": "200 Example Ave" if cursor else "100 Example Ave", "lot_area": 9000 if cursor else 7500, "vacant": True, "zoning_code": "EX-1"}], "pagination": {"next_cursor": next_cursor, "has_more": next_cursor is not None}, "meta": {"request_id": "fixture-request-001", "restricted_by_entitlement": True}})
        elif path == "/v2/parcels/search":
            if body.get("sort"):
                self._json(422, {"status": "ERROR", "messages": ["sort_not_available"]})
                return
            if any(item.get("field") == "parcel.lot_area" for item in body.get("filters", {}).get("all", [])):
                self._json(422, {"status": "ERROR", "messages": ["field_not_available"]})
                return
            if "development.max_buildable_area" in body.get("fields", []):
                self.server.capacity_search_requests = getattr(self.server, "capacity_search_requests", 0) + 1
                if not getattr(self.server, "capacity_available", False):
                    self._json(403, {"status": "ERROR", "messages": ["capacity_fields capability is not available"]})
                    return
            self._json(200, {"data": [{"id": "parcel_example_001", "place_id": "place_example_county", "address": "100 Example Ave", "lot_area": 7500, "zoning_code": "EX-1"}], "meta": {"request_id": "fixture-request-001", "next_cursor": None, "total": None}})
        elif path == "/v2/zoning/query":
            if getattr(self.server, "zoning_failure_status", 0):
                self._json(self.server.zoning_failure_status, {"status": "ERROR", "messages": ["synthetic optional request failure"]})
                return
            self._json(200, {"data": {"group_id": body.get("group_id", "parcel_example_001"), "id": "zoning_fixture_001", "calculation_status": "complete", "updated_at": "2026-09-15T00:00:00Z", "buildings": []}, "meta": {"request_id": "fixture-request-001", "market_id": body.get("market_id"), "place_id": body.get("place_id")}})
        else:
            self._json(404, {"status": "ERROR", "messages": ["fixture route not found"]})


def start(port: int = 0) -> ThreadingHTTPServer:
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    return server


if __name__ == "__main__":
    server = start(8765)
    print("fixture API listening on http://127.0.0.1:8765", flush=True)
    server.serve_forever()
