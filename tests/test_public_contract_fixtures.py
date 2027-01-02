"""Validate synthetic response shapes against the checked-in public contract."""
import json
from pathlib import Path
import unittest
from jsonschema import Draft202012Validator
from fixture_api import market_catalog, market_places, zoning_resource, expanded_zoning, expanded_detail

ROOT = Path(__file__).resolve().parents[1]
CONTRACT = json.loads((ROOT / "contracts/openapi-v2.json").read_text())

def validate(schema, payload):
    Draft202012Validator({**schema, "components": CONTRACT["components"]}).validate(payload)

class PublicContractFixtures(unittest.TestCase):
    def test_typed_response_fixtures(self):
        cases = {
            "MarketCatalogResponse": market_catalog(),
            "MarketPlacesResponse": market_places(),
            "ZoningParcelResponse": zoning_resource(),
            "ParcelDetailResponse": expanded_detail(),
            "AbuttingParcelResponse": json.loads((ROOT / "examples/abutting-parcels/response.json").read_text()),
        }
        for name, payload in cases.items():
            with self.subTest(schema=name):
                validate({"$ref": f"#/components/schemas/{name}"}, payload)
        for units in ("metric", "imperial"):
            with self.subTest(units=units):
                validate({"$ref": "#/components/schemas/ZoningParcelResponse"}, expanded_zoning(units))

    def test_manifest_request_bodies_and_query_types(self):
        manifest = json.loads((ROOT / "recipes/manifest.json").read_text())
        def substitute(value):
            if isinstance(value, str):
                for key, replacement in manifest["defaults"].items():
                    value = value.replace("${" + key + "}", replacement)
            elif isinstance(value, list):
                value = [substitute(item) for item in value]
            elif isinstance(value, dict):
                value = {key: substitute(item) for key, item in value.items() if item is not None}
            return value
        for recipe in manifest["recipes"]:
            for step in recipe["steps"]:
                path = step["path"].replace("${GRIDICS_MARKET_ID}", "{market_id}").replace("${GRIDICS_PARCEL_ID}", "{parcel_id}")
                op = CONTRACT["paths"][path][step["method"].lower()]
                with self.subTest(recipe=recipe["id"], step=step["name"]):
                    if "body" in step:
                        validate(op["requestBody"]["content"]["application/json"]["schema"], substitute(step["body"]))
                    params = {item["name"]: item["schema"] for item in op.get("parameters", []) if item["in"] == "query"}
                    for key, value in substitute(step.get("query", {})).items():
                        schema = params[key]
                        # URL encoding turns scalar numbers into strings, but the schema describes their parsed value.
                        if schema.get("type") == "integer":
                            value = int(value)
                        validate(schema, value)
