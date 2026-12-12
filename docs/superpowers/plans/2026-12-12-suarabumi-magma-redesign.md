# SuaraBumi MAGMA Integration & UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect all relevant MAGMA Indonesia API endpoints (location awareness, press releases, visual CCTV, helicorder, dashboard statistics, and per-volcano VAR) into SuaraBumi's FastAPI backend and Next.js frontend while simplifying the UI to a single general-public view, placing Virtual Presenter 3D above all explanation text, removing airport icons, and keeping all non-backend simulation features intact under explicit demo controls.

**Architecture:** Extend `backend/` with allowlisted, cached, rate-limited endpoints in `magma_service.py`, `magma_public.py`, and `main.py` returning the standard MAGMA envelope (`source`, `fetched_at`, `stale`, `disclaimer`, `data`). On `frontend/`, add typed clients and HTML-to-plain-text sanitization, adapt `useSuaraBumiStore` and `SuaraBumiMap` so official MAGMA volcano and earthquake markers open `UnifiedSidePanel`, enrich GPS/address checks with `/api/magma/my-location`, and reorganize `Info Terkini` and `DirectoryPortal` into clean Opsi A layouts (official MAGMA first, demo simulations triggered explicitly).

**Tech Stack:** Python 3, FastAPI, HTTPX, SQLite, unittest (Backend); Next.js 15 App Router, React 19, TypeScript, Tailwind CSS 4, Zustand, TanStack Query, MapLibre GL JS, Three.js, Recharts, Node test runner (`node --test`) (Frontend).

**Spec:** [2026-12-12-suarabumi-magma-redesign-design.md](../specs/2026-12-12-suarabumi-magma-redesign-design.md)

## Global Constraints

