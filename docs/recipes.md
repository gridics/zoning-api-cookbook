# Recipe index

| # | Recipe | Level | Primary capability |
|---:|---|---|---|
| 01 | [Hello world](../recipes/01-hello-world/) | Beginner | Active V2 key |
| 02 | [Discover counties](../recipes/02-discover-counties/) | Beginner | Market discovery |
| 03 | [Property lookup](../recipes/03-property-lookup/) | Beginner | Standard parcel access |
| 04 | [Zoning query](../recipes/04-zoning-query/) | Beginner | Zoning query |
| 05 | [Simple search](../recipes/05-simple-search/) | Beginner | Standard parcel access |
| 06 | [Paginate/export](../recipes/06-paginate-export/) | Intermediate | Standard parcel access |
| 07 | [Errors/retries](../recipes/07-errors-retries/) | Intermediate | Active V2 key |
| 08 | [Advanced search](../recipes/08-advanced-search/) | Intermediate | Advanced parcel search |
| 09 | [Polygon search](../recipes/09-polygon-search/) | Intermediate | Advanced parcel search + geometry |
| 10 | [Portfolio enrichment](../recipes/10-portfolio-enrichment/) | Business | Standard parcel access |
| 11 | [Redevelopment screen](../recipes/11-redevelopment-screen/) | Business, gated | Capacity field capability |
| 12 | [Retail shortlist](../recipes/12-retail-shortlist/) | Business | Advanced parcel search |
| 13 | [Property factsheet](../recipes/13-property-factsheet/) | Business | Parcel + optional zoning |
| 14 | [Snapshot diff](../recipes/14-snapshot-diff/) | Business | Standard parcel access |
| 15 | [Due diligence](../recipes/15-due-diligence/) | Business | Parcel + optional zoning |
| 16 | [MCP tools](../recipes/16-mcp-tools/) | Advanced | Read-only allow-listed tools |
| 17 | [Appraiser zoning lookup](../recipes/17-appraiser-zoning-lookup/) | Business | Direct V2 + hosted MCP equivalent |
| 18 | [Location Search](../recipes/18-location-search/) | Beginner / preview | Suggest/retrieve/forward; no required county ID; live verification pending |
| 19 | [Address to zoning](../recipes/19-address-to-zoning/) | Beginner | One-request zoning lookup; fixture-tested, live verification pending |
| 20 | [Parcel zoning](../recipes/20-parcel-zoning/) | Beginner | Typed zoning for a known parcel; fixture-tested, live verification pending |
| 21 | [Abutting parcels](../recipes/21-abutting-parcels/) | Intermediate | Neighbor zoning and centroid directions; one bounded request |
| 22 | [Expanded parcel detail](../recipes/22-expanded-parcel-detail/) | Intermediate | Resource groups, explicit units, uses, standards, setbacks and development capacity |

Every row has seven runnable language entry points. Runtime-specific CI plus `tests/validate_repository.py` enforce completeness.


## Browse by problem

- **Zoning by address/APN:** 19
- **Interactive autocomplete:** 18 suggest → retrieve, then use the returned parcel identity.
- **One-off address/APN resolution:** 18 forward; inspect ambiguous or empty results.
- **Known parcel:** 03 lookup with an entitled county; 20 reads zoning for its returned identity. Recipe 04 retains the older query contract.
- **Common parcel filters:** 05 simple search. Use 08 only for typed filters marked available by field discovery.
- **Development/redevelopment:** 08 → 09 → 11; 22 for detailed parcel projections.
- **Abutting parcels:** 21; do not infer boundary relationships from centroid directions.
- **Site selection:** 08 → 09 → 12
- **Portfolio enrichment:** 10
- **Brokerage/due diligence:** 13 → 14 → 15
- **Appraisal:** 17
- **AI/MCP:** 16 plus [integrations/mcp](../integrations/mcp/)
