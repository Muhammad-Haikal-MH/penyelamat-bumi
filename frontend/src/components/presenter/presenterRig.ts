import * as THREE from "three";
import type { PresenterMood } from "@/lib/presenterScene";

export interface RigInput {
  speaking: boolean;
  level: number;
  centroidHz: number | null;
  highRatio: number;
  mood: PresenterMood;
  glance: number;
  reducedMotion: boolean;
}

interface MoodPose {
  smile: number;
  browInnerUp: number;
  browDown: number;
  browOuterUp: number;
  frown: number;
  squint: number;
  eyeWide: number;
  press: number;
  posture: number;
  energy: number;
}

const MOODS: Record<PresenterMood, MoodPose> = {
  calm: { smile: 0.32, browInnerUp: 0.05, browDown: 0, browOuterUp: 0.06, frown: 0, squint: 0.05, eyeWide: 0, press: 0, posture: 0, energy: 1 },
  attentive: { smile: 0.1, browInnerUp: 0.14, browDown: 0.02, browOuterUp: 0.1, frown: 0, squint: 0.02, eyeWide: 0.04, press: 0.02, posture: 0.012, energy: 0.9 },
  serious: { smile: 0, browInnerUp: 0.1, browDown: 0.26, browOuterUp: 0, frown: 0.06, squint: 0.1, eyeWide: 0, press: 0.08, posture: 0.03, energy: 0.75 },
  concerned: { smile: 0, browInnerUp: 0.55, browDown: 0.1, browOuterUp: 0, frown: 0.24, squint: 0.04, eyeWide: 0.1, press: 0.04, posture: 0.045, energy: 0.65 },
};

const FINGERS = ["Index", "Middle", "Ring", "Pinky"] as const;
// Relaxed hand: bend of each joint toward the palm (radians at curl = 1).
const FINGER_CURL: Record<(typeof FINGERS)[number], [number, number, number]> = {
  Index: [0.35, 0.45, 0.25],
  Middle: [0.42, 0.5, 0.28],
  Ring: [0.5, 0.55, 0.3],
  Pinky: [0.58, 0.6, 0.32],
};