- Follow [AGENTS.md](../../../AGENTS.md): all MAGMA calls stay strictly server-side in FastAPI; never expose `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, or bearer tokens in `frontend/`, `NEXT_PUBLIC_*`, or logs.
- Maintain SQLite caching (`ttl >= 3` seconds) and shared atomic quota enforcement (`50/min`, `4000/day` default) across every new endpoint; return `stale: true` only inside the stale window and HTTP `503` outside it.
- Only register endpoints and query parameters verified in `backend/MAGMA - OPEN API v2 (Public).postman_collection.json`; set `follow_redirects=False` on all upstream HTTPX calls.
- Every official MAGMA view must display `"MAGMA Indonesia, PVMBG"`, timestamp (`fetched_at` or official report time), stale/archive status when applicable, and `"SuaraBumi bukan kanal peringatan resmi PVMBG."`
- Never use `dangerouslySetInnerHTML` for MAGMA HTML responses (`press-release` `content`, `earthquake-tsunami` `deskripsi`/`rekomendasi`); sanitize into clean plain text/paragraphs.
- Remove `Warga / Analis` mode toggle and remove all airport icons/lists; preserve all other frontend-only simulation features (LSTM 24h, ash trajectory T+00..T+24j, 3D plume/pulse, ShakeMap MMI, inaRISK polygons, Dijkstra vs Shortest Path, 3D Presenter + browser TTS, Accessibility & Voice widget) under clear demo labels.

## Review Focus

- Invalid/out-of-range coordinates (`lat`, `lng`), malformed volcano codes, or invalid press-release slugs must return HTTP `422` without calling upstream MAGMA or expanding cache keys unboundedly.
- MAGMA HTML fields containing entities (`&ndash;`, `&deg;`, `&emsp;`) or nested tags (`<p>`, `<br>`, `<script>`) must render as clean readable Indonesian text with zero raw HTML tags or XSS vectors.
- Clicking an official MAGMA volcano marker (`ga_code`) whose name is not in the 6 demo `VOLCANOES` records (e.g., `Ili Lewotolok`, `Ibu`, `Dukono`) must still open `UnifiedSidePanel`, show official VAR/visual/helicorder data, drive `VirtualPresenter3D`, and compute an appropriate adaptive demo button without crashing or falling back to Anak Krakatau text.
- If the backend is offline or returns `503`, `Info Terkini`, `DirectoryPortal`, and GPS location checks must gracefully display `"Data resmi MAGMA belum tersedia"` while keeping demo simulations usable without claiming official status.
- When `stale: true`, `OfficialMagmaData`, `UnifiedSidePanel`, `Info Terkini`, and `BottomChyron` must explicitly display stale/archive badges and must not treat stale volcano/earthquake markers as fresh current markers on the map.

---

### Task 1: Expand Backend MAGMA Allowlist & Public Location Awareness

**Files:**
- Create: `backend/magma_public.py`
- Modify: `backend/magma_service.py:17-25`
- Modify: `backend/magma_transport.py:60-97` (support validated path-segment lookup helper or dynamic allowlisted path patterns safely)
- Modify: `backend/main.py:13-109`
- Test: `backend/tests/test_main.py`, `backend/tests/test_magma_public.py`

**Interfaces:**
- Produces FastAPI endpoints:
  - `GET /api/magma/press-releases?page=1&limit=10&volcode=&search=` -> envelope wrapping `/api/v2/press-release`
  - `GET /api/magma/press-releases/{route}` -> envelope wrapping `/api/v2/press-release/{route}`
  - `GET /api/magma/visuals` -> envelope wrapping `/api/v2/volcano/visual`
  - `GET /api/magma/helicorders` -> envelope wrapping `/api/v2/volcano/helicorder`
  - `GET /api/magma/statistics?period=7` -> envelope wrapping `/api/v2/geohazard-dashboard/statistics`
  - `GET /api/magma/volcanoes/{code}/reports` -> envelope wrapping `/api/v2/volcano/var/{code}`
  - `GET /api/magma/my-location?lat={float}&lng={float}` -> envelope wrapping `/api/public/geohazard/my-location`
- Produces `backend/magma_public.py`:
  - `async def get_my_location(lat: float, lng: float) -> dict`

- [ ] **Step 1: Write failing backend tests for new endpoints, input validation, and public location caching**

Create `backend/tests/test_magma_public.py` testing:
1. `test_my_location_validates_coords_and_uses_rounded_cache_key`: calls with `-7.5421, 110.4462` and `-7.5424, 110.4464` hit upstream `/api/public/geohazard/my-location` once, enforce quota, return `stale: false`, and fall back to `stale: true` when upstream returns `503`.
2. `test_rejects_invalid_route_and_volcano_code`: in `backend/tests/test_main.py`, verify `/api/magma/press-releases/..%2Fetc` and `/api/magma/volcanoes/invalid!/reports` and `/api/magma/my-location?lat=999&lng=110` return HTTP `422` without calling transport.
3. `test_press_releases_visuals_helicorders_statistics`: verify `/api/magma/press-releases`, `/api/magma/visuals`, `/api/magma/helicorders`, and `/api/magma/statistics?period=7` return HTTP `200` with `source == "MAGMA Indonesia, PVMBG"` and forward allowlisted params only.

- [ ] **Step 2: Run backend tests to verify they fail**

Run: `python -m unittest discover -s backend/tests -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'magma_public'` and 404 on new routes.

- [ ] **Step 3: Implement `magma_public.py`, expand `magma_service.py`, add validated dynamic path support in `magma_transport.py`, and wire routes in `main.py`**

- In `backend/magma_service.py`, add verified `EndpointSpec` entries:
  - `"press_releases": EndpointSpec("/api/v2/press-release", frozenset({"page", "limit", "volcode", "search", "start_date", "end_date"}), 600, 3600)`
  - `"visuals": EndpointSpec("/api/v2/volcano/visual", frozenset(), 600, 3600)`
  - `"helicorders": EndpointSpec("/api/v2/volcano/helicorder", frozenset(), 600, 3600)`
  - `"statistics": EndpointSpec("/api/v2/geohazard-dashboard/statistics", frozenset({"period"}), 600, 3600)`
- In `backend/magma_transport.py`, add `async def get_json_path(self, endpoint_key: str, path_suffix: str, cache_seconds: int, stale_seconds: int) -> MagmaResult` or allow safe regex-validated suffix lookup for `"press_release_detail"` (`/api/v2/press-release/{route}`) and `"volcano_var_by_code"` (`/api/v2/volcano/var/{code}`) so `path_suffix` cannot contain `/`, `..`, or query injection (`re.fullmatch(r"[a-z0-9-]+", route)` and `re.fullmatch(r"[A-Z0-9]{2,6}", code)`).
- In `backend/magma_public.py`, implement `get_my_location(lat: float, lng: float, client: httpx.AsyncClient | None = None)` validating `-90 <= lat <= 90` and `-180 <= lng <= 180`, rounding to 3 decimals for cache key `f"my-location:{lat:.3f}:{lng:.3f}"`, reserving quota via `transport.state.reserve_request(...)`, calling `MAGMA_BASE_URL + "/api/public/geohazard/my-location"` with `follow_redirects=False`, caching 1800s fresh / 3600s stale, and returning the standard envelope.
- In `backend/main.py`, expose all 7 routes with `Query(...)` bounds (`page: 1..1000`, `limit: 1..50`, `period: 1..30`, `lat: -90..90`, `lng: -180..180`, validated `route` and `code` returning `422` on `ValueError`).

- [ ] **Step 4: Run backend test suite to verify pass**

Run: `python -m unittest discover -s backend/tests -v`
Expected: All backend tests PASS.

- [ ] **Step 5: Commit Task 1**

```bash
git add backend/magma_public.py backend/magma_service.py backend/magma_transport.py backend/main.py backend/tests/test_main.py backend/tests/test_magma_public.py
git commit -m "feat(backend): add allowlisted MAGMA press releases, visuals, helicorders, statistics, VAR detail, and my-location endpoints"
```

---

### Task 2: Frontend MAGMA Types, Client Functions, Sanitizer & Simulation Capability Helper

**Files:**
- Modify: `frontend/src/types/disaster.ts`
- Modify: `frontend/src/services/magma.ts`
- Modify: `frontend/src/hooks/useDisasterQueries.ts`
- Create: `frontend/src/lib/magmaHelpers.ts`
- Create: `frontend/src/lib/magmaHelpers.test.mjs`

**Interfaces:**
- Produces `frontend/src/lib/magmaHelpers.ts`:
  - `export function stripHtmlToText(html?: string | null): string`
  - `export function formatWibDateTime(value?: string | null): string`
  - `export type VolcanoSimCapability = "eruption" | "quake" | "both" | "none"`
  - `export function deriveVolcanoSimCapability(volcano: MagmaVolcano, report?: MagmaVarReport | null): { capability: VolcanoSimCapability; reason: string; matchedDemoVolcanoId: string | null; matchedDemoQuakeId: string | null }`
  - `export function buildOfficialVolcanoBroadcast(volcano: MagmaVolcano, report?: MagmaVarReport | null): string[]`
  - `export function buildOfficialQuakeBroadcast(quake: MagmaEarthquake): string[]`
  - `export function buildOfficialLocationBroadcast(locationName: string, awareness: MagmaMyLocationData): string[]`
- Produces `frontend/src/services/magma.ts` exports:
  - `getMagmaPressReleases(params?: { page?: number; limit?: number; volcode?: string; search?: string })`
  - `getMagmaPressReleaseDetail(route: string)`
  - `getMagmaVisuals()`
  - `getMagmaHelicorders()`
  - `getMagmaStatistics(period?: number)`
  - `getMagmaVolcanoReportsByCode(code: string)`
  - `getMagmaMyLocation(lat: number, lng: number)`
- Produces `frontend/src/hooks/useDisasterQueries.ts` hooks:
  - `useMagmaPressReleasesQuery`, `useMagmaPressReleaseDetailQuery`, `useMagmaVisualsQuery`, `useMagmaHelicordersQuery`, `useMagmaStatisticsQuery`, `useMagmaVolcanoReportQuery`

- [ ] **Step 1: Write failing unit tests in `frontend/src/lib/magmaHelpers.test.mjs`**

Test:
1. `stripHtmlToText('<p style="text-align: justify;">Gempa &ndash; 20&deg;C<script>alert(1)</script></p>')` returns `'Gempa – 20°C'` with zero tags or script content.
2. `deriveVolcanoSimCapability`:
   - Volcano with `ga_status: 3` and `gempa.deskripsi: ["22 kali gempa Letusan/Erupsi..."]` returns `capability: "eruption"` (or `"both"` if volcanic quakes also present).
   - Volcano with `ga_status: 2`, `has_vona: false`, and `gempa.deskripsi: ["12 kali gempa Vulkanik Dangkal..."]` (no eruption/hembusan) returns `capability: "quake"`.
   - Volcano with `ga_status: 1`, `has_vona: false`, and only `Tektonik Jauh` / nihil returns `capability: "none"`.
3. `buildOfficialVolcanoBroadcast` includes official volcano name, `"Level X"`, `"MAGMA Indonesia"`, and visual/recommendation sentences without hardcoded Anak Krakatau Sep 2026 text.

- [ ] **Step 2: Run Node tests to verify they fail**

Run: `node --test frontend/src/lib/magmaHelpers.test.mjs`
Expected: FAIL because `magmaHelpers.ts` does not exist yet.

- [ ] **Step 3: Implement types, service fetchers, TanStack hooks, and `magmaHelpers.ts`**

- Expand `MagmaVarReport`, `MagmaVen`, `MagmaVona`, `MagmaEarthquake` types in `frontend/src/services/magma.ts` to cover all fields observed in the Postman Collection (`klimatologi`, `visual.foto`, `deskripsi.visual`, `deskripsi.instrumental`, `rekomendasi`, `deskripsi` HTML, `kota_terdekat`, `lokasi`, `thumbnail`, `share`), and add types `MagmaPressReleaseItem`, `MagmaPressReleaseDetail`, `MagmaVisualItem`, `MagmaHelicorderItem`, `MagmaStatistics`, and `MagmaMyLocationData`.
- Implement `magmaHelpers.ts` (pure TypeScript compatible with `--experimental-strip-types` or compiled/clean ESM test import; keep `.ts` free of `@/` path aliases inside helper if tested directly with Node `--experimental-strip-types`, or test via `tsx`/Node strip-types cleanly).
- Add the new fetchers in `services/magma.ts` and React Query hooks (600_000 ms stale/refetchInterval, `retry: false`) in `hooks/useDisasterQueries.ts`.

- [ ] **Step 4: Run Node test and `tsc --noEmit`**

Run: `node --experimental-strip-types --test frontend/src/lib/magmaHelpers.test.mjs` and `cd frontend; npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add frontend/src/types/disaster.ts frontend/src/services/magma.ts frontend/src/hooks/useDisasterQueries.ts frontend/src/lib/magmaHelpers.ts frontend/src/lib/magmaHelpers.test.mjs
git commit -m "feat(frontend): add MAGMA types, API clients, query hooks, HTML sanitizer, and adaptive sim helpers"
```

---

### Task 3: Remove `Warga/Analis` Toggle, Remove Airport Icons/Data & Extend Store for Official Selection

**Files:**
- Modify: `frontend/src/types/disaster.ts`
- Modify: `frontend/src/data/mockGeohazard.ts`
- Modify: `frontend/src/store/useSuaraBumiStore.ts`
- Modify: `frontend/src/components/icons/VolcanoAnimatedIcon.tsx`
- Modify: `frontend/src/components/shell/FloatingPillNavbar.tsx`
- Modify: `frontend/src/components/shell/MapLegendWidget.tsx`
- Modify: `frontend/src/components/accessibility/AccessibilityWidget.tsx`

**Interfaces:**
- `useSuaraBumiStore` removes `userMode` / `setUserMode` and adds:
  - `selectedOfficialVolcanoCode: string | null`
  - `selectedOfficialQuakeId: string | null`
  - `officialLocationAwareness: MagmaEnvelope<MagmaMyLocationData> | null`
  - `selectOfficialVolcano: (code: string, coords?: [number, number], openPanel?: boolean) => void`
  - `selectOfficialQuake: (id: string, coords?: [number, number], openPanel?: boolean) => void`
  - `setOfficialLocationAwareness: (data: MagmaEnvelope<MagmaMyLocationData> | null) => void`

- [ ] **Step 1: Update `disaster.ts`, `mockGeohazard.ts`, and `VolcanoAnimatedIcon.tsx`**

- Remove `UserMode`, `AffectedAirport`, and `AFFECTED_AIRPORTS` (and `createAirportMarkerNode`, `SHORT_AIRPORT_NAMES`). Keep `AFFECTED_DISTRICTS`, `ASH_TRAJECTORY_FRAMES`, `ATMOSPHERIC_WINDS`, `INARISK_REGION_ZONES`, `VOLCANOES`, `EARTHQUAKES`, `USER_LOCATION_SCENARIOS`, `LSTM_FORECAST_DATA`, `LSTM_METRICS` intact (removing `closedAirportCount` or airport text references where appropriate without breaking `AshTrajectoryFrame`).
- Update `UserLocationScenario` in `geoUtils.ts` / `mockGeohazard.ts` so generic location copy does not reference "8 bandara terdampak".

- [ ] **Step 2: Update `useSuaraBumiStore.ts`**

- Remove `userMode` and `setUserMode`.
- Add `selectedOfficialVolcanoCode`, `selectedOfficialQuakeId`, `officialLocationAwareness`, and their actions (`selectOfficialVolcano`, `selectOfficialQuake`, `setOfficialLocationAwareness`).
- When `clearLocation` runs, also clear `officialLocationAwareness`.

- [ ] **Step 3: Remove `Warga / Analis` toggle from `FloatingPillNavbar.tsx` and airport references from `MapLegendWidget.tsx` & `AccessibilityWidget.tsx`**

- Remove the desktop `Warga / Analis` segmented control in `FloatingPillNavbar.tsx`.
- Update `MapLegendWidget.tsx` `ashPlume` description from `"Awan asap abu-abu gelap + bandara"` to `"Awan asap abu-abu gelap + titik kecamatan demo"`.
- Update `AccessibilityWidget.tsx` default `handleReadPageAloud` copy to remove `"dan 8 bandara"` and read active official status or general national guidance.

- [ ] **Step 4: Run TypeScript check**

Run: `cd frontend; npx tsc --noEmit`
Expected: May show temporary references in `SuaraBumiMap.tsx`, `UnifiedSidePanel.tsx`, and `DirectoryPortal.tsx` until Tasks 4–6 complete (verify only expected call sites remain).

- [ ] **Step 5: Commit Task 3**

```bash
git add frontend/src/types/disaster.ts frontend/src/data/mockGeohazard.ts frontend/src/store/useSuaraBumiStore.ts frontend/src/components/icons/VolcanoAnimatedIcon.tsx frontend/src/components/shell/FloatingPillNavbar.tsx frontend/src/components/shell/MapLegendWidget.tsx frontend/src/components/accessibility/AccessibilityWidget.tsx frontend/src/lib/geoUtils.ts
git commit -m "refactor(frontend): remove Warga/Analis toggle and airport markers while adding official selection store state"
```

---

### Task 4: Wire Official Map Markers & GPS/Search Location Awareness

**Files:**
- Modify: `frontend/src/components/map/SuaraBumiMap.tsx`
- Modify: `frontend/src/components/shell/FloatingPillNavbar.tsx`
- Modify: `frontend/src/lib/geoUtils.ts`

**Interfaces:**
- Clicking an official volcano marker (`official-volcano`) calls `selectOfficialVolcano(volcano.ga_code, [volcano.ga_lon_gapi, volcano.ga_lat_gapi], true)` and flies to it.
- Clicking an official earthquake marker (`official-quake`) calls `selectOfficialQuake(quake.id, [quake.longitude, quake.latitude], true)` and flies to it.
- `FloatingPillNavbar` GPS/Search handlers fetch `getMagmaMyLocation(coords[1], coords[0])` in parallel/sequence and store it via `setOfficialLocationAwareness(...)` (falling back gracefully to `null` if offline while still setting the location pin & demo route comparison).

- [ ] **Step 1: Remove all airport marker creation and visibility logic in `SuaraBumiMap.tsx`**

Delete `AFFECTED_AIRPORTS` loop and `airport` marker filtering in `SuaraBumiMap.tsx`, keeping `district`, `volcano`, `quake`, `ashPlume`, `shakeMap`, `inarisk`, `routes`, and Three.js `threeLayer` intact.

- [ ] **Step 2: Connect official volcano & earthquake markers in `SuaraBumiMap.tsx` directly to `UnifiedSidePanel`**

Replace the static MapLibre popup handlers on `official-volcano` and `official-quake` markers with `selectOfficialVolcano(...)` and `selectOfficialQuake(...)` + `map.flyTo(...)`. Ensure `marker` cursor and accessible `aria-label` remain clear.

- [ ] **Step 3: Connect `getMagmaMyLocation` in `FloatingPillNavbar.tsx` for GPS and Address Search**

When `handleUseGps` or `handleSearchSubmit` resolves coordinates:
- Build the location scenario (`buildScenarioFromCoords(...)`) and set `setCustomGpsScenario(scenario, source)` as before.
- Concurrently call `getMagmaMyLocation(coords[1], coords[0])` inside `try/catch`, storing the result in `setOfficialLocationAwareness(res)` (or `null` on error so UI shows unavailable official state rather than faking official safety).

- [ ] **Step 4: Run `npx tsc --noEmit`**

Run: `cd frontend; npx tsc --noEmit`
Expected: Zero errors in `SuaraBumiMap.tsx` and `FloatingPillNavbar.tsx`.

- [ ] **Step 5: Commit Task 4**

```bash
git add frontend/src/components/map/SuaraBumiMap.tsx frontend/src/components/shell/FloatingPillNavbar.tsx frontend/src/lib/geoUtils.ts
git commit -m "feat(map): connect official MAGMA markers to side panel and wire my-location awareness on GPS/search"
```

---

### Task 5: Redesign `UnifiedSidePanel.tsx` (Presenter Always at Top + Official Detail + Adaptive Simulation CTA)

**Files:**
- Modify: `frontend/src/components/panels/UnifiedSidePanel.tsx`

**Interfaces:**
- Consumes `useMagmaVolcanoesQuery(true)`, `useMagmaReportsQuery(true)`, `useMagmaVolcanoReportQuery(...)`, `useMagmaEarthquakesQuery(true)`, `useMagmaVisualsQuery(isPanelOpen && panelContext === "volcano-detail")`, `useMagmaHelicordersQuery(isPanelOpen && panelContext === "volcano-detail")`, `officialLocationAwareness`, and `deriveVolcanoSimCapability`.

- [ ] **Step 1: Refactor `UnifiedSidePanel.tsx` context resolution for Official MAGMA vs Active Demo Simulation**

- Keep `VirtualPresenter3D` rendered **first at the top** of the scrollable panel body across every `panelContext` (`volcano-detail`, `earthquake`, `location`, `route`) before any explanatory text.
- Remove the blanket amber `"Skenario dan prediksi di panel ini adalah simulasi..."` banner at the top when displaying official MAGMA data; instead put explicit attribution banners on each section (`"MAGMA Indonesia, PVMBG • Diambil ... • Cache aktif/lama • SuaraBumi bukan kanal peringatan resmi"` vs `"Simulasi & Prediksi (Demo)"`).
- Remove all `userMode === "analyst"` conditionals; show clear, plain-Indonesian summaries for everyone, and place technical items (Helicorder preview, LSTM demo chart) in clean collapsible/sectioned blocks with plain explanations.

- [ ] **Step 2: Implement Official Volcano Detail + Adaptive Demo Simulation CTA**

- When `selectedOfficialVolcanoCode` matches a volcano in `officialVolcanoes.data` (and no conflicting demo-only volcano was forced):
  - Display official level badge (`Level 1–4`), province/regency, elevation, `since.date`, official visual observation, wind/climatology (`klimatologi.deskripsi`), recorded volcanic earthquakes (`gempa.deskripsi`), and official recommendation (`rekomendasi`) from `reports`.
  - If `visuals` or `helicorders` contain entries matching `ga_code`, show an expandable **"Foto CCTV Pos Pengamatan"** and **"Rekaman Seismogram (Helicorder)"** card with timestamp.
  - Compute `deriveVolcanoSimCapability(volcano, varReport)` and render the adaptive **Simulasi Demo** button (`Demo Simulasi Erupsi & Arah Abu`, `Demo Simulasi Gempa Vulkanik`, both, or `"Kondisi Resmi Level I Normal"`).
  - Show `LstmForecastChart` inside a dedicated `"Prediksi Kegempaan LSTM 24j (Simulasi Demo)"` collapsible or bottom card when a matched demo profile exists (or clearly labeled illustrative simulation).
  - Feed `buildOfficialVolcanoBroadcast(volcano, varReport)` to `VirtualPresenter3D` (or simulation script when `activeSimulation` is active for it).

- [ ] **Step 3: Implement Official Earthquake Detail & Official `my-location` Panel**

- For `earthquake` context: when `selectedOfficialQuakeId` matches `officialEarthquakes.data.data`, show magnitude, depth, `local_datetime`, `kota_terdekat`, tsunami potential, sanitized `deskripsi` & `rekomendasi` via `stripHtmlToText`, optional study `thumbnail`, and button **`Demo Simulasi Zona Wilayah inaRISK di Peta`**.
- For `location` context: display **Analisis Lokasi Resmi MAGMA/PVMBG** (`provinsi`, `kab_kota`, `volcano` KRB, `ground_movement` kerentanan, `earthquake` KRB MMI, `tsunami` KRB) with attribution when `officialLocationAwareness` exists, plus a clear fallback message if unavailable, followed by the **Rute Evakuasi Risk-Aware (Simulasi Demo)** CTA.

- [ ] **Step 4: Run `npx tsc --noEmit`**

Run: `cd frontend; npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit Task 5**

