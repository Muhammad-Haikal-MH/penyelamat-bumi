# SuaraBumi Frontend Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task by task.

**Goal:** Keep the existing map cockpit while making simulated data unmistakable, adding a usable news view, and preparing internal API integration.

**Architecture:** Keep Next.js App Router, Zustand, MapLibre, Three.js, and the current visual system. Put internal API access behind typed services; retain mock data as an explicit demo adapter until the backend is available. Keep one page and the existing panel/directory interaction.

**Tech Stack:** Next.js 15, React 19, TypeScript, Tailwind CSS 4, MapLibre GL JS, Three.js, Zustand, Node built-in test runner.

**Spec:** User-provided `Pasted text.txt` and the approved audit in this chat.

## Global Constraints

- Preserve existing team changes and avoid modifying backend or infrastructure.
- No browser MAGMA credentials or invented external API response shapes.
- Treat every current event, forecast, plume, ShakeMap circle, and route as simulated.
- Never claim that a demo route is safe or that simulated data is an official warning.
- Keep the existing single-map visual identity and mobile layout.

## Review Focus

- GPS coordinates outside demo polygons must never produce an "aman" conclusion or synthetic walking route.
- API mode without a configured base URL must show unavailable state, not silently fall back to demo.
- Browser TTS failure must keep the complete news transcript available without implying audio is playing.
- Mobile navigation must reach news and return to the map without obscured controls.
- Accessibility preferences must survive reload and reset without changing application data.

---

### Task 1: Data contract and provenance

**Files:** Create `frontend/src/services/api.ts`, `frontend/src/services/disasters.ts`, `frontend/.env.example`, `frontend/src/services/api.test.mjs`; modify map legend, panel, directory, and mock labels.

**Interfaces:** `requestInternal<T>(path: string, signal?: AbortSignal): Promise<T>`; `getDataMode(): "demo" | "api" | "invalid"`; typed `DataEnvelope<T>` with provenance and timestamp.

- [x] Add a failing test for API URL resolution, missing configuration, and non-OK responses.
- [x] Implement typed internal API client and feature services; use demo data only in explicit demo mode.
- [x] Label radius circles, ash trajectory, forecast, and routing as illustrative wherever shown.
- [x] Verify tests, TypeScript, and build.

### Task 2: Audiovisual news

**Files:** Modify store, navbar, directory, presenter, mock data/types; create `frontend/src/components/news/NewsDirectory.tsx` and `frontend/src/services/news.ts`.

**Interfaces:** News record with id, title, summary, transcript sentences, source label, update time, mitigation, and related map target.

- [x] Add a failing test for news transcript behavior.
- [x] Add News to existing navigation and a readable news directory/detail using the existing presenter.
- [x] Distinguish browser TTS from silent caption fallback; retain complete transcript in text.
- [x] Verify tests, TypeScript, and build.

### Task 3: Accessibility and final validation

**Files:** Modify accessibility widget, global CSS, and any navigation/panel defects found in browser verification; add tests for preference persistence.

**Interfaces:** Persisted accessibility settings exclude transient `isOpen`; reset clears persisted settings.

- [x] Add failing tests for preference round-trip and reset.
- [x] Add link highlighting, persistence, and reduced-motion/keyboard refinements.
- [x] Verify desktop and mobile navigation and interaction, full tests, TypeScript, build, and diff.
