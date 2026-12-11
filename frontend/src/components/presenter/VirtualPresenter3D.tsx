"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from "lucide-react";
import { IndonesianBroadcastTts } from "@/lib/ttsService";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

interface VirtualPresenter3DProps {
  sentences: string[];
  contextLabel: string;
}

export default function VirtualPresenter3D({
  sentences,
  contextLabel,
}: VirtualPresenter3DProps) {
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const ttsRef = useRef<IndonesianBroadcastTts | null>(null);
  const mouthTargetRef = useRef<number>(0);
  const isSpeakingRef = useRef<boolean>(false);

  const [collapsed, setCollapsed] = useState(false);
  const [modelLoaded, setModelLoaded] = useState(false);
  const [modelError, setModelError] = useState(false);
  const [ttsMode, setTtsMode] = useState<
    "html5-media" | "browser-tts" | "caption-timer"
  >("browser-tts");

  const presenter = useSuaraBumiStore((s) => s.presenter);
  const setPresenterState = useSuaraBumiStore((s) => s.setPresenterState);
  const reducedMotion = useSuaraBumiStore((s) => s.accessibility.reducedMotion);
  const autoReadAlerts = useSuaraBumiStore(
    (s) => s.accessibility.autoReadAlerts
  );

  useEffect(() => {
    isSpeakingRef.current = presenter.isSpeaking;
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("sb-presenter-wake"));
    }
  }, [presenter.isSpeaking]);

  // Optimized Three.js 3D Studio: capped DPR (1.25), throttled idle rendering (saves GPU for 3D map)
  useEffect(() => {
    if (collapsed) return;
    const host = canvasHostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setModelError(true);
      return;
    }

    const width = host.clientWidth || 350;
    const height = host.clientHeight || 168;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = "";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 25);
    camera.position.set(0, 1.48, 1.28);
    camera.lookAt(0, 1.4, 0);

    scene.add(new THREE.AmbientLight(0xe2e8f0, 1.15));
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    keyLight.position.set(1.2, 2.2, 2.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xea580c, 0.8);
    rimLight.position.set(-1.5, 1.8, -1.2);
    scene.add(rimLight);

    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.06, 0.42),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.45,
        metalness: 0.2,
      })
    );
    desk.position.set(0, 1.05, 0.28);
    scene.add(desk);

    const morphMeshes: {
      mesh: THREE.Mesh;
      jawIdx: number | undefined;
      mouthOpenIdx: number | undefined;
      visemeAaIdx: number | undefined;
      visemeOIdx: number | undefined;
      blinkLIdx: number | undefined;
      blinkRIdx: number | undefined;
      smileIdx: number | undefined;
    }[] = [];

    let avatarRoot: THREE.Object3D | null = null;
    let headBone: THREE.Object3D | null = null;
    let disposed = false;

    const loader = new GLTFLoader();
    loader.load(
      "/models/presenter.glb",
      (gltf) => {
        if (disposed) return;
        avatarRoot = gltf.scene;
        const box = new THREE.Box3().setFromObject(avatarRoot);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = size.y > 0 ? 1.72 / size.y : 1;
        avatarRoot.scale.setScalar(scale);

        const scaledBox = new THREE.Box3().setFromObject(avatarRoot);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);
        avatarRoot.position.x -= center.x;
        avatarRoot.position.z -= center.z;
        avatarRoot.position.y -= scaledBox.min.y;

        avatarRoot.traverse((obj) => {
          const name = obj.name.toLowerCase();
          if (!headBone && (name === "head" || name.includes("head"))) {
            headBone = obj;
          }
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            const dict = mesh.morphTargetDictionary;
            if (dict && mesh.morphTargetInfluences) {
              morphMeshes.push({
                mesh,
                jawIdx: dict["jawOpen"] ?? dict["JawOpen"],
                mouthOpenIdx: dict["mouthOpen"] ?? dict["MouthOpen"],
                visemeAaIdx: dict["viseme_aa"] ?? dict["aa"],
                visemeOIdx: dict["viseme_O"] ?? dict["oh"],
                blinkLIdx: dict["eyeBlinkLeft"] ?? dict["blink_L"],
                blinkRIdx: dict["eyeBlinkRight"] ?? dict["blink_R"],
                smileIdx: dict["mouthSmile"] ?? dict["mouthSmileLeft"],
              });
            }
          }
        });

        const headWorldY = Math.max(1.25, scaledBox.max.y - 0.24);
        camera.position.set(0, headWorldY + 0.01, 1.24);
        camera.lookAt(0, headWorldY - 0.06, 0);
        desk.position.y = headWorldY - 0.44;

        scene.add(avatarRoot);
        setModelLoaded(true);
        renderer.render(scene, camera);
      },
      undefined,
      () => {
        if (!disposed) setModelError(true);
      }
    );

    const clock = new THREE.Clock();
    let frameId = 0;
    let currentMouth = 0;
    let lastFrameMs = 0;

    const animate = (nowMs: number) => {
      if (disposed) return;
      if (isSpeakingRef.current && !document.hidden) {
        frameId = requestAnimationFrame(animate);
      } else {
        frameId = 0;
      }

      if (nowMs - lastFrameMs < 33 && isSpeakingRef.current) return;
      lastFrameMs = nowMs;

      const t = clock.getElapsedTime();
      const target = isSpeakingRef.current ? mouthTargetRef.current : 0;
      currentMouth = isSpeakingRef.current
        ? currentMouth + (target - currentMouth) * 0.35
        : 0;

      for (const entry of morphMeshes) {
        const inf = entry.mesh.morphTargetInfluences;
        if (!inf) continue;
        const talkOpen = isSpeakingRef.current
          ? Math.min(1, currentMouth * 0.8 + Math.abs(Math.sin(t * 14)) * 0.22)
          : 0;
        if (entry.jawIdx !== undefined) inf[entry.jawIdx] = talkOpen * 0.55;
        if (entry.mouthOpenIdx !== undefined)
          inf[entry.mouthOpenIdx] = talkOpen * 0.65;
        if (entry.visemeAaIdx !== undefined)
          inf[entry.visemeAaIdx] = talkOpen * 0.6;
        if (entry.visemeOIdx !== undefined)
          inf[entry.visemeOIdx] = isSpeakingRef.current
            ? Math.abs(Math.cos(t * 9)) * 0.35
            : 0;
        if (entry.blinkLIdx !== undefined) inf[entry.blinkLIdx] = 0;
        if (entry.blinkRIdx !== undefined) inf[entry.blinkRIdx] = 0;
        if (entry.smileIdx !== undefined) inf[entry.smileIdx] = 0.14;
      }

      if (avatarRoot && !reducedMotion) {
        avatarRoot.rotation.y = isSpeakingRef.current
          ? Math.sin(t * 1.4) * 0.055
          : 0;
      }
      if (headBone && !reducedMotion) {
        headBone.rotation.x = isSpeakingRef.current
          ? Math.sin(t * 2.8) * 0.035
          : 0;
      }

      renderer.render(scene, camera);
    };

    const wakeLoop = () => {
      if (!disposed && frameId === 0) {
        frameId = requestAnimationFrame(animate);
      }
    };
    window.addEventListener("sb-presenter-wake", wakeLoop);
    if (isSpeakingRef.current) {
      wakeLoop();
    }

    const handleResize = () => {
      if (!host) return;
      const w = host.clientWidth || 350;
      const h = host.clientHeight || 168;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      disposed = true;
      if (frameId) cancelAnimationFrame(frameId);
      window.removeEventListener("sb-presenter-wake", wakeLoop);
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
    };
  }, [collapsed, reducedMotion]);

  useEffect(() => {
    const tts = new IndonesianBroadcastTts();
    ttsRef.current = tts;
    return () => {
      tts.stop();
    };
  }, []);

  const startBroadcast = () => {
    if (!ttsRef.current) return;
    setPresenterState({ isSpeaking: true, currentSentenceIndex: 0 });
    ttsRef.current.playSentences(sentences, presenter.speechRate, {
      onSentenceChange: (idx) => {
        setPresenterState({ currentSentenceIndex: idx });
      },
      onPulseWord: (intensity) => {
        mouthTargetRef.current = intensity;
      },
      onModeDetected: (mode) => {
        setTtsMode(mode);
      },
      onComplete: () => {
        mouthTargetRef.current = 0;
        setPresenterState({ isSpeaking: false });
      },
    });
  };

  const stopBroadcast = () => {
    ttsRef.current?.stop();
    mouthTargetRef.current = 0;
    setPresenterState({ isSpeaking: false });
  };

  useEffect(() => {
    if (autoReadAlerts) {
      startBroadcast();
    } else {
      stopBroadcast();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextLabel, autoReadAlerts]);

  const currentSubtitle =
    sentences[presenter.currentSentenceIndex] ?? sentences[0] ?? "";

  return (
    <section
      aria-label="Siaran Presenter Berita Virtual 3D"
      className="bg-[#141920] text-[#f4f6f8] rounded-xl overflow-hidden"
    >
      {/* Top Studio Strip */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#1e2530] border-b border-[#2b3544]">
        <div className="flex items-center gap-2">
          <span
            className={`inline-block w-2 h-2 rounded-full ${
              presenter.isSpeaking ? "bg-red-500 animate-pulse" : "bg-emerald-500"
            }`}
          />
          <span className="text-xs font-extrabold tracking-wide uppercase">
            Presenter Berita 3D
          </span>
          <span className="font-mono-tabular text-[11px] px-1.5 py-0.5 rounded bg-[#141920] text-slate-200">
            {ttsMode === "browser-tts" ? "TTS ID" : "SUBTITLE"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={
            collapsed ? "Buka video presenter 3D" : "Ciutkan video presenter 3D"
          }
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
        >
          <span>{collapsed ? "Tampilkan" : "Ciutkan"}</span>
          {collapsed ? (
            <ChevronDown className="w-4 h-4" />
          ) : (
            <ChevronUp className="w-4 h-4" />
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="relative h-[164px] bg-gradient-to-b from-[#1e293b] to-[#0f172a]">
          <div ref={canvasHostRef} className="w-full h-full" />

          {!modelLoaded && !modelError && (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-200">
              Menyiapkan studio presenter 3D...
            </div>
          )}

          {modelError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
              <Volume2 className="w-7 h-7 text-orange-400 mb-1.5" />
              <p className="text-xs text-slate-100 font-semibold">
                Mode Audio & Subtitle Siaran Aktif
              </p>
            </div>
          )}

          <div className="absolute top-2.5 left-3 px-2.5 py-0.5 rounded-full bg-[#141920]/90 text-xs font-semibold text-slate-100">
            {contextLabel}
          </div>
        </div>
      )}

      {/* Synchronized Subtitle & Controls */}
      <div className="p-3 space-y-2.5">
        <p
          className="text-xs leading-relaxed text-slate-100 bg-[#0d1117] px-3 py-2 rounded-lg"
          aria-live="polite"
        >
          “{currentSubtitle}”
        </p>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {!presenter.isSpeaking ? (
              <button
                type="button"
                onClick={startBroadcast}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Putar Berita
              </button>
            ) : (
              <button
                type="button"
                onClick={stopBroadcast}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                Hentikan
              </button>
            )}

            <button
              type="button"
              onClick={startBroadcast}
              aria-label="Ulangi Siaran"
              className="p-1.5 rounded-lg bg-[#1e2530] hover:bg-[#2b3544] text-slate-100 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 font-mono-tabular text-xs">
            {[0.85, 1, 1.2].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setPresenterState({ speechRate: r })}
                className={`px-2 py-1 rounded cursor-pointer ${
                  presenter.speechRate === r
                    ? "bg-[#f4f6f8] text-[#141920] font-bold"
                    : "bg-[#1e2530] text-slate-200 hover:bg-[#2b3544]"
                }`}
              >
                {r}x
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
