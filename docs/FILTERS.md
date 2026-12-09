# ZAMEENZONE Search & Filter Specification

This document defines the canonical search and filter contract across the UI (`SearchResultsView`, `HeroSearchBar`), REST API (`/api/v1/search`), and PostgreSQL engine (`PostgresSearchEngine`).

## 1. Eligibility Invariants (Always Applied)
Every public search query MUST enforce these filters unconditionally:
- `Listing.status = 'PUBLISHED'` — `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `REJECTED`, `SUSPENDED`, `EXPIRED`, `SOLD`, `RENTED`, and `WITHDRAWN` listings never appear.
- `Listing.deletedAt IS NULL` and `Property.deletedAt IS NULL`.
- Query-time expiry: `(Listing.expiresAt IS NULL OR Listing.expiresAt > NOW())`. Expired listings are excluded immediately without waiting for cron.

## 2. Supported Filter Parameters & Query-String Keys

| UI / URL Key | API Parameter | Type / Semantics |
| --- | --- | --- |
| `q` | `q` | Free text, English, Urdu, or Roman Urdu smart query (`ghar`, `makaan`, `plot`, `dukaan`, `kiraya`, `گھر`, `کرایہ`, etc.). Matched via PostgreSQL `tsvector` (`searchVector`) + `pg_trgm` `word_similarity` + synonym expansion + rule/Gemini NL extraction. |
| `purpose` | `purpose` | Exact match on `Listing.purpose` (`SALE`, `RENT`, `LEASE`, `NEW_PROJECT`, `INSTALLMENTS`, `SHORT_TERM_RENTAL`, `WANTED`, `EXCHANGE`, `AUCTION`, `PLOT_FILE`). |
| `category` | `category` | Exact match on `Property.category` (`RESIDENTIAL`, `COMMERCIAL`, `LAND`, `INDUSTRIAL`, `SPECIAL_PURPOSE`). |
| `subType` | `subType` | Exact match on `Property.subType` (`HOUSE`, `FLAT`, `APARTMENT`, `PORTION`, `FARMHOUSE`, `RESIDENTIAL_PLOT`, `COMMERCIAL_PLOT`, `SHOP`, `OFFICE`, `WAREHOUSE`, etc.). |
| `city` | `city` | Case-insensitive match including all descendant `LocationNode` entries (city -> zone -> locality/society) across `city`, `district`, `province`, and `locality`. Also recognizes Pakistani abbreviations & Urdu names (`swl`/`ساہیوال` -> Sahiwal, `lhr`/`lahor` -> Lahore, `isb` -> Islamabad, `rwp` -> Rawalpindi, `khi` -> Karachi). |
| `locality` | `locality` | Case-insensitive substring match across `Property.locality`, `Property.phaseName`, `Property.blockName`, and linked `Society.name`. |
| `societyId` | `societyId` | Exact match on `Listing.societyId`. |
| `phase` | `phase` | Case-insensitive match across `Property.phaseName` and linked `SocietyPhase.name`. |
| `block` | `block` | Case-insensitive match across `Property.blockName` and linked `SocietyBlock.name`. |
| `minPrice`, `maxPrice` | `minPriceRupees`, `maxPriceRupees` | Inclusive PKR range (`pricePaisa >= min * 100` and `pricePaisa <= max * 100`). Supports numeric PKR values AND Pakistani suffixes (`50 lakh`, `2.5 crore`, `1.2 cr`, `85 lac`, `500k`, `لاکھ`, `کروڑ`). |
| `minArea`, `maxArea`, `areaUnit` (or `minAreaSqFt`, `maxAreaSqFt`) | `minAreaSqFt`, `maxAreaSqFt` | Inclusive area range normalized to square feet (`Property.normalizedAreaSqFt`). When `minArea`/`maxArea` + `areaUnit` (`SQFT`, `SQYD`, `SQM`, `MARLA`, `KANAL`, `ACRE`, `HECTARE`) are supplied, values are converted via `toSquareFeet(value, unit, 225)` (default Lahore/Pakistan standard 225 sq.ft/marla; explicit `marlaStandard` query param overrides if 225/250/272.25). |
| `bedrooms` | `bedrooms` | `N+` semantics (`Property.bedrooms >= N`). |
| `bathrooms` | `bathrooms` | `N+` semantics (`Property.bathrooms >= N`). |
| `furnished` | `furnished` | Boolean filter (`"true"` -> furnished only, `"false"` -> unfurnished only, omitted -> all). |
| `condition` | `condition` | Exact match on `Property.condition` (`BRAND_NEW`, `EXCELLENT`, `GOOD`, `RENOVATION_NEEDED`, `UNDER_CONSTRUCTION`). |
| `amenities`, `amenitiesMode` | `amenities`, `amenitiesMode` | Comma-separated or repeated `amenities` tokens matched case-insensitively against `Property.amenitiesJson`. `amenitiesMode`: `AND` (default — listing must have ALL selected amenities) or `OR` (listing must have AT LEAST ONE). |
| `verifiedOnly` | `verifiedOnly` | Boolean (`"true"`). Requires an active `VerificationRequest` with `status = 'APPROVED_BADGE'`. |
| `postedWithinDays` | `postedWithinDays` | Positive integer (`1`, `7`, `30`). Requires `COALESCE(publishedAt, createdAt) >= NOW() - interval`. |
| `sellerType` | `sellerType` | `OWNER` (`relationshipToProp = 'OWNER'`) or `AGENT` (`relationshipToProp = 'AUTHORIZED_AGENT'`). |
| `minLat`, `maxLat`, `minLng`, `maxLng` | `bounds` | Rectangular map bounding-box filter (requires all four valid coordinates and `minLat <= maxLat`, `minLng <= maxLng`). |
| `lat`, `lng`, `radiusKm` | `lat`, `lng`, `radiusKm` | Circular radius filter in kilometers: fast SQL bounding-box prefilter followed by spherical Haversine distance `<= radiusKm`. |
| `sort` | `sort` | `relevance` (default: sponsored priority + `ts_rank` + newest), `newest`, `price_asc`, `price_desc`, `area_asc`, `area_desc`. |
| `page`, `pageSize` | `page`, `pageSize` | 1-based `page >= 1`, `1 <= pageSize <= 50` (default `12`). |

## 3. UI State & Pagination Rules
1. **Two-way URL synchronization**: Initial filter state hydrates from `URLSearchParams`. Every filter submission, quick-toggle (`verifiedOnly`, `sort`), filter reset, or page change updates the URL query string (`router.replace(..., { scroll: false })`) so browser reload, back/forward navigation, and link sharing reproduce the exact same result set.
2. **Automatic page reset**: Whenever any filter criterion or sort order changes, `page` MUST reset to `1` before fetching so narrowing filters never strands the user on an empty page >= 2.
3. **Count consistency**: `total` returned by `/api/v1/search` and displayed in the UI (`N active listings found`) MUST come from the exact same SQL `WHERE` clause as `items`.
4. **Defensive bounds**: Contradictory ranges (`minPrice > maxPrice`, `minArea > maxArea`), inverted coordinates, unknown enum strings, SQL wildcards (`%`, `_`), or special `tsquery` punctuation (`&`, `|`, `!`, `(`, `)`) must never throw 500 or bypass parameterization — they return an empty or sanitized result cleanly.