class Spring {
  x = 0;
  v = 0;
  constructor(private k: number, private z: number) {}
  step(target: number, dt: number): number {
    const steps = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / steps;
    const damping = 2 * this.z * Math.sqrt(this.k);
    for (let i = 0; i < steps; i++) {
      this.v += (this.k * (target - this.x) - damping * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

function drift(t: number, seed: number): number {
  return 0.55 * Math.sin(t * 0.61 + seed * 7.1) + 0.3 * Math.sin(t * 1.37 + seed * 3.3) + 0.15 * Math.sin(t * 2.91 + seed * 1.7);
}

function bell(x: number, center: number, width: number): number {
  const d = (x - center) / width;
  return Math.exp(-d * d);
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

class Channel {
  value = 0;
  target = 0;
  constructor(public speed: number) {}
  step(dt: number) {
    this.value += (this.target - this.value) * (1 - Math.exp(-this.speed * dt));
  }
}

export class PresenterRig {
  private bones = new Map<string, THREE.Object3D>();
  private rest = new Map<string, THREE.Quaternion>();
  private morphs = new Map<string, { influences: number[]; index: number }[]>();
  private channels = new Map<string, Channel>();
  private springs = new Map<string, Spring>();
  private tmpQ = new THREE.Quaternion();
  private tmpE = new THREE.Euler();

  private lastT = 0;
  private nextBlink = 1.2;
  private blinkStart = -1;
  private doubleBlink = false;
  private nextSaccade = 0.6;
  private gaze = { x: 0, y: 0 };
  private avgLevel = 0;
  private silence = 1;
  private lastEmphasis = -10;
  private lastPhrase = -10;
  private smoothGlance = 0;
  private phrase = { yaw: 0, roll: 0, pitch: 0, torso: 0, browL: 0, browR: 0, smile: 0 };
  private phraseCount = 0;
  private wasSpeaking = false;
  private nextReadDown = 5;
  private readDownStart = -10;
  private weightTarget = 0;
  private nextWeight = 4;

  constructor(root: THREE.Object3D) {
    const exact = new Set(["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "LeftShoulder", "RightShoulder", "LeftArm", "RightArm",
      "LeftForeArm", "RightForeArm", "LeftHand", "RightHand", "LeftEye", "RightEye"]);
    const finger = /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)[1-3]$/;
    root.traverse((obj) => {
      if ((exact.has(obj.name) || finger.test(obj.name)) && !this.bones.has(obj.name)) {
        this.bones.set(obj.name, obj);
        this.rest.set(obj.name, obj.quaternion.clone());
      }
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
          const list = this.morphs.get(name) ?? [];
          list.push({ influences: mesh.morphTargetInfluences as number[], index });
          this.morphs.set(name, list);
        }
      }
    });
  }

  private channel(name: string, speed: number): Channel {
    let c = this.channels.get(name);
    if (!c) {
      c = new Channel(speed);
      this.channels.set(name, c);
    }
    return c;
  }

  private set(name: string, target: number, speed = 10) {
    this.channel(name, speed).target = Math.max(0, Math.min(1, target));
  }

  private spring(key: string, target: number, dt: number, k = 38, z = 0.72): number {
    let s = this.springs.get(key);
    if (!s) {
      s = new Spring(k, Math.max(z, 0.9));
      this.springs.set(key, s);
    }
    return s.step(target, dt);
  }

  private rotate(name: string, x: number, y: number, z: number) {
    const bone = this.bones.get(name);
    const rest = this.rest.get(name);
    if (!bone || !rest) return;
    this.tmpE.set(x, y, z, "XYZ");
    this.tmpQ.setFromEuler(this.tmpE);
    bone.quaternion.copy(rest).multiply(this.tmpQ);
  }

  private newPhrase(t: number, energy: number) {
    this.phraseCount++;
    this.lastPhrase = t;
    this.phrase = {
      yaw: rand(-0.035, 0.035) * energy,
      roll: rand(-0.02, 0.02) * energy,
      pitch: rand(-0.012, 0.015),
      torso: rand(-0.015, 0.015) * energy,
      browL: rand(-0.03, 0.06),
      browR: rand(-0.03, 0.06),
      smile: rand(-0.03, 0.05),
    };
  }

  update(t: number, input: RigInput) {
    const dt = Math.min(0.05, Math.max(0.001, t - this.lastT));
    this.lastT = t;
    const calm = input.reducedMotion ? 0.25 : 1;
    const speaking = input.speaking;
    const mood = MOODS[input.mood];
    const energy = mood.energy * calm;
    const level = speaking ? input.level : 0;

    if (speaking && !this.wasSpeaking) {
      this.nextReadDown = t + rand(7, 11);
      this.phraseCount = 0;
    }
    this.wasSpeaking = speaking;

    // Speech rhythm: a new phrase after a pause, emphasis on level surges.
    this.avgLevel += (level - this.avgLevel) * Math.min(1, dt * 2.2);
    if (level > 0.1) {
      if (speaking && this.silence > 0.2 && t - this.lastPhrase > 0.5) {
        this.newPhrase(t, energy);
        this.lastEmphasis = t - 0.05;
      }
      this.silence = 0;
    } else {
      this.silence += dt;
    }
    if (speaking && level - this.avgLevel > 0.16 && t - this.lastEmphasis > 0.42) {
      this.lastEmphasis = t;
    }
    const sinceEmphasis = t - this.lastEmphasis;
    const emphasis = Math.exp(-sinceEmphasis * 4);
    const nod = Math.exp(-sinceEmphasis * 4.5) * Math.sin(sinceEmphasis * 12);
    this.smoothGlance += (input.glance - this.smoothGlance) * Math.min(1, dt * 3);

    // Now and then glance down at the desk, like a presenter checking notes.
    let readDown = 0;
    if (speaking && t >= this.nextReadDown) {
      this.readDownStart = t;
      this.nextReadDown = t + rand(10, 16);
      if (this.blinkStart < 0) this.nextBlink = t + 0.05;
    }
    const readAge = t - this.readDownStart;
    if (readAge >= 0 && readAge < 1.0) readDown = Math.sin(Math.PI * readAge) ** 0.8;

    // Mouth from the audio spectrum.
    const hz = input.centroidHz;
    let aa = 0, oo = 0, uu = 0, ee = 0, ii = 0, ss = 0;
    if (speaking && level > 0.04) {
      if (hz !== null && hz > 0) {
        aa = level * bell(hz, 1200, 650);
        oo = level * bell(hz, 700, 330);
        uu = level * bell(hz, 480, 220) * 0.9;
        ee = level * bell(hz, 2000, 600);
        ii = level * bell(hz, 2700, 650) * 0.75;
        ss = input.highRatio > 0.38 ? Math.min(1, (input.highRatio - 0.3) * 2.2) * level : 0;
      } else {
        aa = level * 0.7;
        oo = level * 0.25 * (0.5 + 0.5 * Math.sin(t * 7));
        ee = level * 0.2 * (0.5 + 0.5 * Math.cos(t * 9));
      }
    }
    const mouthEnergy = Math.min(1, level);
    this.set("jawOpen", mouthEnergy * 0.62 * (1 - ss * 0.6), 30);
    this.set("mouthOpen", mouthEnergy * 0.25, 26);
    this.set("viseme_aa", aa * 0.8, 26);
    this.set("viseme_O", oo * 0.85, 24);
    this.set("viseme_U", uu * 0.8, 24);
    this.set("viseme_E", ee * 0.75, 24);
    this.set("viseme_I", ii * 0.7, 24);
    this.set("viseme_SS", ss * 0.8, 28);
    this.set("mouthFunnel", (oo + uu) * 0.3, 20);
    this.set("mouthPucker", uu * 0.28, 20);
    this.set("viseme_sil", speaking && level < 0.05 ? 0.5 : 0, 14);
    this.set("mouthClose", speaking && level < 0.04 ? 0.18 : 0, 14);

    // Face: mood, a friendlier opening, asymmetry that changes with every phrase.
    const greeting = speaking && this.phraseCount <= 1 ? 0.22 : 0;
    const talkDamp = 1 - Math.min(0.55, mouthEnergy * 0.65);
    const friendly = input.mood === "calm" || input.mood === "attentive" ? 1 : 0.3;
    const smile = Math.max(0, mood.smile + this.phrase.smile + greeting * friendly + (speaking ? 0 : 0.05));
    this.set("mouthSmileLeft", smile * talkDamp * (1 + this.phrase.smile), 3.5);
    this.set("mouthSmileRight", smile * talkDamp * (1 - this.phrase.smile), 3.5);
    this.set("mouthFrownLeft", mood.frown, 4);
    this.set("mouthFrownRight", mood.frown, 4);
    this.set("mouthPressLeft", mood.press * (1 - mouthEnergy), 4);
    this.set("mouthPressRight", mood.press * (1 - mouthEnergy), 4);
    this.set("browInnerUp", mood.browInnerUp + emphasis * 0.1 + level * 0.06, 8);
    this.set("browDownLeft", mood.browDown * (1 - emphasis * 0.5), 6);
    this.set("browDownRight", mood.browDown * (1 - emphasis * 0.5), 6);
    this.set("browOuterUpLeft", mood.browOuterUp + emphasis * 0.2 + Math.max(0, this.phrase.browL), 9);
    this.set("browOuterUpRight", mood.browOuterUp + emphasis * 0.2 + Math.max(0, this.phrase.browR), 9);
    this.set("eyeSquintLeft", mood.squint + smile * 0.25, 5);
    this.set("eyeSquintRight", mood.squint + smile * 0.25, 5);
    this.set("eyeWideLeft", mood.eyeWide + emphasis * 0.06, 8);
    this.set("eyeWideRight", mood.eyeWide + emphasis * 0.06, 8);
    this.set("cheekSquintLeft", smile * 0.35, 4);
    this.set("cheekSquintRight", smile * 0.35, 4);
    this.set("eyesLookDown", readDown * 0.35, 10);

    // Blinking: irregular, sometimes doubled.
    if (this.blinkStart < 0 && t >= this.nextBlink) {
      this.blinkStart = t;
      this.doubleBlink = Math.random() < 0.16;
    }
    let blink = 0;
    if (this.blinkStart >= 0) {
      const p = (t - this.blinkStart) / 0.17;
      if (p >= 1) {
        this.blinkStart = -1;
        this.nextBlink = t + (this.doubleBlink ? 0.18 : 2.2 + Math.random() * 3.2);
        this.doubleBlink = false;
      } else {
        blink = p < 0.4 ? p / 0.4 : 1 - (p - 0.4) / 0.6;
      }
    }
    const blinkL = this.channel("eyeBlinkLeft", 1000);
    const blinkR = this.channel("eyeBlinkRight", 1000);
    for (const channel of this.channels.values()) channel.step(dt);
    blinkL.value = blinkR.value = blink;
    for (const [name, channel] of this.channels) {
      const targets = this.morphs.get(name);
      if (!targets) continue;
      for (const m of targets) m.influences[m.index] = channel.value;
    }

    // Eyes lead the head: saccades, a look toward the graphic, a downward glance.
    if (t >= this.nextSaccade) {
      this.nextSaccade = t + 0.6 + Math.random() * 1.7;
      const wander = speaking ? 0.025 : 0.015;
      this.gaze.x = (Math.random() - 0.5) * 2 * wander;
      this.gaze.y = (Math.random() - 0.5) * 2 * wander * 0.7;
    }
    const eyeYaw = this.spring("eyeX", this.gaze.x - this.smoothGlance * 0.16, dt, 90, 1);
    const eyePitch = this.spring("eyeY", this.gaze.y + readDown * 0.1, dt, 90, 1);
    this.rotate("LeftEye", eyePitch, eyeYaw, 0);
    this.rotate("RightEye", eyePitch, eyeYaw, 0);

    // Head and neck: sprung motion with a new posture each phrase, nods, glances.
    const live = (speaking ? 1 : 0.45) * energy;
    const yawT = (this.phrase.yaw + drift(t, 1) * 0.03) * live - this.smoothGlance * 0.14 * calm;
    const pitchT = (this.phrase.pitch + drift(t, 2) * 0.016 + mood.posture * 0.3 + level * 0.012) * live + 0.05 * nod * energy + readDown * 0.1 * calm;
    const rollT = (this.phrase.roll + drift(t, 3) * 0.018) * live + this.smoothGlance * 0.02 * calm;
    const yaw = this.spring("headYaw", yawT, dt, 34, 0.7);
    const pitch = this.spring("headPitch", pitchT, dt, 40, 0.62);
    const roll = this.spring("headRoll", rollT, dt, 30, 0.7);
    this.rotate("Head", pitch * 0.62, yaw * 0.6, roll * 0.6);
    this.rotate("Neck", pitch * 0.38, yaw * 0.4, roll * 0.4);

    // Torso: breathing, weight shifts, a lean that follows the seriousness and the speech.
    if (t >= this.nextWeight) {
      this.nextWeight = t + rand(4.5, 9);
      this.weightTarget = rand(-0.008, 0.008) * calm;
    }
    const weight = this.spring("weight", this.weightTarget, dt, 6, 0.9);
    const breath = Math.sin(t * 2 * Math.PI * 0.27);
    const leanT = (mood.posture * 0.6 + emphasis * 0.008 + level * 0.005) * calm;
    const lean = this.spring("lean", leanT, dt, 20, 0.75);
    const twist = this.spring("twist", (this.phrase.torso + drift(t, 4) * 0.01) * live, dt, 16, 0.75);
    const shrug = this.spring("shrug", emphasis * 0.012 * calm, dt, 70, 0.55);
    this.rotate("Hips", 0, 0, weight * 0.8);
    this.rotate("Spine", 0.003 * breath, twist * 0.2, -weight * 0.3);
    this.rotate("Spine1", 0.005 * breath + lean * 0.35, twist * 0.3, -weight * 0.3);
    this.rotate("Spine2", 0.008 * breath + lean * 0.4, twist * 0.5, -weight * 0.2);
    this.rotate("LeftShoulder", 0, 0, 0.005 * breath + shrug + weight * 0.4);
    this.rotate("RightShoulder", 0, 0, -0.005 * breath - shrug + weight * 0.4);

    const explain = this.spring("explain", speaking && !input.reducedMotion ? input.glance : 0, dt, 32, 1);
    this.applyArms(dt, t, explain, energy);
  }

  private applyArms(dt: number, t: number, explain: number, energy: number) {

    const sides: ["Right" | "Left", 1 | -1][] = [["Right", 1], ["Left", -1]];
    for (const [name, side] of sides) {
      const e = name === "Right" ? explain : 0;
      const n = drift(t, side === 1 ? 5 : 6) * 0.012 * energy;
      const m = drift(t, side === 1 ? 7 : 8) * 0.012 * energy;
      const armX = this.spring(`${name}ArmX`, 0.05 + 0.25 * e + n, dt, 26, 1);
      const armZ = this.spring(`${name}ArmZ`, (1.0 - 0.8 * e + m) * side, dt, 26, 1);
      const foreX = this.spring(`${name}ForeX`, 0.25 - 1.75 * e + n, dt, 26, 1);
      const handX = this.spring(`${name}HandX`, -0.05 - 0.1 * e + n * 0.5, dt, 24, 1);
      this.rotate(`${name}Arm`, armX, 0, armZ);
      this.rotate(`${name}ForeArm`, foreX, 0, 0);
      this.rotate(`${name}Hand`, handX, 0, side * m * 0.8);

      const curl = this.spring(`${name}Curl`, 0.85 - 0.72 * e + drift(t, side === 1 ? 9 : 10) * 0.04, dt, 18, 1);
      for (const finger of FINGERS) {
        const joints = FINGER_CURL[finger];
        for (let j = 0; j < 3; j++) this.rotate(`${name}Hand${finger}${j + 1}`, joints[j] * curl, 0, 0);
      }
      this.rotate(`${name}HandThumb1`, 0.1 * curl, 0, side * 0.12 * curl);
      this.rotate(`${name}HandThumb2`, 0.18 * curl, 0, 0);
      this.rotate(`${name}HandThumb3`, 0.15 * curl, 0, 0);
    }
  }
}