```bash
git add frontend/src/components/panels/UnifiedSidePanel.tsx
git commit -m "feat(panel): redesign UnifiedSidePanel with top Presenter 3D, official MAGMA data, and adaptive demo buttons"
```

---

### Task 6: Redesign `Info Terkini` (User-Friendly News) & `Erupsi & Gempa` Directory (Opsi A)

**Files:**
- Create: `frontend/src/components/directory/NewsUpdatesView.tsx`
- Modify: `frontend/src/components/directory/DirectoryPortal.tsx`
- Modify: `frontend/src/components/directory/OfficialMagmaData.tsx` (remove duplication or repurpose as shared attribution/status summary strip)
- Modify: `frontend/src/components/shell/BottomChyron.tsx`
- Modify: `frontend/src/components/accessibility/AccessibilityWidget.tsx`

**Interfaces:**
- `NewsUpdatesView` accepts `{ onSelectPresenterScript: (heading: string, sub: string, sentences: string[]) => void }` so clicking `"Dengarkan Berita"` or selecting a news card updates the top/sticky `VirtualPresenter3D` in `DirectoryPortal`.

- [ ] **Step 1: Create `NewsUpdatesView.tsx` for clean, scannable, user-friendly `Info Terkini`**

- Top summary bar: official counts from `useMagmaStatisticsQuery(true)` (`VAR 24j`, `VEN`, `VONA`) + explicit MAGMA attribution & disclaimer.
- Filter pills:
  - `Semua Berita Resmi`
  - `Peringatan Aktif` (CAP Feed + CAP VEN detail showing `Aktif Berlaku` vs `Arsip Laporan`)
  - `Letusan & Abu` (VEN + VONA latest, plain-language summary, ash height summit vs ASL, recommendation)
  - `Gempa Bumi` (Kajian Gempa latest with sanitized text, magnitude/depth/tsunami badge, `"Lihat di Peta"`)
  - `Klarifikasi Hoaks & Laporan Khusus` (`press-releases` list with letter number, date, `"Baca Lengkap"` drawer/inline reader calling `useMagmaPressReleaseDetailQuery(route)` + `stripHtmlToText`)
  - `Simulasi Prediksi (Demo)` (preserved demo `DISASTER_FEED_ITEMS` with explicit `SIMULASI DEMO` badge and `"Demo Simulasi di Peta"` button).
