"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { Compass, Layers, Minus, Navigation2, Plus } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  createTectonicQuakeMarkerNode,
  createUserLocationMarkerNode,
  createVolcanoMarkerNode,
} from "@/components/icons/VolcanoAnimatedIcon";
import { VOLCANO_LEVEL_META } from "@/data/mockGeohazard";
import { useMagmaEarthquakesQuery, useMagmaVolcanoesQuery } from "@/hooks/useDisasterQueries";
import { getBmkgFeltRegions, getBmkgLatestEarthquake, getEruptionTrajectory, getMatchedUsgsContours, getUsgsContours } from "@/services/magma";
import {
  isScenarioThreatened,
  resolveActiveScenario,
} from "@/lib/geoUtils";
import { allVolcanoHazardZones, quakeZonesFromContours, zoneBounds, type ZoneCollection } from "@/lib/hazardZones";
import { formatWibDateTime } from "@/lib/magmaHelpers";
import { buildVolcanoSimulationRoute } from "@/lib/volcanoSimRoute";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

export default function SuaraBumiMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const officialMarkersRef = useRef<maplibregl.Marker[]>([]);
  const routeMarkersRef = useRef<maplibregl.Marker[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const bmkgMarkerRef = useRef<maplibregl.Marker | null>(null);
  const impactDirectionMarkerRef = useRef<maplibregl.Marker | null>(null);
  const impactColumnMarkerRef = useRef<maplibregl.Marker | null>(null);
  const impactRenderedKeyRef = useRef<string | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const isInteractingRef = useRef(false);

  const [mapReady, setMapReady] = useState(false);
  const [sourcesReadyTick, setSourcesReadyTick] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [basemapUnavailable, setBasemapUnavailable] = useState(false);
  const [impactStep, setImpactStep] = useState(0);
  const { data: officialVolcanoes, isError: volcanoesError } = useMagmaVolcanoesQuery(true);
  const { data: officialEarthquakes, isError: earthquakesError } = useMagmaEarthquakesQuery(true);
  const { data: bmkgLatest } = useQuery({
    queryKey: ["suarabumi", "bmkg", "latest-earthquake"],
    queryFn: getBmkgLatestEarthquake,
    staleTime: 300_000,
    refetchInterval: 300_000,
    retry: false,
  });
  const hasOfficialVolcanoes = Array.isArray(officialVolcanoes?.data) && officialVolcanoes.data.some((v) => [1, 2, 3, 4].includes(v.ga_status) && Number.isFinite(v.ga_lon_gapi) && Number.isFinite(v.ga_lat_gapi));
  const hasOfficialEarthquakes = Array.isArray(officialEarthquakes?.data?.data) && officialEarthquakes.data.data.some((q) => Number.isFinite(q.longitude) && Number.isFinite(q.latitude) && Number.isFinite(q.magnitude));

  const layers = useSuaraBumiStore((s) => s.layers);
  const selectedLocationId = useSuaraBumiStore((s) => s.selectedLocationId);
  const customGpsScenario = useSuaraBumiStore((s) => s.customGpsScenario);
  const liveExitRoute = useSuaraBumiStore((s) => s.liveExitRoute);
  const storedRiskRoute = useSuaraBumiStore((s) => s.riskRoute);
  const panelContext = useSuaraBumiStore((s) => s.panelContext);
  const selectedOfficialVolcanoCode = useSuaraBumiStore((s) => s.selectedOfficialVolcanoCode);
  const selectedQuakeId = useSuaraBumiStore((s) => s.selectedQuakeId);
  const focusedMapTarget = useSuaraBumiStore((s) => s.focusedMapTarget);
  const mapPitchMode = useSuaraBumiStore((s) => s.mapPitchMode);
  const isPanelOpen = useSuaraBumiStore((s) => s.isPanelOpen);
  const selectedVolcano = officialVolcanoes?.data?.find((v) => v.ga_code === selectedOfficialVolcanoCode);
  const markerRoute = useMemo(() => selectedVolcano ? buildVolcanoSimulationRoute(selectedVolcano) : null, [selectedVolcano]);
  const riskRoute = !isPanelOpen ? null : panelContext === "volcano-detail" ? markerRoute : panelContext === "route" ? storedRiskRoute : null;
  const toggleMapPitchMode = useSuaraBumiStore((s) => s.toggleMapPitchMode);
  const reducedMotion = useSuaraBumiStore((s) => s.accessibility.reducedMotion);
  const selectOfficialVolcano = useSuaraBumiStore((s) => s.selectOfficialVolcano);
  const selectOfficialQuake = useSuaraBumiStore((s) => s.selectOfficialQuake);
  const selectBmkgQuake = useSuaraBumiStore((s) => s.selectBmkgQuake);
  const impactEvent = useSuaraBumiStore((s) => s.impactEvent);
  const stopImpactEvent = useSuaraBumiStore((s) => s.stopImpactEvent);
  const trajectory = useQuery({
    queryKey: ["impact", "eruption-trajectory", impactEvent],
    queryFn: () => {
      if (!impactEvent || impactEvent.kind !== "eruption" || impactEvent.elevationM === null || impactEvent.plumeHeightM === null || !impactEvent.time) throw new Error("Parameter kolom abu tidak lengkap");
      return getEruptionTrajectory({ latitude: impactEvent.latitude, longitude: impactEvent.longitude, elevationM: impactEvent.elevationM, plumeHeightM: impactEvent.plumeHeightM, time: impactEvent.time });
    },
    enabled: impactEvent?.kind === "eruption" && impactEvent.elevationM !== null && impactEvent.plumeHeightM !== null && Boolean(impactEvent.time),
    staleTime: 86400_000, retry: false,
  });
  const feltRegions = useQuery({
    queryKey: ["impact", "bmkg-regions", impactEvent?.kind === "earthquake" ? impactEvent.id : null],
    queryFn: () => getBmkgFeltRegions(impactEvent!.id),
    enabled: impactEvent?.kind === "earthquake" && impactEvent.source === "BMKG", staleTime: 300_000, retry: false,
  });
  const selectedBmkgQuake = useSuaraBumiStore((s) => s.selectedBmkgQuake);
  const selectedOfficialQuakeId = useSuaraBumiStore((s) => s.selectedOfficialQuakeId);
  const volcanoZones = useSuaraBumiStore((s) => s.volcanoZones);
  const zoneQuake = useMemo(() => {
    if (impactEvent?.kind === "earthquake") return impactEvent;
    if (selectedBmkgQuake) {
      return { kind: "earthquake" as const, id: selectedBmkgQuake.id, latitude: selectedBmkgQuake.latitude, longitude: selectedBmkgQuake.longitude, time: selectedBmkgQuake.datetime, source: "BMKG", magnitude: selectedBmkgQuake.magnitude };
    }
    const official = Array.isArray(officialEarthquakes?.data?.data) ? officialEarthquakes.data.data.find((q) => q.id === selectedOfficialQuakeId) : null;
    if (official && Number.isFinite(official.latitude) && Number.isFinite(official.longitude) && Number.isFinite(official.magnitude) && official.local_datetime) {
      const offset = { WIB: "+07:00", WITA: "+08:00", WIT: "+09:00" }[official.time_zone ?? "WIB"] ?? "+07:00";
      const time = new Date(`${official.local_datetime.replace(" ", "T")}${offset}`);
      if (!Number.isNaN(time.getTime())) {
        return { kind: "earthquake" as const, id: official.id, latitude: official.latitude as number, longitude: official.longitude as number, time: time.toISOString(), source: "MAGMA", magnitude: official.magnitude as number };
      }
    }
    return null;
  }, [impactEvent, selectedBmkgQuake, selectedOfficialQuakeId, officialEarthquakes]);
  const usgsContours = useQuery({
    queryKey: ["impact", "usgs-contours", zoneQuake],
    queryFn: () => {
      if (!zoneQuake) throw new Error("Tidak ada gempa terpilih");
      if (zoneQuake.source === "USGS Earthquake Catalog") return getUsgsContours(zoneQuake.id);
      if (zoneQuake.time && zoneQuake.magnitude !== null) return getMatchedUsgsContours({ latitude: zoneQuake.latitude, longitude: zoneQuake.longitude, magnitude: zoneQuake.magnitude, time: zoneQuake.time });
      throw new Error("Parameter gempa tidak lengkap");
    },
    enabled: Boolean(zoneQuake) && (zoneQuake?.source === "USGS Earthquake Catalog" || (Boolean(zoneQuake?.time) && zoneQuake?.magnitude !== null)), staleTime: 86400_000, retry: false,
  });
  const quakeZones = useMemo<ZoneCollection | null>(() => {
    const features = usgsContours.data?.data.geojson.features;
    if (!zoneQuake || !features?.length) return null;
    const zones = quakeZonesFromContours(features as Parameters<typeof quakeZonesFromContours>[0]);
    return zones.features.length ? zones : null;
  }, [usgsContours.data, zoneQuake]);
  const openPanelFor = useSuaraBumiStore((s) => s.openPanelFor);

  const activeScenario = useMemo(
    () => resolveActiveScenario(selectedLocationId, customGpsScenario),
    [selectedLocationId, customGpsScenario]
  );

  const showEvacuationRoute =
    (panelContext === "route" || panelContext === "location") &&
    !impactEvent &&
    layers.evacuationRoute &&
    isScenarioThreatened(activeScenario);

  const latestStateRef = useRef({
    layers,
    reducedMotion,
  });

  useEffect(() => {
    latestStateRef.current = {
      layers,
      reducedMotion,
    };
  }, [layers, reducedMotion]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [107.4, -6.5],
        zoom: 6.0,
        pitch: 32,
        bearing: -6,
        maxPitch: 70,
        maxTileCacheSize: 64,
        dragRotate: true,
        touchPitch: true,
        touchZoomRotate: true,
        pitchWithRotate: true,
        attributionControl: false,
        canvasContextAttributes: { antialias: false },
      });
    } catch {
      setWebglError(
        "WebGL tidak tersedia di perangkat ini. Aktifkan akselerasi grafis browser untuk membuka peta 3D."
      );
      return;
    }

    mapRef.current = map;
    let baseMode: "vector" | "raster" | "local" = "vector";
    const useLocalStyle = () => {
      if (baseMode === "local") return;
      baseMode = "local";
      setBasemapUnavailable(true);
      map.setStyle({ version: 8, sources: {}, layers: [
        { id: "local-background", type: "background", paint: { "background-color": "#e2e8f0" } },
      ] });
    };
    const restoreBasemap = () => {
      if (baseMode !== "local") return;
      baseMode = "vector";
      setBasemapUnavailable(false);
      map.setStyle("https://tiles.openfreemap.org/styles/liberty");
    };
    window.addEventListener("online", restoreBasemap);
    map.on("error", (event) => {
      const url = (event.error as Error & { url?: string })?.url ?? event.error?.message ?? "";
      if (!navigator.onLine || (baseMode === "raster" && url.includes("tile.openstreetmap.org"))) {
        useLocalStyle();
        return;
      }
      if (baseMode !== "vector" || !url.includes("tiles.openfreemap.org")) return;
      baseMode = "raster";
      map.setStyle({
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "© OpenStreetMap contributors",
          },
        },
        layers: [{ id: "osm", type: "raster", source: "osm" }],
      });
    });
    if (!navigator.onLine) useLocalStyle();
    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-right"
    );

    // Pause background animation repaints while user drags/zooms for silky 60fps response
    const onInteractStart = () => {
      isInteractingRef.current = true;
    };
    const onInteractEnd = () => {
      isInteractingRef.current = false;
    };
    map.on("dragstart", onInteractStart);
    map.on("rotatestart", onInteractStart);
    map.on("zoomstart", onInteractStart);
    map.on("dragend", onInteractEnd);
    map.on("rotateend", onInteractEnd);
    map.on("zoomend", onInteractEnd);

    map.on("style.load", () => {
      if (map.getSource("routes-source")) {
        setSourcesReadyTick((t) => t + 1);
        return;
      }
      map.addSource("routes-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("live-exit-route-source", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "live-exit-route-line", type: "line", source: "live-exit-route-source", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#2563eb", "line-width": 6, "line-opacity": 0.95 } });
      map.addSource("risk-route-source", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "risk-route-shortest-casing", type: "line", source: "risk-route-source", filter: ["==", ["get", "kind"], "shortest"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 7, "line-opacity": 0.85 } });
      map.addLayer({ id: "risk-route-shortest", type: "line", source: "risk-route-source", filter: ["==", ["get", "kind"], "shortest"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#dc2626", "line-width": 4.5, "line-dasharray": [2, 2], "line-opacity": 0.95 } });
      map.addLayer({ id: "risk-route-aware-casing", type: "line", source: "risk-route-source", filter: ["==", ["get", "kind"], "risk_aware"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#064e3b", "line-width": 9, "line-opacity": 0.9 } });
      map.addLayer({ id: "risk-route-aware", type: "line", source: "risk-route-source", filter: ["==", ["get", "kind"], "risk_aware"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#22c55e", "line-width": 5.5, "line-opacity": 1 } });
      if (map.getStyle().glyphs) map.addLayer({
        id: "risk-route-aware-arrows",
        type: "symbol",
        source: "risk-route-source",
        filter: ["==", ["get", "kind"], "risk_aware"],
        layout: {
          "symbol-placement": "line",
          "symbol-spacing": 45,
          "text-field": "▶",
          "text-font": ["Noto Sans Bold"],
          "text-size": 12,
          "text-keep-upright": false,
        },
        paint: {
          "text-color": "#ffffff",
          "text-halo-color": "#064e3b",
          "text-halo-width": 1,
        },
      });


      // Google Maps-style Evacuation Route Layers
      map.addLayer({
        id: "route-shortest-casing",
        type: "line",
        source: "routes-source",
        filter: ["==", ["get", "kind"], "shortest"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": 6,
          "line-opacity": 0.75,
        },
      });
      map.addLayer({
        id: "route-shortest-line",
        type: "line",
        source: "routes-source",
        filter: ["==", ["get", "kind"], "shortest"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#dc2626",
          "line-width": 3.5,
          "line-dasharray": [2, 2],
          "line-opacity": 0.9,
        },
      });
      map.addLayer({
        id: "route-dijkstra-casing",
        type: "line",
        source: "routes-source",
        filter: ["==", ["get", "kind"], "dijkstra"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#064e3b",
          "line-width": 9,
          "line-opacity": 0.9,
        },
      });
      map.addLayer({
        id: "route-dijkstra-line",
        type: "line",
        source: "routes-source",
        filter: ["==", ["get", "kind"], "dijkstra"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#22c55e",
          "line-width": 5.5,
          "line-opacity": 1,
        },
      });
      // Directional Chevrons along Dijkstra route (Google Maps style)
      if (map.getStyle().glyphs) map.addLayer({
        id: "route-dijkstra-arrows",
        type: "symbol",
        source: "routes-source",
        filter: ["==", ["get", "kind"], "dijkstra"],
        layout: {
          "symbol-placement": "line",
          "symbol-spacing": 45,
          "text-field": "▶",
          "text-font": ["Noto Sans Bold"],
          "text-size": 12,
          "text-keep-upright": false,
        },
        paint: {
          "text-color": "#ffffff",
          "text-halo-color": "#064e3b",
          "text-halo-width": 1.2,
        },
      });

      const syncZoomClass = () => {
        const el = containerRef.current;
        if (!el) return;
        el.classList.toggle("sb-map-zoomed", map.getZoom() >= 9.2);
      };
      syncZoomClass();
      map.on("zoomend", syncZoomClass);

      setMapReady(true);
      setSourcesReadyTick((t) => t + 1);
    });

    const readyTimer = setTimeout(() => setMapReady(true), 900);

    return () => {
      clearTimeout(readyTimer);
      window.removeEventListener("online", restoreBasemap);
      officialMarkersRef.current.forEach((m) => m.remove());
      officialMarkersRef.current = [];
      bmkgMarkerRef.current?.remove();
      bmkgMarkerRef.current = null;
      routeMarkersRef.current.forEach((m) => m.remove());
      routeMarkersRef.current = [];
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      impactDirectionMarkerRef.current?.remove();
      impactDirectionMarkerRef.current = null;
      impactColumnMarkerRef.current?.remove();
      impactColumnMarkerRef.current = null;
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [openPanelFor]);

  // Sync GeoJSON layers + Google Maps-style Route Pins & Floating ETA Badges
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const routesSource = map.getSource("routes-source") as
      | maplibregl.GeoJSONSource
      | undefined;
    const liveRouteSource = map.getSource("live-exit-route-source") as maplibregl.GeoJSONSource | undefined;
    if (liveRouteSource) {
      const geometry = liveExitRoute?.status === "route" ? liveExitRoute.geometry : null;
      liveRouteSource.setData(geometry ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry }] } : { type: "FeatureCollection", features: [] });
    }

    const riskSource = map.getSource("risk-route-source") as maplibregl.GeoJSONSource | undefined;
    if (riskSource) {
      const riskLines = !riskRoute
        ? []
        : "routes" in riskRoute
          ? [
              { kind: "shortest", geometry: riskRoute.routes.shortest.geometry },
              { kind: "risk_aware", geometry: riskRoute.routes.risk_aware.geometry },
            ]
          : [{ kind: "risk_aware", geometry: riskRoute.route.geometry }];
      riskSource.setData({
        type: "FeatureCollection",
        features: riskLines.map((line) => ({ type: "Feature", properties: { kind: line.kind }, geometry: line.geometry })),
      });
      if (riskLines.length) {
        const all = riskLines.flatMap((line) => line.geometry.coordinates);
        const bounds = all.reduce((b, c) => b.extend(c as [number, number]), new maplibregl.LngLatBounds(all[0] as [number, number], all[0] as [number, number]));
        map.fitBounds(bounds, {
          padding: isPanelOpen && window.innerWidth >= 1024 ? { left: 50, right: 460, top: 90, bottom: 80 } : 55,
          duration: reducedMotion ? 0 : 650,
          maxZoom: 13,
        });
      }
    }

    if (routesSource) {
      routesSource.setData(
        showEvacuationRoute && activeScenario
          ? {
              type: "FeatureCollection",
              features: [
                {
                  type: "Feature",
                  properties: { kind: "shortest" },
                  geometry: {
                    type: "LineString",
                    coordinates: activeScenario.route.shortestPath.coordinates,
                  },
                },
                {
                  type: "Feature",
                  properties: { kind: "dijkstra" },
                  geometry: {
                    type: "LineString",
                    coordinates: activeScenario.route.dijkstra.coordinates,
                  },
                },
              ],
            }
          : { type: "FeatureCollection", features: [] }
      );
    }

    // Only render animated user person marker when GPS / searched / simulated location is active
    userMarkerRef.current?.remove();
    userMarkerRef.current = null;
    if (activeScenario) {
      const userEl = createUserLocationMarkerNode(activeScenario.name);
      userEl.addEventListener("click", (e) => {
        e.stopPropagation();
        openPanelFor("location");
      });
      userMarkerRef.current = new maplibregl.Marker({
        element: userEl,
        anchor: "center",
      })
        .setLngLat(activeScenario.coordinates)
        .addTo(map);
    }

    // Rebuild Google Maps-style Shelter & Floating ETA Badges ONLY when active location is threatened
    routeMarkersRef.current.forEach((m) => m.remove());
    routeMarkersRef.current = [];
    if (riskRoute && !("kind" in riskRoute)) {
      const safeCoords = "routes" in riskRoute
        ? riskRoute.routes.risk_aware.geometry.coordinates
        : riskRoute.route.geometry.coordinates;
      const safeLengthKm = "routes" in riskRoute
        ? ("length_m" in riskRoute.routes.risk_aware ? riskRoute.routes.risk_aware.length_m / 1000 : null)
        : riskRoute.route.length_m / 1000;
      const startCoord = safeCoords[0] as [number, number] | undefined;
      const endCoord = safeCoords[safeCoords.length - 1] as [number, number] | undefined;
      const safeMid = safeCoords[Math.floor(safeCoords.length / 2)] as [number, number] | undefined;

      if (startCoord) {
        const startEl = document.createElement("div");
        startEl.style.cssText =
          "padding:3px 8px;border-radius:9999px;background:#1e293b;color:#ffffff;font-size:11px;font-weight:800;border:2px solid #ffffff;box-shadow:0 4px 10px rgba(0,0,0,0.35);white-space:nowrap;";
        startEl.textContent = "TITIK AWAL";
        routeMarkersRef.current.push(
          new maplibregl.Marker({ element: startEl, anchor: "bottom", offset: [0, -10] })
            .setLngLat(startCoord)
            .addTo(map)
        );
      }

      if (endCoord) {
        const endEl = document.createElement("div");
        endEl.style.cssText =
          "padding:3px 8px;border-radius:9999px;background:#15803d;color:#ffffff;font-size:11px;font-weight:800;border:2px solid #ffffff;box-shadow:0 4px 10px rgba(0,0,0,0.35);white-space:nowrap;";
        endEl.textContent = "routes" in riskRoute ? "TUJUAN (SIMULASI)" : "BATAS AMAN (SIMULASI)";
        routeMarkersRef.current.push(
          new maplibregl.Marker({ element: endEl, anchor: "bottom", offset: [0, -10] })
            .setLngLat(endCoord)
            .addTo(map)
        );
      }

      if (safeMid) {
        const safeBadge = document.createElement("div");
        safeBadge.style.cssText =
          "padding:4px 9px;border-radius:8px;background:#ffffff;color:#14532d;border:2px solid #16a34a;font-size:11px;font-weight:800;box-shadow:0 4px 12px rgba(0,0,0,0.25);white-space:nowrap;";
        safeBadge.textContent = safeLengthKm !== null ? `Alternatif simulasi • ${safeLengthKm.toFixed(1)} km` : "Contoh memutar (bukan jalur jalan)";
        routeMarkersRef.current.push(
          new maplibregl.Marker({ element: safeBadge, anchor: "left", offset: [12, 0] })
            .setLngLat(safeMid)
            .addTo(map)
        );
      }

      if ("routes" in riskRoute) {
        const blockedCoords = riskRoute.routes.shortest.geometry.coordinates;
        const blockedLengthKm = "length_m" in riskRoute.routes.shortest ? riskRoute.routes.shortest.length_m / 1000 : null;
        const blockedMid = blockedCoords[Math.floor(blockedCoords.length / 2)] as [number, number] | undefined;
        const routesDiffer =
          blockedCoords.length !== safeCoords.length ||
          blockedCoords.some((c, idx) => c[0] !== safeCoords[idx]?.[0] || c[1] !== safeCoords[idx]?.[1]);
        if (blockedMid && routesDiffer) {
          const blockedBadge = document.createElement("div");
          blockedBadge.style.cssText =
            "padding:4px 9px;border-radius:8px;background:#fef2f2;color:#991b1b;border:2px solid #dc2626;font-size:11px;font-weight:800;box-shadow:0 4px 12px rgba(0,0,0,0.25);white-space:nowrap;";
          blockedBadge.textContent = blockedLengthKm !== null ? `Paparan simulasi • ${blockedLengthKm.toFixed(1)} km` : "Contoh melintas (bukan jalur jalan)";
          routeMarkersRef.current.push(
            new maplibregl.Marker({ element: blockedBadge, anchor: "right", offset: [-12, 0] })
              .setLngLat(blockedMid)
              .addTo(map)
          );
        }
      }
    }
    if (showEvacuationRoute && activeScenario) {
      const shelterEl = document.createElement("div");
      shelterEl.style.cssText =
        "padding:3px 8px;border-radius:9999px;background:#15803d;color:#ffffff;font-size:11px;font-weight:800;border:2px solid #ffffff;box-shadow:0 4px 10px rgba(0,0,0,0.35);white-space:nowrap;";
      shelterEl.textContent = "POSKO AMAN";
      routeMarkersRef.current.push(
        new maplibregl.Marker({
          element: shelterEl,
          anchor: "bottom",
          offset: [0, -14],
        })
          .setLngLat(activeScenario.route.shelterCoords)
          .addTo(map)
      );

      const etaCoord =
        activeScenario.route.dijkstra.coordinates[
          Math.floor(activeScenario.route.dijkstra.coordinates.length / 2)
        ] ?? activeScenario.route.dijkstra.coordinates[0];
      if (etaCoord) {
        const etaEl = document.createElement("button");
        etaEl.type = "button";
        etaEl.style.cssText =
          "padding:4px 9px;border-radius:8px;background:#ffffff;color:#14532d;border:2px solid #15803d;font-size:11px;font-weight:800;box-shadow:0 4px 12px rgba(0,0,0,0.25);cursor:pointer;white-space:nowrap;";
        etaEl.textContent = `${activeScenario.route.dijkstra.durationMin} mnt • ${activeScenario.route.dijkstra.distanceKm} km (Aman)`;
        etaEl.addEventListener("click", (e) => {
          e.stopPropagation();
          openPanelFor("route");
        });
        routeMarkersRef.current.push(
          new maplibregl.Marker({
            element: etaEl,
            anchor: "left",
            offset: [16, 4],
          })
            .setLngLat(etaCoord)
            .addTo(map)
        );
      }
    }

    if (riskRoute) {
      const isExit = !("routes" in riskRoute);
      const coords = isExit ? riskRoute.route.geometry.coordinates : riskRoute.routes.risk_aware.geometry.coordinates;
      const tag = (text: string, color: string) => {
        const el = document.createElement("div");
        el.style.cssText = `padding:3px 8px;border-radius:9999px;background:${color};color:#fff;font-size:10px;font-weight:800;border:2px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.3);white-space:nowrap;`;
        el.textContent = text;
        return el;
      };
      routeMarkersRef.current.push(new maplibregl.Marker({ element: tag("ASAL (SIMULASI)", "#0f172a"), anchor: "bottom" }).setLngLat(coords[0] as [number, number]).addTo(map));
      routeMarkersRef.current.push(new maplibregl.Marker({ element: tag(isExit ? "BATAS ZONA (SIMULASI)" : "TUJUAN (SIMULASI)", "#0d9488"), anchor: "bottom" }).setLngLat(coords[coords.length - 1] as [number, number]).addTo(map));
    }

    if (liveExitRoute?.status === "route" && liveExitRoute.exit_point) {
      const exitEl = document.createElement("div");
      exitEl.style.cssText = "padding:4px 8px;border-radius:9999px;background:#1d4ed8;color:#fff;font-size:10px;font-weight:800;border:2px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.3);white-space:nowrap;";
      exitEl.textContent = "TITIK KELUAR ZONA TERPETAKAN";
      routeMarkersRef.current.push(new maplibregl.Marker({ element: exitEl, anchor: "bottom" }).setLngLat(liveExitRoute.exit_point).addTo(map));
    }

    map.triggerRepaint();
  }, [
    mapReady,
    sourcesReadyTick,
    layers,
    showEvacuationRoute,
    activeScenario,
    liveExitRoute,
    riskRoute,
    selectedQuakeId,
    openPanelFor,
    hasOfficialVolcanoes,
    hasOfficialEarthquakes,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    officialMarkersRef.current.forEach((marker) => marker.remove());
    officialMarkersRef.current = [];
    bmkgMarkerRef.current?.remove();
    bmkgMarkerRef.current = null;

    if (hasOfficialVolcanoes && layers.volcanoes) {
      for (const volcano of officialVolcanoes.data) {
        if (![1, 2, 3, 4].includes(volcano.ga_status) || !Number.isFinite(volcano.ga_lon_gapi) || !Number.isFinite(volcano.ga_lat_gapi)) continue;
        const level = volcano.ga_status as 1 | 2 | 3 | 4;
        const element = createVolcanoMarkerNode(level, volcano.ga_nama_gapi, VOLCANO_LEVEL_META[level].label);
        element.dataset.markerKind = "official-volcano";
        if (officialVolcanoes.stale) {
          const label = `${volcano.ga_nama_gapi} · Arsip MAGMA Indonesia, PVMBG · ${formatWibDateTime(officialVolcanoes.fetched_at)} · bukan peringatan resmi`;
          element.title = label;
          element.setAttribute("aria-label", label);
          element.dataset.stale = "true";
        }
        element.addEventListener("click", (event) => {
          event.stopPropagation();
          popupRef.current?.remove();
          const coords: [number, number] = [volcano.ga_lon_gapi, volcano.ga_lat_gapi];
          const state = useSuaraBumiStore.getState();
          if (state.isPanelOpen && state.panelContext === "route") {
            useSuaraBumiStore.setState({ selectedOfficialVolcanoCode: volcano.ga_code, impactEvent: null, riskRoute: buildVolcanoSimulationRoute(volcano) });
          } else {
            selectOfficialVolcano(volcano.ga_code, coords, true);
          }
        });
        officialMarkersRef.current.push(new maplibregl.Marker({ element, anchor: "center" }).setLngLat([volcano.ga_lon_gapi, volcano.ga_lat_gapi]).addTo(map));
      }
    }

    if (hasOfficialEarthquakes && layers.shakeMap) {
      for (const quake of officialEarthquakes.data.data) {
        if (!Number.isFinite(quake.longitude) || !Number.isFinite(quake.latitude) || !Number.isFinite(quake.magnitude)) continue;
        const element = createTectonicQuakeMarkerNode({
          title: quake.judul,
          magnitude: quake.magnitude!,
          source: "magma",
          reducedMotion: latestStateRef.current.reducedMotion,
        });
        if (officialEarthquakes.stale) {
          const label = `${quake.judul} · Arsip MAGMA Indonesia, PVMBG · ${formatWibDateTime(officialEarthquakes.fetched_at)} · bukan peringatan resmi`;
          element.title = label;
          element.setAttribute("aria-label", label);
          element.dataset.stale = "true";
        }
        element.addEventListener("click", (event) => {
          event.stopPropagation();
          popupRef.current?.remove();
          const coords: [number, number] = [quake.longitude!, quake.latitude!];
          selectOfficialQuake(quake.id, coords, true);
          map.flyTo({
            center: coords,
            zoom: 8.8,
            pitch: latestStateRef.current.reducedMotion ? 0 : 46,
            duration: latestStateRef.current.reducedMotion ? 0 : 750,
          });
        });
        officialMarkersRef.current.push(new maplibregl.Marker({ element, anchor: "center" }).setLngLat([quake.longitude!, quake.latitude!]).addTo(map));
      }
    }

    const bmkgQuake = !bmkgLatest?.stale ? bmkgLatest?.data[0] : undefined;
    if (layers.shakeMap && bmkgQuake && Number.isFinite(bmkgQuake.longitude) && Number.isFinite(bmkgQuake.latitude)) {
      const element = createTectonicQuakeMarkerNode({
        title: bmkgQuake.region ?? "Gempa Tektonik BMKG",
        magnitude: bmkgQuake.magnitude,
        source: "bmkg",
        reducedMotion: latestStateRef.current.reducedMotion,
      });
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        popupRef.current?.remove();
        selectBmkgQuake(bmkgQuake);
        map.flyTo({
          center: [bmkgQuake.longitude, bmkgQuake.latitude],
          zoom: 8.8,
          pitch: latestStateRef.current.reducedMotion ? 0 : 46,
          duration: latestStateRef.current.reducedMotion ? 0 : 750,
        });
      });
      bmkgMarkerRef.current = new maplibregl.Marker({ element, anchor: "center" })
        .setLngLat([bmkgQuake.longitude, bmkgQuake.latitude])
        .addTo(map);
    }
    return () => {
      officialMarkersRef.current.forEach((marker) => marker.remove());
      officialMarkersRef.current = [];
      bmkgMarkerRef.current?.remove();
      bmkgMarkerRef.current = null;
    };
  }, [mapReady, layers.volcanoes, layers.shakeMap, hasOfficialVolcanoes, hasOfficialEarthquakes, officialVolcanoes, officialEarthquakes, bmkgLatest, selectOfficialVolcano, selectOfficialQuake, selectBmkgQuake]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const layerId = "selected-impact-point";
    const sourceId = "selected-impact-source";
    const impactKey = impactEvent ? `${impactEvent.kind}:${impactEvent.id}` : null;
    if (impactKey && impactKey === impactRenderedKeyRef.current && map.getLayer(layerId)) return;
    if (!map.isStyleLoaded()) {
      const retry = window.setTimeout(() => setSourcesReadyTick((t) => t + 1), 750);
      return () => window.clearTimeout(retry);
    }
    if (map.getLayer(layerId)) map.removeLayer(layerId);
    if (map.getSource(sourceId)) map.removeSource(sourceId);
    impactDirectionMarkerRef.current?.remove();
    impactDirectionMarkerRef.current = null;
    impactColumnMarkerRef.current?.remove();
    impactColumnMarkerRef.current = null;
    impactRenderedKeyRef.current = null;
    if (!impactEvent) return;
    map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [impactEvent.longitude, impactEvent.latitude] } }] } });
    map.addLayer({ id: layerId, type: "circle", source: sourceId, paint: { "circle-radius": 18, "circle-color": impactEvent.kind === "eruption" ? "#c2410c" : "#1d4ed8", "circle-opacity": 0.25, "circle-stroke-color": "#ffffff", "circle-stroke-width": 3 } });
    impactRenderedKeyRef.current = impactKey;
    if (impactEvent.kind === "eruption" && impactEvent.observedBearing !== null) {
      const arrow = document.createElement("div");
      arrow.className = "rounded-full bg-orange-700/90 px-2 py-1 text-2xl font-bold text-white shadow-lg";
      const glyph = document.createElement("span");
      glyph.textContent = "➤";
      glyph.style.display = "block";
      glyph.style.transform = `rotate(${impactEvent.observedBearing - 90}deg)`;
      arrow.appendChild(glyph);
      arrow.title = "Arah abu teramati MAGMA; panjang panah bukan jarak tempuh";
      impactDirectionMarkerRef.current = new maplibregl.Marker({ element: arrow, offset: [0, -44] }).setLngLat([impactEvent.longitude, impactEvent.latitude]).addTo(map);
    }
    if (impactEvent.kind === "eruption" && impactEvent.plumeHeightM !== null) {
      const column = document.createElement("div");
      column.className = "pointer-events-none rounded-lg border border-orange-300 bg-slate-900/90 px-2 py-1 text-center text-xs font-bold text-white shadow-lg";
      column.innerHTML = `<span aria-hidden="true">☁</span><br>Kolom abu ${Math.round(impactEvent.plumeHeightM).toLocaleString("id-ID")} m`;
      column.title = "Simbol kolom abu teramati; ukuran simbol tidak menunjukkan skala fisik";
      impactColumnMarkerRef.current = new maplibregl.Marker({ element: column, offset: [0, -100] }).setLngLat([impactEvent.longitude, impactEvent.latitude]).addTo(map);
    }
    map.flyTo({ center: [impactEvent.longitude, impactEvent.latitude], zoom: impactEvent.kind === "eruption" ? 10 : 8, pitch: impactEvent.kind === "eruption" ? 52 : 0, duration: reducedMotion ? 0 : 700 });
  }, [impactEvent, mapReady, sourcesReadyTick, reducedMotion]);

  useEffect(() => {
    setImpactStep(0);
  }, [impactEvent?.id]);

  useEffect(() => {
    if (!trajectory.data || reducedMotion || impactEvent?.kind !== "eruption") return;
    const timer = window.setInterval(() => setImpactStep((step) => step >= trajectory.data!.samples.length - 1 ? 0 : step + 1), 1500);
    return () => window.clearInterval(timer);
  }, [trajectory.data, reducedMotion, impactEvent?.id, impactEvent?.kind]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const escapeHtml = (value: string) =>
      value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch);
    const haversineKm = (aLat: number, aLon: number, bLat: number, bLon: number) => {
      const rad = Math.PI / 180;
      const dLat = (bLat - aLat) * rad;
      const dLon = (bLon - aLon) * rad;
      const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
      return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
    };
    const remove = (id: string) => {
      if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource(id)) map.removeSource(id);
    };

    let cleanupHandlers: (() => void)[] = [];

    try {
      remove("impact-trajectory-samples");
      remove("impact-trajectory-head");
      remove("impact-trajectory-line");
      remove("impact-wind-particles");
      remove("impact-ash-plume-puffs");
      remove("impact-ash-plume-outer");
      remove("impact-ash-plume");
      remove("impact-ash-column");
      remove("impact-mmi-label");
      remove("impact-mmi-point");
      remove("impact-mmi-heatmap");
      remove("impact-usgs-contours");

      if (impactEvent?.kind === "eruption" && impactEvent.plumeHeightM !== null && impactEvent.plumeHeightM > 0) {
        const radiusM = 75;
        const latitudeScale = radiusM / 111_320;
        const longitudeScale = radiusM / (111_320 * Math.cos(impactEvent.latitude * Math.PI / 180));
        const ring = Array.from({ length: 17 }, (_, index) => {
          const angle = 2 * Math.PI * index / 16;
          return [impactEvent.longitude + Math.cos(angle) * longitudeScale, impactEvent.latitude + Math.sin(angle) * latitudeScale];
        });
        map.addSource("impact-ash-column", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } } });
        map.addLayer({ id: "impact-ash-column", source: "impact-ash-column", type: "fill-extrusion", paint: { "fill-extrusion-color": "#475569", "fill-extrusion-height": impactEvent.plumeHeightM, "fill-extrusion-base": 0, "fill-extrusion-opacity": 0.58 } });
      }

      const hasTrajectoryCoords =
        impactEvent?.kind === "eruption" &&
        Boolean(trajectory.data?.trajectory?.geometry?.coordinates?.length);
      const hasObservedBearing =
        impactEvent?.kind === "eruption" &&
        impactEvent.observedBearing !== null &&
        Number.isFinite(impactEvent.observedBearing);

      if (impactEvent?.kind === "eruption" && (hasTrajectoryCoords || hasObservedBearing)) {
        const poly: number[][] = hasTrajectoryCoords
          ? (() => {
              const all = trajectory.data!.trajectory.geometry.coordinates;
              const visible = all.slice(0, Math.max(1, Math.min(all.length, impactStep + 1)));
              return visible.length >= 2
                ? visible
                : [all[0], [all[0][0] + (all[1]?.[0] ?? all[0][0] + 0.08) - all[0][0], all[0][1] + (all[1]?.[1] ?? all[0][1] + 0.04) - all[0][1]]];
            })()
          : (() => {
              // Fallback plume along official MAGMA observed bearing when Open-Meteo wind is unavailable
              const rad = (impactEvent.observedBearing! * Math.PI) / 180;
              const lengthDeg = 0.14;
              const dLon = Math.sin(rad) * lengthDeg;
              const dLat = Math.cos(rad) * lengthDeg;
              return [
                [impactEvent.longitude, impactEvent.latitude],
                [impactEvent.longitude + dLon * 0.5, impactEvent.latitude + dLat * 0.5],
                [impactEvent.longitude + dLon, impactEvent.latitude + dLat],
              ];
            })();

        // Interpolate [lon, lat] and perpendicular normal along the trajectory (t in 0..1)
        const sampleAlong = (tRaw: number) => {
          const t = Math.max(0, Math.min(1, tRaw));
          const maxSeg = poly.length - 1;
          const scaled = t * maxSeg;
          const idx = Math.min(maxSeg - 1, Math.floor(scaled));
          const localT = scaled - idx;
          const a = poly[idx];
          const b = poly[idx + 1];
          const lon = a[0] + (b[0] - a[0]) * localT;
          const lat = a[1] + (b[1] - a[1]) * localT;
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const len = Math.hypot(dx, dy) || 1;
          return { lon, lat, nx: -dy / len, ny: dx / len, spread: len * maxSeg };
        };

        // 1. Layered Gaussian Ash Plume (dense near crater -> wide & fading downwind)
        const puffFeatures: GeoJSON.Feature<GeoJSON.Point>[] = [];
        const puffCount = 34;
        for (let i = 0; i < puffCount; i++) {
          const t = i / (puffCount - 1);
          const { lon, lat, nx, ny } = sampleAlong(t);
          // Central spine puff
          puffFeatures.push({
            type: "Feature",
            properties: {
              t,
              opacity: Number((0.56 * (1 - t * 0.78) + 0.08).toFixed(3)),
              radiusBase: Number((14 + t * 44).toFixed(1)),
              tier: t < 0.22 ? 0 : t < 0.55 ? 1 : 2,
            },
            geometry: { type: "Point", coordinates: [lon, lat] },
          });
          // Soft lateral widening puffs forming a realistic smoke cone
          if (i % 2 === 0) {
            const latOffsetDeg = (0.008 + t * 0.055) * (i % 4 === 0 ? 1 : -1);
            puffFeatures.push({
              type: "Feature",
              properties: {
                t,
                opacity: Number((0.28 * (1 - t * 0.72) + 0.04).toFixed(3)),
                radiusBase: Number((16 + t * 50).toFixed(1)),
                tier: t < 0.18 ? 1 : 2,
              },
              geometry: {
                type: "Point",
                coordinates: [lon + nx * latOffsetDeg, lat + ny * latOffsetDeg],
              },
            });
          }
        }

        map.addSource("impact-ash-plume-puffs", {
          type: "geojson",
          data: { type: "FeatureCollection", features: puffFeatures },
        });
        map.addLayer({
          id: "impact-ash-plume-puffs",
          source: "impact-ash-plume-puffs",
          type: "circle",
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              5, ["*", ["get", "radiusBase"], 0.45],
              8, ["*", ["get", "radiusBase"], 0.95],
              11, ["*", ["get", "radiusBase"], 1.8],
            ],
            "circle-color": [
              "match",
              ["get", "tier"],
              0, "#334155",
              1, "#64748b",
              "#94a3b8",
            ],
            "circle-opacity": ["get", "opacity"],
            "circle-blur": 1,
          },
        });

        // Subtle warm volcanic core right above the crater
        map.addSource("impact-ash-plume", {
          type: "geojson",
          data: {
            type: "Feature",
            properties: {},
            geometry: { type: "Point", coordinates: poly[0] },
          },
        });
        map.addLayer({
          id: "impact-ash-plume",
          source: "impact-ash-plume",
          type: "circle",
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 10, 9, 26, 12, 46],
            "circle-color": "#c2410c",
            "circle-opacity": 0.42,
            "circle-blur": 0.9,
          },
        });

        // 2. Drifting Wind Streamline Particles (Windy-style advection)
        const particleCount = 26;
        const seeds = Array.from({ length: particleCount }, (_, i) => ({
          phase: i / particleCount,
          lane: ((i % 5) - 2) * 0.42,
          speed: 0.09 + (i % 3) * 0.025,
          size: 2.6 + (i % 4) * 0.7,
        }));

        const buildParticles = (elapsedSec: number): GeoJSON.FeatureCollection<GeoJSON.Point> => ({
          type: "FeatureCollection",
          features: seeds.map((s) => {
            const t = (s.phase + elapsedSec * s.speed) % 1;
            const { lon, lat, nx, ny } = sampleAlong(t);
            const wobble = Math.sin(elapsedSec * 1.4 + s.phase * Math.PI * 6) * (0.004 + t * 0.012);
            const lateral = s.lane * (0.008 + t * 0.085) + wobble;
            const alpha = Math.sin(t * Math.PI) * 0.78;
            return {
              type: "Feature",
              properties: {
                alpha: Number(Math.max(0.05, alpha).toFixed(3)),
                size: s.size,
              },
              geometry: {
                type: "Point",
                coordinates: [lon + nx * lateral, lat + ny * lateral],
              },
            };
          }),
        });

        map.addSource("impact-wind-particles", {
          type: "geojson",
          data: buildParticles(0),
        });
        map.addLayer({
          id: "impact-wind-particles",
          source: "impact-wind-particles",
          type: "circle",
          paint: {
            "circle-radius": ["get", "size"],
            "circle-color": "#f8fafc",
            "circle-opacity": ["get", "alpha"],
            "circle-blur": 0.45,
          },
        });

        if (!reducedMotion) {
          let rafId = 0;
          const startMs = performance.now();
          let lastUpdate = 0;
          const tick = (now: number) => {
            if (now - lastUpdate > 50) {
              lastUpdate = now;
              const src = map.getSource("impact-wind-particles") as maplibregl.GeoJSONSource | undefined;
              if (src) src.setData(buildParticles((now - startMs) / 1000));
            }
            rafId = window.requestAnimationFrame(tick);
          };
          rafId = window.requestAnimationFrame(tick);
          cleanupHandlers.push(() => window.cancelAnimationFrame(rafId));
        }

        // 3. Subtle clickable sample nodes along the trajectory (when Open-Meteo samples exist)
        const sampleFeatures = (trajectory.data?.samples ?? [])
          .slice(0, Math.max(1, Math.min((trajectory.data?.samples ?? []).length, impactStep + 1)))
          .map((s, idx) => ({
            type: "Feature" as const,
            properties: {
              step: idx,
              timeUtc: s.time_utc,
              speedKmh: s.wind?.wind_speed_kmh ?? null,
              dirDeg: s.wind?.wind_direction_toward_deg ?? null,
              distKm: haversineKm(impactEvent.latitude, impactEvent.longitude, s.latitude, s.longitude),
            },
            geometry: { type: "Point" as const, coordinates: [s.longitude, s.latitude] },
          }));

        map.addSource("impact-trajectory-samples", {
          type: "geojson",
          data: { type: "FeatureCollection", features: sampleFeatures },
        });
        map.addLayer({
          id: "impact-trajectory-samples",
          source: "impact-trajectory-samples",
          type: "circle",
          paint: {
            "circle-radius": 5,
            "circle-color": "rgba(255,255,255,0.65)",
            "circle-stroke-color": "#c2410c",
            "circle-stroke-width": 1.6,
          },
        });

        const onSampleClick = (ev: maplibregl.MapLayerMouseEvent) => {
          const f = ev.features?.[0];
          if (!f || !f.properties) return;
          const timeUtc = String(f.properties.timeUtc ?? "");
          const timeLabel = timeUtc && !Number.isNaN(Date.parse(timeUtc))
            ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(timeUtc))
            : timeUtc;
          const speed = Number.isFinite(Number(f.properties.speedKmh)) ? `${Number(f.properties.speedKmh).toFixed(1)} km/j` : "—";
          const dir = Number.isFinite(Number(f.properties.dirDeg)) ? `${Math.round(Number(f.properties.dirDeg))}°` : "—";
          const dist = Number.isFinite(Number(f.properties.distKm)) ? `${Number(f.properties.distKm).toFixed(1)} km` : "—";
          popupRef.current?.remove();
          popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: "280px" })
            .setLngLat(ev.lngLat)
            .setHTML(`
              <div style="font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;color:#141920;line-height:1.4;">
                <div style="font-weight:800;margin-bottom:4px;color:#c2410c;">Titik Lintasan Abu (Open-Meteo)</div>
                <div><strong>Waktu:</strong> ${escapeHtml(timeLabel)} WIB</div>
                <div><strong>Jarak dari Kawah:</strong> ~${escapeHtml(dist)}</div>
                <div><strong>Angin:</strong> ${escapeHtml(speed)} menuju ${escapeHtml(dir)}</div>
                <div style="margin-top:4px;font-size:11px;color:#64748b;">Estimasi lintasan atmosfer — bukan persentase ketebalan abu di permukaan.</div>
              </div>
            `)
            .addTo(map);
        };
        const onSampleEnter = () => { map.getCanvas().style.cursor = "pointer"; };
        const onSampleLeave = () => { map.getCanvas().style.cursor = ""; };
        map.on("click", "impact-trajectory-samples", onSampleClick);
        map.on("mouseenter", "impact-trajectory-samples", onSampleEnter);
        map.on("mouseleave", "impact-trajectory-samples", onSampleLeave);
        cleanupHandlers.push(() => {
          map.off("click", "impact-trajectory-samples", onSampleClick);
          map.off("mouseenter", "impact-trajectory-samples", onSampleEnter);
          map.off("mouseleave", "impact-trajectory-samples", onSampleLeave);
        });
      }

      if (impactEvent?.kind === "earthquake" && feltRegions.data?.regions.length) {
        const features = feltRegions.data.regions.map((region) => ({
          type: "Feature" as const,
          properties: {
            name: region.name,
            adminName: region.admin_name,
            mmi: region.mmi,
            value: region.mmi_max,
          },
          geometry: { type: "Point" as const, coordinates: [region.longitude, region.latitude] },
        }));

        map.addSource("impact-mmi-point", { type: "geojson", data: { type: "FeatureCollection", features } });

        // Smooth green -> yellow -> orange -> red heatmap matching reference visual
        map.addSource("impact-mmi-heatmap", { type: "geojson", data: { type: "FeatureCollection", features } });
        map.addLayer({
          id: "impact-mmi-heatmap",
          source: "impact-mmi-heatmap",
          type: "heatmap",
          paint: {
            "heatmap-weight": ["interpolate", ["linear"], ["get", "value"], 1, 0.2, 3, 0.4, 5, 0.7, 8, 1.0],
            "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 4, 0.85, 9, 1.35],
            "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 4, 28, 7, 46, 10, 68],
            "heatmap-opacity": 0.78,
            "heatmap-color": [
              "interpolate",
              ["linear"],
              ["heatmap-density"],
              0, "rgba(34,197,94,0)",
              0.2, "rgba(74,222,128,0.65)",
              0.45, "rgba(250,204,21,0.8)",
              0.7, "rgba(249,115,22,0.88)",
              1, "rgba(220,38,38,0.95)",
            ],
          },
        });

        map.addLayer({
          id: "impact-mmi-point",
          source: "impact-mmi-point",
          type: "circle",
          paint: {
            "circle-radius": 9,
            "circle-color": ["step", ["get", "value"], "#22c55e", 3, "#eab308", 5, "#f97316", 7, "#dc2626", 9, "#7f1d1d"],
            "circle-stroke-color": "#ffffff",
            "circle-stroke-width": 2,
            "circle-opacity": 0.95,
          },
        });

        map.addSource("impact-mmi-label", { type: "geojson", data: { type: "FeatureCollection", features } });
        map.addLayer({
          id: "impact-mmi-label",
          source: "impact-mmi-label",
          type: "symbol",
          layout: { "text-field": ["concat", ["get", "mmi"], " ", ["get", "name"]], "text-size": 11, "text-offset": [0, 1.6], "text-allow-overlap": false },
          paint: { "text-color": "#111827", "text-halo-color": "#ffffff", "text-halo-width": 2 },
        });

        const onMmiClick = (ev: maplibregl.MapLayerMouseEvent) => {
          const f = ev.features?.[0];
          if (!f || !f.properties) return;
          const place = String(f.properties.adminName ?? f.properties.name ?? "Wilayah");
          const mmi = String(f.properties.mmi ?? "—");
          const mag = impactEvent.magnitude !== null ? `M${impactEvent.magnitude.toFixed(1)}` : "—";
          popupRef.current?.remove();
          popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: "280px" })
            .setLngLat(ev.lngLat)
            .setHTML(`
              <div style="font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;color:#141920;line-height:1.4;">
                <div style="font-weight:800;margin-bottom:4px;color:#1d4ed8;">Intensitas Guncangan BMKG</div>
                <div><strong>Wilayah:</strong> ${escapeHtml(place)}</div>
                <div><strong>Skala MMI:</strong> ${escapeHtml(mmi)}</div>
                <div><strong>Magnitudo Sumber:</strong> ${escapeHtml(mag)}</div>
                <div style="margin-top:4px;font-size:11px;color:#64748b;">Titik acuan kabupaten/kota berdasarkan laporan BMKG, bukan batas wilayah guncangan pasti.</div>
              </div>
            `)
            .addTo(map);
        };
        const onMmiEnter = () => { map.getCanvas().style.cursor = "pointer"; };
        const onMmiLeave = () => { map.getCanvas().style.cursor = ""; };
        map.on("click", "impact-mmi-point", onMmiClick);
        map.on("mouseenter", "impact-mmi-point", onMmiEnter);
        map.on("mouseleave", "impact-mmi-point", onMmiLeave);
        cleanupHandlers.push(() => {
          map.off("click", "impact-mmi-point", onMmiClick);
          map.off("mouseenter", "impact-mmi-point", onMmiEnter);
          map.off("mouseleave", "impact-mmi-point", onMmiLeave);
        });

        if (!usgsContours.data?.data.geojson.features.length) {
          const bounds = new maplibregl.LngLatBounds([impactEvent.longitude, impactEvent.latitude], [impactEvent.longitude, impactEvent.latitude]);
          feltRegions.data.regions.forEach((region) => bounds.extend([region.longitude, region.latitude]));
          map.fitBounds(bounds, { padding: window.innerWidth >= 768 ? { left: 50, right: 580, top: 50, bottom: 100 } : 55, maxZoom: 9, duration: reducedMotion ? 0 : 600 });
        }
      }

      if (impactEvent?.kind === "earthquake" && usgsContours.data?.data.geojson.features.length) {
        map.addSource("impact-usgs-contours", { type: "geojson", data: usgsContours.data.data.geojson as maplibregl.GeoJSONSourceSpecification["data"] });
        map.addLayer({ id: "impact-usgs-contours", source: "impact-usgs-contours", type: "line", paint: { "line-color": ["step", ["get", "value"], "#22c55e", 3, "#eab308", 5, "#f97316", 7, "#dc2626", 9, "#7f1d1d"], "line-width": 3, "line-opacity": 0.85 } });
        const bounds = new maplibregl.LngLatBounds([impactEvent.longitude, impactEvent.latitude], [impactEvent.longitude, impactEvent.latitude]);
        for (const feature of usgsContours.data.data.geojson.features) {
          const lines = feature.geometry.type === "LineString" ? [feature.geometry.coordinates as number[][]] : feature.geometry.coordinates as number[][][];
          for (const line of lines) for (const point of line) if (Number.isFinite(point[0]) && Number.isFinite(point[1])) bounds.extend([point[0], point[1]]);
        }
        map.fitBounds(bounds, { padding: window.innerWidth >= 768 ? { left: 50, right: 580, top: 50, bottom: 100 } : 55, maxZoom: 9, duration: reducedMotion ? 0 : 600 });
      }
    } catch {
      const retry = window.setTimeout(() => setSourcesReadyTick((t) => t + 1), 750);
      return () => {
        window.clearTimeout(retry);
        cleanupHandlers.forEach((fn) => fn());
      };
    }

    return () => {
      cleanupHandlers.forEach((fn) => fn());
    };
  }, [impactEvent, trajectory.data, feltRegions.data, usgsContours.data, impactStep, mapReady, sourcesReadyTick, reducedMotion]);

  const allVolcanoZones = useMemo<ZoneCollection | null>(() => {
    if (!hasOfficialVolcanoes || !layers.volcanoes || !officialVolcanoes?.data) return null;
    const zones = allVolcanoHazardZones(officialVolcanoes.data);
    return zones.features.length ? zones : null;
  }, [hasOfficialVolcanoes, officialVolcanoes, layers.volcanoes]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const remove = () => {
      for (const id of ["hazard-zone-outline", "hazard-zone-fill"]) if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource("hazard-zone")) map.removeSource("hazard-zone");
    };
    try {
      remove();
      const zones: ZoneCollection | null = quakeZones ?? (volcanoZones ? volcanoZones.collection : allVolcanoZones);
      if (!zones) return;
      const colorMatch = ["match", ["get", "zone"], "red", "#dc2626", "#facc15"] as unknown as maplibregl.ExpressionSpecification;
      map.addSource("hazard-zone", { type: "geojson", data: zones as unknown as GeoJSON.FeatureCollection });
      map.addLayer({ id: "hazard-zone-fill", source: "hazard-zone", type: "fill", paint: { "fill-color": colorMatch, "fill-opacity": 0.42 } });
      map.addLayer({ id: "hazard-zone-outline", source: "hazard-zone", type: "line", paint: { "line-color": colorMatch, "line-width": 2, "line-opacity": 0.9 } });
      if (quakeZones || volcanoZones) {
        const bounds = zoneBounds(zones);
        if (bounds && !impactEvent) map.fitBounds(bounds, { padding: window.innerWidth >= 768 ? { left: 50, right: 480, top: 80, bottom: 100 } : 55, maxZoom: 11, duration: reducedMotion ? 0 : 600 });
      }
    } catch {
      const retry = window.setTimeout(() => setSourcesReadyTick((t) => t + 1), 750);
      return () => window.clearTimeout(retry);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quakeZones, volcanoZones, allVolcanoZones, mapReady, sourcesReadyTick]);

  // Fly to focused location
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !focusedMapTarget || (riskRoute && "kind" in riskRoute)) return;
    map.flyTo({
      center: focusedMapTarget,
      zoom: 11.4,
      pitch: mapPitchMode === "3d" ? 60 : 0,
      duration: reducedMotion ? 0 : 850,
    });
  }, [focusedMapTarget, mapReady, mapPitchMode, reducedMotion, riskRoute]);

  const handleZoomIn = () => {
    mapRef.current?.zoomIn({ duration: 240 });
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut({ duration: 240 });
  };

  const handleResetNorth = () => {
    mapRef.current?.stop();
    mapRef.current?.easeTo({ bearing: 0, pitch: 46, duration: 380 });
  };

  const handleToggle3D = () => {
    toggleMapPitchMode();
    if (!mapRef.current) return;
    mapRef.current.stop();
    const nextPitch = mapPitchMode === "3d" ? 0 : 52;
    mapRef.current.easeTo({ pitch: nextPitch, duration: 360 });
  };

  const handleRotate90 = () => {
    if (!mapRef.current) return;
    mapRef.current.stop();
    mapRef.current.easeTo({
      bearing: (mapRef.current.getBearing() + 90) % 360,
      duration: 380,
    });
  };

  if (webglError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-100 p-6">
        <div className="max-w-md bg-slate-800 border border-slate-700 rounded-xl p-5">
          <h2 className="text-base font-bold mb-2">Peta 3D Memerlukan WebGL</h2>
          <p className="text-sm text-slate-300">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative isolate z-0 w-full h-full">
      {!mapReady && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#1c242e] text-slate-200">
          <div className="flex flex-col items-center gap-2">
            <div className="w-8 h-8 rounded-full border-2 border-[#c2410c] border-t-transparent animate-spin" />
            <span className="text-sm font-medium">
              Memuat peta 3D kota, bangunan & medan...
            </span>
          </div>
        </div>
      )}

      <div
        ref={containerRef}
        className="w-full h-full"
        aria-label="Peta 3D Geospasial SuaraBumi 360 derajat"
      />

      {mapReady && (quakeZones || volcanoZones || allVolcanoZones) && (
        <div role="status" className="absolute left-3 bottom-24 z-10 max-w-[260px] rounded-xl bg-white/95 border border-slate-200 px-3 py-2 text-[11px] text-slate-700 shadow-lg space-y-1">
          <p className="font-extrabold text-[#141920]">
            {quakeZones ? "Zona guncangan (ShakeMap USGS)" : volcanoZones ? "Zona dari rekomendasi PVMBG" : "Zona bahaya gunung Level II–IV (Ilustrasi)"}
          </p>
          <p className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-red-600" />{quakeZones ? "Terdampak paling kuat (MMI 7+)" : volcanoZones ? "Paling berbahaya (radius larangan)" : "Red Zone (bahaya inti kawah)"}</p>
          <p className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-yellow-400" />{quakeZones ? "Terdampak (MMI 5–6)" : volcanoZones ? "Terdampak (sektor perluasan)" : "Yellow Zone (area waspada luar)"}</p>
          <p className="text-slate-500">{quakeZones || volcanoZones ? "Dari data resmi, bukan prakiraan SuaraBumi. Bukan kanal peringatan resmi." : "Ilustrasi zona berdasarkan status MAGMA (selain Normal). Bukan kanal peringatan resmi."}</p>
        </div>
      )}

      {mapReady && zoneQuake && !impactEvent && !quakeZones && (usgsContours.isError || (usgsContours.isSuccess && !quakeZones)) && (
        <div role="status" className="absolute left-3 bottom-24 z-10 max-w-[260px] rounded-xl bg-white/95 border border-slate-200 px-3 py-2 text-[11px] text-slate-700 shadow-lg">
          Zona guncangan belum bisa digambar: ShakeMap USGS yang cocok untuk gempa ini belum tersedia. SuaraBumi tidak memperkirakan sendiri area terdampak.
        </div>
      )}

      {mapReady && !impactEvent && (basemapUnavailable || officialVolcanoes?.stale || officialEarthquakes?.stale) && (
        <div role="status" className="absolute top-20 left-3 z-10 max-w-[min(23rem,calc(100vw-1.5rem))] rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 shadow">
          {(officialVolcanoes?.stale || officialEarthquakes?.stale) && <>
            <p className="font-bold">Arsip lokal · MAGMA Indonesia, PVMBG</p>
            {officialVolcanoes?.stale && <p>Data gunung diambil {formatWibDateTime(officialVolcanoes.fetched_at)}</p>}
            {officialEarthquakes?.stale && <p>Data gempa diambil {formatWibDateTime(officialEarthquakes.fetched_at)}</p>}
            <p>Bukan data terkini atau kanal peringatan resmi.</p>
          </>}
          {basemapUnavailable && <p>Peta dasar tidak tersedia; titik dan lapisan lokal tetap dapat ditampilkan.</p>}
        </div>
      )}

      {mapReady && (volcanoesError || earthquakesError) && (
        <div
          role="status"
          className="fixed bottom-[64px] left-1/2 -translate-x-1/2 z-20 rounded-full bg-[#141920]/90 text-amber-200 border border-amber-500/40 px-4 py-1.5 text-xs font-semibold shadow-lg pointer-events-none"
        >
          Data marker resmi MAGMA (/api/v2) belum tersedia dari backend (menunggu token/koneksi API).
        </div>
      )}

      {impactEvent && <div role="status" className="fixed left-3 right-3 top-[82px] z-20 max-h-[38vh] overflow-y-auto rounded-2xl bg-white p-4 text-xs leading-relaxed text-slate-800 shadow-[0_14px_38px_rgba(15,23,42,0.24)] md:right-auto md:w-[350px] md:max-h-[65vh] space-y-2">
        <div className="flex items-start justify-between gap-3"><div><strong className="block text-sm font-extrabold text-slate-950">{impactEvent.kind === "eruption" ? `Pergerakan abu · ${impactEvent.volcano}` : `Guncangan gempa · M${impactEvent.magnitude?.toFixed(1) ?? "?"}`}</strong><span className="text-[11px] font-bold text-amber-800">{impactEvent.time && Date.now() - new Date(impactEvent.time).getTime() > 86400_000 ? "Kejadian historis" : "Kejadian terpilih"}</span></div><button type="button" onClick={stopImpactEvent} className="shrink-0 rounded-lg bg-slate-900 px-3 py-2 font-bold text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">Tutup demo</button></div>
        <p>{impactEvent.source} · {impactEvent.time ? new Date(impactEvent.time).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "Waktu tidak tersedia"}</p>
        {impactEvent.kind === "eruption" ? <>
          <p>{impactEvent.volcano} · tinggi kolom {impactEvent.plumeHeightM ?? "tidak tersedia"} m di atas puncak. Kolom 3D skematis; lebar simbol bukan sebaran abu.</p>
          {trajectory.data ? <>
            <p className="rounded-lg bg-slate-100 px-3 py-2 text-slate-800">Ilustrasi kabut asap & aliran angin 4 jam (Open-Meteo) · diambil {new Date(trajectory.data.fetched_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}{trajectory.data.stale ? " · data lama/arsip" : ""}. Bukan peta ketebalan abu aktual di permukaan.</p>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
              <span>Pekat (dekat kawah)</span>
              <span className="h-2.5 flex-1 rounded-full bg-gradient-to-r from-[#334155] via-[#64748b] to-[#cbd5e1]/40" />
              <span>Tipis</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImpactStep((s) => (s >= trajectory.data!.samples.length - 1 ? 0 : s + 1))}
                className="inline-flex items-center justify-center rounded-lg bg-[#c2410c] hover:bg-[#9a3412] px-3 py-2 text-xs font-bold text-white cursor-pointer shrink-0"
              >
                Lihat Pergerakan Angin (+{impactStep} jam)
              </button>
            </div>
            <input aria-label="Waktu lintasan abu" type="range" min={0} max={trajectory.data.samples.length - 1} value={impactStep} onChange={(event) => setImpactStep(Number(event.target.value))} className="w-full accent-orange-700" />
          </>
            : <p>{trajectory.isFetching ? "Menghitung dari angin saat kejadian…" : trajectory.isError ? "Angin historis belum tersedia. " : "Tinggi atau waktu kejadian belum lengkap. "}{impactEvent.observedBearing !== null ? "Menampilkan ilustrasi kabut asap searah abu teramati MAGMA (tanpa estimasi jarak angin historis)." : "Arah abu teramati tidak tersedia."}</p>}
        </> : <>
          {usgsContours.data?.data.geojson.features.length ? <p>Kontur MMI USGS ShakeMap v{usgsContours.data.data.product_version ?? "?"} · diperbarui {usgsContours.data.data.product_updated_at ? new Date(usgsContours.data.data.product_updated_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "waktu tidak tersedia"}{usgsContours.data.stale ? " · data lama/arsip" : ""}.{usgsContours.data.match ? ` Kecocokan: selisih waktu ${usgsContours.data.match.time_difference_seconds} detik, jarak ${usgsContours.data.match.distance_km} km.` : ""} Kontur adalah estimasi model, bukan batas dampak pasti.</p>
          : feltRegions.data?.regions.length ? <><p>{feltRegions.data.stale ? "Data lama/arsip" : "Laporan BMKG"} · diambil {new Date(feltRegions.data.fetched_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}. Titik adalah koordinat acuan wilayah Laravel Nusa/Peta Nusa, bukan kontur intensitas.</p>{feltRegions.data.unmatched.length > 0 && <p>Wilayah belum tercocokkan: {feltRegions.data.unmatched.join(", ")}.</p>}</>
            : <p>Titik episentrum kejadian. {feltRegions.isFetching ? "Memuat wilayah dirasakan…" : "Sebaran intensitas spasial tidak tersedia untuk kejadian ini."}</p>}
          {(feltRegions.data?.regions.length || usgsContours.data?.data.geojson.features.length) ? <p>Legenda MMI: <span className="text-green-700">I–II</span> · <span className="text-yellow-700">III–IV</span> · <span className="text-orange-700">V–VI</span> · <span className="text-red-700">VII–VIII</span> · <span className="text-red-950">IX+</span></p> : null}
        </>}
        <p>SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi PVMBG/BMKG.</p>
      </div>}

      {/* Unified Bottom-Right Vertical Camera Stack (equal gap, aligned upward) */}
      <div
        role="group"
        aria-label="Kontrol Kamera dan Sudut Pandang Peta 3D"
        className={`fixed bottom-[94px] z-20 flex flex-col gap-1.5 w-[72px] transition-[right] duration-200 ${
          isPanelOpen ? "right-3 md:right-[436px]" : "right-3"
        }`}
      >
        <button
          type="button"
          onClick={handleToggle3D}
          title="Ubah sudut pandang 3D / 2D"
          className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 text-[#141920] border border-slate-300 text-xs font-bold shadow-md cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{mapPitchMode === "3d" ? "3D" : "2D"}</span>
        </button>

        <button
          type="button"
          onClick={handleRotate90}
          title="Putar sudut pandang +90 derajat"
          className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 text-[#141920] border border-slate-300 text-xs font-bold shadow-md cursor-pointer"
        >
          <Compass className="w-3.5 h-3.5" />
          <span>+90°</span>
        </button>

        <button
          type="button"
          onClick={handleResetNorth}
          title="Reset arah utara"
          aria-label="Reset arah utara"
          className="w-full h-9 inline-flex items-center justify-center gap-1 rounded-xl bg-white hover:bg-slate-100 text-[#141920] border border-slate-300 text-xs font-bold shadow-md cursor-pointer"
        >
          <Navigation2 className="w-3.5 h-3.5" />
          <span>Utara</span>
        </button>

        <button
          type="button"
          onClick={handleZoomIn}
          title="Perbesar peta"
          aria-label="Perbesar peta"
          className="w-full h-9 inline-flex items-center justify-center rounded-xl bg-white hover:bg-slate-100 text-[#141920] border border-slate-300 shadow-md cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleZoomOut}
          title="Perkecil peta"
          aria-label="Perkecil peta"
          className="w-full h-9 inline-flex items-center justify-center rounded-xl bg-white hover:bg-slate-100 text-[#141920] border border-slate-300 shadow-md cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
