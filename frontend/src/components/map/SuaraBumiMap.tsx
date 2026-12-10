"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import * as THREE from "three";
import { Compass, Layers, Minus, Navigation2, Plus, RotateCw } from "lucide-react";
import {
  createAirportMarkerNode,
  createUserLocationMarkerNode,
  createVolcanoMarkerNode,
} from "@/components/icons/VolcanoAnimatedIcon";
import {
  AFFECTED_AIRPORTS,
  AFFECTED_DISTRICTS,
  ASH_TRAJECTORY_FRAMES,
  EARTHQUAKES,
  VOLCANO_LEVEL_META,
  VOLCANOES,
} from "@/data/mockGeohazard";
import { isScenarioThreatened, resolveActiveScenario } from "@/lib/geoUtils";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

function circleCoords(
  center: [number, number],
  radiusKm: number,
  steps = 40
): [number, number][] {
  const [lng, lat] = center;
  const kmPerLat = 110.574;
  const kmPerLng = 111.32 * Math.cos((lat * Math.PI) / 180);
  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    coords.push([
      lng + (Math.cos(a) * radiusKm) / kmPerLng,
      lat + (Math.sin(a) * radiusKm) / kmPerLat,
    ]);
  }
  return coords;
}

export default function SuaraBumiMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const staticMarkersRef = useRef<maplibregl.Marker[]>([]);
  const routeMarkersRef = useRef<maplibregl.Marker[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const isInteractingRef = useRef(false);

  const [mapReady, setMapReady] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [orbiting360, setOrbiting360] = useState(false);

  const layers = useSuaraBumiStore((s) => s.layers);
  const forecastHourIndex = useSuaraBumiStore((s) => s.forecastHourIndex);
  const selectedLocationId = useSuaraBumiStore((s) => s.selectedLocationId);
  const customGpsScenario = useSuaraBumiStore((s) => s.customGpsScenario);
  const selectedQuakeId = useSuaraBumiStore((s) => s.selectedQuakeId);
  const focusedMapTarget = useSuaraBumiStore((s) => s.focusedMapTarget);
  const mapPitchMode = useSuaraBumiStore((s) => s.mapPitchMode);
  const isPanelOpen = useSuaraBumiStore((s) => s.isPanelOpen);
  const toggleMapPitchMode = useSuaraBumiStore((s) => s.toggleMapPitchMode);
  const reducedMotion = useSuaraBumiStore((s) => s.accessibility.reducedMotion);
  const setSelectedVolcanoId = useSuaraBumiStore((s) => s.setSelectedVolcanoId);
  const setSelectedQuakeId = useSuaraBumiStore((s) => s.setSelectedQuakeId);
  const openPanelFor = useSuaraBumiStore((s) => s.openPanelFor);

  const activeScenario = useMemo(
    () => resolveActiveScenario(selectedLocationId, customGpsScenario),
    [selectedLocationId, customGpsScenario]
  );

  const showEvacuationRoute =
    layers.evacuationRoute && isScenarioThreatened(activeScenario);

  const latestStateRef = useRef({
    layers,
    forecastHourIndex,
    reducedMotion,
  });

  useEffect(() => {
    latestStateRef.current = { layers, forecastHourIndex, reducedMotion };
  }, [layers, forecastHourIndex, reducedMotion]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [106.05, -6.18],
        zoom: 7.9,
        pitch: 54,
        bearing: -12,
        maxPitch: 75,
        dragRotate: true,
        touchPitch: true,
        touchZoomRotate: true,
        pitchWithRotate: true,
        attributionControl: false,
        canvasContextAttributes: { antialias: true },
      });
    } catch {
      setWebglError(
        "WebGL tidak tersedia di perangkat ini. Aktifkan akselerasi grafis browser untuk membuka peta 3D."
      );
      return;
    }

    mapRef.current = map;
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

    const krakatau: [number, number] = [105.423, -6.102];
    const sundaQuake: [number, number] = [105.38, -6.16];

    // Lightweight Three.js Custom Layer (no unthrottled 60fps triggerRepaint!)
    const threeLayer: maplibregl.CustomLayerInterface & {
      camera: THREE.PerspectiveCamera;
      scene: THREE.Scene;
      renderer: THREE.WebGLRenderer | null;
      plumeGroup: THREE.Group;
      particles: THREE.Points | null;
      particlePositions: Float32Array | null;
      particleSeeds: Float32Array | null;
      pulseRings: THREE.Mesh[];
      lastStepTime: number;
    } = {
      id: "suarabumi-three-3d",
      type: "custom",
      renderingMode: "3d",
      camera: new THREE.PerspectiveCamera(),
      scene: new THREE.Scene(),
      renderer: null,
      plumeGroup: new THREE.Group(),
      particles: null,
      particlePositions: null,
      particleSeeds: null,
      pulseRings: [],
      lastStepTime: performance.now(),

      onAdd(_map, gl) {
        this.scene.add(new THREE.AmbientLight(0xffffff, 0.92));
        const sun = new THREE.DirectionalLight(0xffedd5, 1.1);
        sun.position.set(1, 2, 1.5);
        this.scene.add(sun);

        // 1. 3D Volcanic Eruption Column & Ash Plume Cone above Anak Krakatau
        this.plumeGroup = new THREE.Group();
        const columnGeo = new THREE.CylinderGeometry(
          10500,
          3000,
          24000,
          18,
          1,
          true
        );
        columnGeo.rotateX(Math.PI / 2);
        const columnMat = new THREE.MeshStandardMaterial({
          color: 0xea580c,
          emissive: 0x9a3412,
          emissiveIntensity: 0.5,
          transparent: true,
          opacity: 0.58,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const columnMesh = new THREE.Mesh(columnGeo, columnMat);
        columnMesh.position.z = 12000;
        this.plumeGroup.add(columnMesh);

        const capGeo = new THREE.SphereGeometry(15000, 16, 12);
        capGeo.scale(1.8, 1.25, 0.45);
        const capMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          emissive: 0x7c2d12,
          emissiveIntensity: 0.3,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        });
        const capMesh = new THREE.Mesh(capGeo, capMat);
        capMesh.position.z = 23000;
        this.plumeGroup.add(capMesh);

        // Lean 150-particle volcanic ash plume
        const count = 150;
        const positions = new Float32Array(count * 3);
        const seeds = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          seeds[i * 3] = Math.random();
          seeds[i * 3 + 1] = (Math.random() - 0.5) * 2;
          seeds[i * 3 + 2] = Math.random();
        }
        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        const pMat = new THREE.PointsMaterial({
          color: 0xfb923c,
          size: 7.5,
          sizeAttenuation: false,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        });
        this.particles = new THREE.Points(pGeo, pMat);
        this.particlePositions = positions;
        this.particleSeeds = seeds;
        this.plumeGroup.add(this.particles);
        this.scene.add(this.plumeGroup);

        // 2. 3D Seismic Shockwave Rings (2 clean rings)
        for (let i = 0; i < 2; i++) {
          const ringGeo = new THREE.RingGeometry(4500, 6200, 36);
          const ringMat = new THREE.MeshBasicMaterial({
            color: i === 0 ? 0xdc2626 : 0xc2410c,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.7,
            depthWrite: false,
          });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.position.z = 220 + i * 80;
          this.pulseRings.push(ring);
          this.scene.add(ring);
        }

        this.renderer = new THREE.WebGLRenderer({
          canvas: _map.getCanvas(),
          context: gl,
          antialias: true,
          powerPreference: "high-performance",
        });
        this.renderer.autoClear = false;
      },

      render(_gl, matrix) {
        if (!this.renderer) return;
        const { layers: lState, forecastHourIndex: hIdx, reducedMotion: rm } =
          latestStateRef.current;

        const now = performance.now();
        const dt = Math.min(0.1, (now - this.lastStepTime) / 1000);
        this.lastStepTime = now;
        const elapsed = now / 1000;
        const frame = ASH_TRAJECTORY_FRAMES[hIdx] ?? ASH_TRAJECTORY_FRAMES[2];

        if (
          lState.ashPlume &&
          this.particles &&
          this.particlePositions &&
          this.particleSeeds
        ) {
          const bearingRad = ((90 - frame.bearingDeg) * Math.PI) / 180;
          const maxLenMeters = frame.lengthKm * 1000;
          const maxWidthMeters = frame.spreadKm * 650;
          const count = this.particleSeeds.length / 3;

          for (let i = 0; i < count; i++) {
            if (!rm) {
              this.particleSeeds[i * 3] =
                (this.particleSeeds[i * 3] + dt * 0.085) % 1;
            }
            const t = this.particleSeeds[i * 3];
            const latSpread = this.particleSeeds[i * 3 + 1];
            const altSeed = this.particleSeeds[i * 3 + 2];

            const forward = t * maxLenMeters;
            const lateral = latSpread * maxWidthMeters * (0.2 + t * 0.85);
            this.particlePositions[i * 3] =
              forward * Math.cos(bearingRad) - lateral * Math.sin(bearingRad);
            this.particlePositions[i * 3 + 1] =
              forward * Math.sin(bearingRad) + lateral * Math.cos(bearingRad);
            this.particlePositions[i * 3 + 2] =
              3500 + (1 - t * 0.55) * 10500 * (0.4 + altSeed * 0.6);
          }
          this.particles.geometry.attributes.position.needsUpdate = true;
        }

        if (lState.shakeMap) {
          this.pulseRings.forEach((ring, idx) => {
            const phase = rm
              ? 0.45 + idx * 0.28
              : (elapsed * 0.35 + idx / 2) % 1;
            const scale = 1 + phase * 4.8;
            ring.scale.set(scale, scale, 1);
            (ring.material as THREE.MeshBasicMaterial).opacity =
              (1 - phase) * 0.68;
          });
        }

        const m = new THREE.Matrix4().fromArray(matrix as unknown as number[]);

        if (lState.ashPlume) {
          const krakCoord = maplibregl.MercatorCoordinate.fromLngLat(krakatau, 0);
          const krakScale = krakCoord.meterInMercatorCoordinateUnits();
          this.plumeGroup.visible = true;
          this.pulseRings.forEach((r) => (r.visible = false));
          const l = new THREE.Matrix4()
            .makeTranslation(krakCoord.x, krakCoord.y, krakCoord.z)
            .scale(new THREE.Vector3(krakScale, -krakScale, krakScale));
          this.camera.projectionMatrix = m.clone().multiply(l);
          this.renderer.resetState();
          this.renderer.render(this.scene, this.camera);
        }

        if (lState.shakeMap) {
          const quakeCoord = maplibregl.MercatorCoordinate.fromLngLat(
            sundaQuake,
            0
          );
          const quakeScale = quakeCoord.meterInMercatorCoordinateUnits();
          this.plumeGroup.visible = false;
          this.pulseRings.forEach((r) => (r.visible = true));
          const lq = new THREE.Matrix4()
            .makeTranslation(quakeCoord.x, quakeCoord.y, quakeCoord.z)
            .scale(new THREE.Vector3(quakeScale, -quakeScale, quakeScale));
          this.camera.projectionMatrix = m.clone().multiply(lq);
          this.renderer.resetState();
          this.renderer.render(this.scene, this.camera);
        }
      },
    };

    map.on("style.load", () => {
      if (map.getSource("ash-plume-source")) return;

      // Attach 3D Terrain DEM over OpenFreeMap Liberty (which already includes city labels & 3D buildings!)
      if (!map.getSource("terrarium")) {
        map.addSource("terrarium", {
          type: "raster-dem",
          tiles: [
            "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
          ],
          tileSize: 256,
          encoding: "terrarium",
          maxzoom: 13,
        });
        map.setTerrain({ source: "terrarium", exaggeration: 1.5 });
      }

      map.addSource("ash-plume-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("ash-core-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("shakemap-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("routes-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addSource("shakemap-label-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("ash-label-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      // ShakeMap MMI Fill & Outline (Warm Red -> Orange -> Amber)
      map.addLayer({
        id: "shakemap-fill",
        type: "fill",
        source: "shakemap-source",
        paint: {
          "fill-color": ["get", "color"],
          "fill-opacity": 0.14,
        },
      });
      map.addLayer({
        id: "shakemap-line",
        type: "line",
        source: "shakemap-source",
        paint: {
          "line-color": ["get", "color"],
          "line-width": 2.2,
          "line-dasharray": [3, 2],
        },
      });

      // Ash Plume Polygon + Core (Distinct Volcanic Smoke / Charcoal Palette so it never blends with ShakeMap!)
      map.addLayer({
        id: "ash-plume-fill",
        type: "fill",
        source: "ash-plume-source",
        paint: {
          "fill-color": "#475569",
          "fill-opacity": 0.34,
        },
      });
      map.addLayer({
        id: "ash-plume-outline",
        type: "line",
        source: "ash-plume-source",
        paint: {
          "line-color": "#1e293b",
          "line-width": 2.2,
          "line-dasharray": [5, 3],
        },
      });
      map.addLayer({
        id: "ash-core-fill",
        type: "fill",
        source: "ash-core-source",
        paint: {
          "fill-color": "#1e293b",
          "fill-opacity": 0.42,
        },
      });

      // Direct On-Map Labels for ShakeMap MMI & Ash Zones
      map.addLayer({
        id: "shakemap-labels",
        type: "symbol",
        source: "shakemap-label-source",
        layout: {
          "text-field": ["get", "text"],
          "text-size": 11,
          "text-font": ["Noto Sans Bold"],
          "text-allow-overlap": true,
        },
        paint: {
          "text-color": ["get", "textColor"],
          "text-halo-color": "#ffffff",
          "text-halo-width": 2.2,
        },
      });
      map.addLayer({
        id: "ash-labels",
        type: "symbol",
        source: "ash-label-source",
        layout: {
          "text-field": ["get", "text"],
          "text-size": 11,
          "text-font": ["Noto Sans Bold"],
          "text-allow-overlap": true,
        },
        paint: {
          "text-color": "#0f172a",
          "text-halo-color": "#f8fafc",
          "text-halo-width": 2.2,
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
      map.addLayer({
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

      map.addLayer(threeLayer);

      // Build static interactive markers
      const allMarkers: maplibregl.Marker[] = [];

      // Animated Volcano Markers (MAGMA Levels I-IV)
      VOLCANOES.forEach((v) => {
        const meta = VOLCANO_LEVEL_META[v.level];
        const el = createVolcanoMarkerNode(v.level, v.name, meta.label);
        el.dataset.markerKind = "volcano";

        el.addEventListener("click", (e) => {
          e.stopPropagation();
          setSelectedVolcanoId(v.id, true);
          map.flyTo({
            center: v.coordinates,
            zoom: 10.5,
            pitch: 62,
            duration: latestStateRef.current.reducedMotion ? 0 : 850,
          });
        });

        const m = new maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat(v.coordinates)
          .addTo(map);
        el.style.zIndex = "12";
        allMarkers.push(m);
      });

      // Earthquake Markers
      EARTHQUAKES.forEach((eq) => {
        const el = document.createElement("button");
        el.type = "button";
        el.setAttribute("aria-label", `${eq.title} M${eq.magnitude}`);
        el.style.cssText = `
          padding: 4px 8px; border-radius: 9999px;
          background: #141920; color: #facc15;
          border: 2px solid #dc2626; font-weight: 800; font-size: 12px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.42); cursor: pointer;
          font-family: ui-monospace, monospace;
        `;
        el.textContent = `M${eq.magnitude.toFixed(1)}`;
        el.dataset.markerKind = "quake";

        el.addEventListener("click", (e) => {
          e.stopPropagation();
          setSelectedQuakeId(eq.id, true);
          map.flyTo({
            center: eq.coordinates,
            zoom: 9.2,
            pitch: 54,
            duration: latestStateRef.current.reducedMotion ? 0 : 850,
          });
        });

        const m = new maplibregl.Marker({
          element: el,
          anchor: "top-right",
          offset: [-8, 6],
        })
          .setLngLat(eq.coordinates)
          .addTo(map);
        allMarkers.push(m);
      });

      // Animated Airport Markers pinned accurately via directional anchor so clustered Jabodetabek/Bandung labels never collide
      const airportAnchors: Record<
        string,
        "center" | "top" | "bottom" | "left" | "right"
      > = {
        CGK: "bottom",
        BTO: "right",
        PCB: "top",
        HLP: "left",
        BDO: "top",
      };

      AFFECTED_AIRPORTS.forEach((ap) => {
        const el = createAirportMarkerNode(ap);
        el.dataset.markerKind = "airport";

        el.addEventListener("click", (e) => {
          e.stopPropagation();
          openPanelFor("ash");
          popupRef.current?.remove();
          popupRef.current = new maplibregl.Popup({
            offset: 14,
            maxWidth: "270px",
          })
            .setLngLat(ap.coordinates)
            .setHTML(
              `<div style="font-size:12px;line-height:1.45;">
                <strong style="font-size:13px;">${ap.name} (${ap.iata})</strong>
                <div style="color:#dc2626;font-weight:700;margin:3px 0;">${ap.status}</div>
                <div>Kota: ${ap.city}</div>
                <div>Penerbangan: <strong>${ap.impactedFlights.toLocaleString("id-ID")}</strong></div>
                <div>Penumpang: <strong>${ap.impactedPassengers.toLocaleString("id-ID")}</strong></div>
              </div>`
            )
            .addTo(map);
        });

        const m = new maplibregl.Marker({
          element: el,
          anchor: airportAnchors[ap.iata] ?? "center",
        })
          .setLngLat(ap.coordinates)
          .addTo(map);
        allMarkers.push(m);
      });

      // Affected District Dots
      AFFECTED_DISTRICTS.forEach((dist) => {
        const el = document.createElement("button");
        el.type = "button";
        el.setAttribute(
          "aria-label",
          `Kecamatan ${dist.name}, ${dist.regency}`
        );
        el.style.cssText = `
          width: 11px; height: 11px; border-radius: 50%;
          background: #fb923c; border: 2px solid #141920; cursor: pointer;
        `;
        el.dataset.markerKind = "district";
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          popupRef.current?.remove();
          popupRef.current = new maplibregl.Popup({
            offset: 10,
            maxWidth: "240px",
          })
            .setLngLat(dist.coordinates)
            .setHTML(
              `<div style="font-size:12px;line-height:1.4;">
                <strong>Kec. ${dist.name}</strong> (${dist.regency})
                <div style="margin-top:4px;">Abu: <strong>${dist.ashIntensity}</strong> • <strong>${dist.mmiScale}</strong></div>
                <div>Populasi terpapar: ${dist.populationExposed.toLocaleString("id-ID")} jiwa</div>
              </div>`
            )
            .addTo(map);
        });
        const m = new maplibregl.Marker({ element: el })
          .setLngLat(dist.coordinates)
          .addTo(map);
        allMarkers.push(m);
      });

      staticMarkersRef.current = allMarkers;

      const syncZoomClass = () => {
        const el = containerRef.current;
        if (!el) return;
        el.classList.toggle("sb-map-zoomed", map.getZoom() >= 9.2);
      };
      syncZoomClass();
      map.on("zoomend", syncZoomClass);

      setMapReady(true);
    });

    // Throttled Three.js animation loop (~22fps instead of 60fps -> eliminates GPU lag!)
    const animInterval = setInterval(() => {
      if (document.hidden || isInteractingRef.current) return;
      const { layers: lState, reducedMotion: rm } = latestStateRef.current;
      if (!rm && (lState.ashPlume || lState.shakeMap) && mapRef.current) {
        mapRef.current.triggerRepaint();
      }
    }, 45);

    const readyTimer = setTimeout(() => setMapReady(true), 900);

    return () => {
      clearInterval(animInterval);
      clearTimeout(readyTimer);
      staticMarkersRef.current.forEach((m) => m.remove());
      staticMarkersRef.current = [];
      routeMarkersRef.current.forEach((m) => m.remove());
      routeMarkersRef.current = [];
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [openPanelFor, setSelectedQuakeId, setSelectedVolcanoId]);

  // Sync GeoJSON layers + Google Maps-style Route Pins & Floating ETA Badges
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const frame =
      ASH_TRAJECTORY_FRAMES[forecastHourIndex] ?? ASH_TRAJECTORY_FRAMES[2];
    const quake =
      EARTHQUAKES.find((q) => q.id === selectedQuakeId) ?? EARTHQUAKES[0];

    const ashSource = map.getSource("ash-plume-source") as
      | maplibregl.GeoJSONSource
      | undefined;
    const ashCoreSource = map.getSource("ash-core-source") as
      | maplibregl.GeoJSONSource
      | undefined;
    const shakeSource = map.getSource("shakemap-source") as
      | maplibregl.GeoJSONSource
      | undefined;
    const shakeLabelSource = map.getSource("shakemap-label-source") as
      | maplibregl.GeoJSONSource
      | undefined;
    const ashLabelSource = map.getSource("ash-label-source") as
      | maplibregl.GeoJSONSource
      | undefined;
    const routesSource = map.getSource("routes-source") as
      | maplibregl.GeoJSONSource
      | undefined;

    if (ashSource && ashCoreSource) {
      ashSource.setData(
        layers.ashPlume
          ? {
              type: "FeatureCollection",
              features: [
                {
                  type: "Feature",
                  properties: {},
                  geometry: {
                    type: "Polygon",
                    coordinates: [frame.polygonCoords],
                  },
                },
              ],
            }
          : { type: "FeatureCollection", features: [] }
      );
      ashCoreSource.setData(
        layers.ashPlume
          ? {
              type: "FeatureCollection",
              features: [
                {
                  type: "Feature",
                  properties: {},
                  geometry: {
                    type: "Polygon",
                    coordinates: [frame.innerCoreCoords],
                  },
                },
              ],
            }
          : { type: "FeatureCollection", features: [] }
      );
    }

    if (ashLabelSource) {
      const outerSouthPt =
        frame.polygonCoords[Math.floor(frame.polygonCoords.length * 0.72)] ??
        frame.plumeCenter;
      ashLabelSource.setData(
        layers.ashPlume
          ? {
              type: "FeatureCollection",
              features: [
                {
                  type: "Feature",
                  properties: {
                    text: `Sebaran Abu Halus (T+${String(
                      frame.hourOffset
                    ).padStart(2, "0")}j)`,
                  },
                  geometry: {
                    type: "Point",
                    coordinates: outerSouthPt,
                  },
                },
              ],
            }
          : { type: "FeatureCollection", features: [] }
      );
    }

    if (shakeSource) {
      shakeSource.setData(
        layers.shakeMap
          ? {
              type: "FeatureCollection",
              features: [...quake.shakeContours].reverse().map((c) => ({
                type: "Feature",
                properties: { color: c.color, mmi: c.mmi },
                geometry: {
                  type: "Polygon",
                  coordinates: [circleCoords(quake.coordinates, c.radiusKm)],
                },
              })),
            }
          : { type: "FeatureCollection", features: [] }
      );
    }

    if (shakeLabelSource) {
      const kmPerLat = 110.574;
      const kmPerLng =
        111.32 * Math.cos((quake.coordinates[1] * Math.PI) / 180);
      shakeLabelSource.setData(
        layers.shakeMap
          ? {
              type: "FeatureCollection",
              features: quake.shakeContours.map((c) => {
                // Place label neatly on the west-southwest rim of each ShakeMap circle
                const angle = Math.PI * 1.15;
                const pt: [number, number] = [
                  quake.coordinates[0] +
                    (Math.cos(angle) * c.radiusKm * 0.85) / kmPerLng,
                  quake.coordinates[1] +
                    (Math.sin(angle) * c.radiusKm * 0.85) / kmPerLat,
                ];
                return {
                  type: "Feature",
                  properties: {
                    text: `Guncangan ${c.mmi}`,
                    textColor: c.color === "#ca8a04" ? "#854d0e" : c.color,
                  },
                  geometry: {
                    type: "Point",
                    coordinates: pt,
                  },
                };
              }),
            }
          : { type: "FeatureCollection", features: [] }
      );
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

    staticMarkersRef.current.forEach((marker) => {
      const kind = marker.getElement().dataset.markerKind;
      if (kind === "volcano") {
        marker.getElement().style.display = layers.volcanoes ? "grid" : "none";
      } else if (kind === "quake") {
        marker.getElement().style.display = layers.shakeMap ? "block" : "none";
      } else if (kind === "airport" || kind === "district") {
        marker.getElement().style.display = layers.ashPlume ? "block" : "none";
      }
    });

    map.triggerRepaint();
  }, [
    mapReady,
    layers,
    showEvacuationRoute,
    forecastHourIndex,
    activeScenario,
    selectedQuakeId,
    openPanelFor,
  ]);

  // Fly to focused location
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !focusedMapTarget) return;
    map.flyTo({
      center: focusedMapTarget,
      zoom: 11.4,
      pitch: mapPitchMode === "3d" ? 60 : 0,
      duration: reducedMotion ? 0 : 850,
    });
  }, [focusedMapTarget, mapReady, mapPitchMode, reducedMotion]);

  // Smooth 360-degree showcase orbit when toggled
  useEffect(() => {
    if (!orbiting360 || !mapRef.current) return;
    const id = setInterval(() => {
      if (!mapRef.current || isInteractingRef.current) return;
      const cur = mapRef.current.getBearing();
      mapRef.current.setBearing((cur + 0.8) % 360);
    }, 45);
    return () => clearInterval(id);
  }, [orbiting360]);

  const handleZoomIn = () => {
    mapRef.current?.zoomIn({ duration: 280 });
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut({ duration: 280 });
  };

  const handleResetNorth = () => {
    setOrbiting360(false);
    mapRef.current?.stop();
    mapRef.current?.easeTo({ bearing: 0, pitch: 54, duration: 450 });
  };

  const handleToggleOrbit = () => {
    if (!orbiting360 && mapRef.current) {
      mapRef.current.stop();
    }
    setOrbiting360((v) => !v);
  };

  const handleToggle3D = () => {
    toggleMapPitchMode();
    if (!mapRef.current) return;
    mapRef.current.stop();
    const nextPitch = mapPitchMode === "3d" ? 0 : 58;
    mapRef.current.easeTo({ pitch: nextPitch, duration: 420 });
  };

  const handleRotate90 = () => {
    setOrbiting360(false);
    if (!mapRef.current) return;
    mapRef.current.stop();
    mapRef.current.easeTo({
      bearing: (mapRef.current.getBearing() + 90) % 360,
      duration: 450,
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
    <div className="relative w-full h-full">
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
          onClick={handleToggleOrbit}
          title="Putar kamera 360 derajat mengelilingi peta"
          aria-pressed={orbiting360}
          className={`w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold shadow-md border cursor-pointer transition-colors ${
            orbiting360
              ? "bg-[#c2410c] text-white border-[#c2410c]"
              : "bg-white text-[#141920] border-slate-300 hover:bg-slate-100"
          }`}
        >
          <RotateCw className={`w-3.5 h-3.5 ${orbiting360 ? "animate-spin" : ""}`} />
          <span>360°</span>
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