- Every news card includes a `"Bacakan di Presenter"` action so the top/sticky `VirtualPresenter3D` reads that exact official report.

- [ ] **Step 2: Refactor `DirectoryPortal.tsx` (Opsi A, 3 Sub-Tabs, Sticky Presenter at Top)**

- On mobile & desktop, keep `VirtualPresenter3D` above the explanation list (`lg:sticky lg:top-4` on right column, first in DOM/mobile order above content).
- When `activeNavTab === "updates"`, render `<NewsUpdatesView />`.
- When `activeNavTab === "directory"`, render 3 sub-tabs:
  1. `Gunung Api (MAGMA)`: status-level counts (`status-levels`), Level I–IV filter, search box by volcano/province name, cards for all 69 official volcanoes merged with `reports` (VAR) showing visual/wind/earthquake/recommendation, `"Lihat di Peta"`, `"CCTV & Seismik"` expandable, and adaptive simulation button.
  2. `Gempa Bumi (MAGMA)`: list of official earthquake studies (`earthquakes`) with sanitized geological analysis & recommendations, `"Lihat di Peta"`, and `"Simulasi ShakeMap & inaRISK (Demo)"`.
  3. `Simulasi Riset & Abu (Demo)`: preserved `LstmForecastChart` (with volcano selector from demo scenarios), `AshTimelineChart`, and `AFFECTED_DISTRICTS` list (15 kecamatan simulasi, zero airport tabs/data), clearly badged as `"Simulasi Riset & Studi Kasus (Demo)"`.

