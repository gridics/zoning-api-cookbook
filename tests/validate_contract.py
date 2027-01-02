#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
manifest = json.loads((ROOT / "recipes/manifest.json").read_text())
openapi = json.loads((ROOT / "contracts/openapi-v2.json").read_text())
errors = []
parser = argparse.ArgumentParser(description="Validate cookbook routes and the public V2 snapshot")
parser.add_argument("--check-live", action="store_true", help="Compare with the published, unauthenticated contract; no paid API requests")
args = parser.parse_args()
if args.check_live:
    try:
        with urlopen("https://developer.gridics.com/openapi/v2/public.json", timeout=30) as response:
            published = json.load(response)
        if published != openapi:
            errors.append("published public V2 contract has changed; review and refresh contracts/openapi-v2.json")
    except (OSError, ValueError):
        errors.append("could not read the public contract; retry the drift check")

if openapi.get("servers") != [{"url": "https://api.gridics.com"}]:
    errors.append("snapshot server does not match the documented production public API origin")
security = openapi.get("components", {}).get("securitySchemes", {}).get("ApiKeyAuth", {})
if security.get("name") != "x-api-key" or security.get("in") != "header":
    errors.append("snapshot no longer describes x-api-key header authentication")

for recipe in manifest["recipes"]:
    for step in recipe["steps"]:
        path = re.sub(r"\$\{GRIDICS_MARKET_ID\}", "{market_id}", step["path"])
        path = re.sub(r"\$\{GRIDICS_PARCEL_ID\}", "{parcel_id}", path)
        path = path.split("?", 1)[0]
        operation = openapi.get("paths", {}).get(path, {}).get(step["method"].lower())
        if not operation:
            errors.append(f"recipe {recipe['id']} uses missing operation {step['method']} {path}")
        elif operation.get("x-gridics-audience") != "public":
            errors.append(f"recipe {recipe['id']} operation is not marked public: {step['method']} {path}")

required_schemas = ["ParcelLookupRequest", "SimpleParcelSearchRequest", "ParcelSearchRequest", "ZoningQueryRequest", "ZoningLookupRequest", "ZoningParcelResponse", "PublicError"]
schemas = openapi.get("components", {}).get("schemas", {})
for name in required_schemas:
    if name not in schemas: errors.append(f"missing public schema {name}")

if errors:
    print("Contract validation failed:\n" + "\n".join(f"- {error}" for error in errors)); sys.exit(1)
print(f"Contract validation passed for {sum(len(item['steps']) for item in manifest['recipes'])} recipe steps against the checked-in public OpenAPI snapshot.")