- [ ] **Step 3: Sync `BottomChyron.tsx` & `AccessibilityWidget.tsx` with official MAGMA news/selection**

- Ensure `BottomChyron.tsx` handles `capFeed` stale/active cleanly and keeps simulation timeline controls working when demo simulation is active.
- Ensure `AccessibilityWidget.tsx` `Bacakan Info` reads the active official MAGMA volcano/quake/feed summary when available instead of hardcoded Sep 2026 text.

- [ ] **Step 4: Run TypeScript check, lint, and production build**

Run: `cd frontend; npx tsc --noEmit; npm run lint; npm run build`
Expected: PASS with 0 errors.

- [ ] **Step 5: Commit Task 6**

```bash
git add frontend/src/components/directory/NewsUpdatesView.tsx frontend/src/components/directory/DirectoryPortal.tsx frontend/src/components/directory/OfficialMagmaData.tsx frontend/src/components/shell/BottomChyron.tsx frontend/src/components/accessibility/AccessibilityWidget.tsx
git commit -m "feat(news,directory): redesign Info Terkini news portal and Opsi A official MAGMA directory"
```

---

### Task 7: End-to-End Verification & Compliance Audit

**Files:**
- Verify: `backend/tests/*`, `frontend/` build & runtime behavior

- [ ] **Step 1: Run all backend unit tests**

Run: `python -m unittest discover -s backend/tests -v`
Expected: All tests PASS.

- [ ] **Step 2: Run all frontend unit tests, TypeScript check, ESLint, and Next.js build**

Run:
- `node --experimental-strip-types --test frontend/src/lib/magmaHelpers.test.mjs`
- `cd frontend; npx tsc --noEmit; npm run lint; npm run build`
Expected: PASS with 0 errors.

- [ ] **Step 3: Live smoke test (Backend FastAPI + Frontend Next.js) & compliance check**

Verify in running app (desktop + mobile viewport):
1. `GET /api/magma/volcanoes`, `/api/magma/press-releases`, `/api/magma/visuals`, `/api/magma/helicorders`, `/api/magma/statistics`, `/api/magma/my-location?lat=-7.542&lng=110.446` return valid envelopes (`source`, `fetched_at`, `stale`, `disclaimer`).
2. Clicking an official volcano/earthquake marker opens `UnifiedSidePanel` with `VirtualPresenter3D` on top, official attribution visible, no airport markers, and no `Warga / Analis` toggle.
3. `Info Terkini` displays active CAP alerts, VEN/VONA, earthquakes, press releases/hoax clarifications, and separated demo predictions.
4. `Erupsi & Gempa` shows 3 clean sub-tabs and preserves LSTM, ash trajectory T+00..T+24j, ShakeMap, inaRISK, and Dijkstra routing.
5. Inspect `git diff` to verify zero credentials or sensitive files were added.

---

## Self-Review

- **Spec coverage:** Every decision in `2026-12-12-suarabumi-magma-redesign-design.md` (7 new backend endpoints, Opsi A separation, no Gerakan Tanah marker/directory tab, no `Warga/Analis` toggle, no airport icons, Presenter 3D always on top, adaptive volcano simulation button, user-friendly `Info Terkini` with press-releases/hoax clarification & statistics, and HTML sanitization) maps directly to Tasks 1–7.
- **Type & interface consistency:** Store actions (`selectOfficialVolcano`, `selectOfficialQuake`, `setOfficialLocationAwareness`), helper functions (`stripHtmlToText`, `deriveVolcanoSimCapability`, `buildOfficialVolcanoBroadcast`, `buildOfficialQuakeBroadcast`, `buildOfficialLocationBroadcast`), and backend route names match across all tasks.
- **Security & compliance:** Input validation (`422` on invalid coordinates/slugs/codes), `follow_redirects=False`, SQLite cache & quota enforcement, zero `dangerouslySetInnerHTML`, and mandatory MAGMA attribution/disclaimer are pinned in Global Constraints and Review Focus tests.
