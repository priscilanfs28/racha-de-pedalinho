import "./style.css";
import * as THREE from "three";
import gsap from "gsap";
import { createNoise2D } from "simplex-noise";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  BloomEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  VignetteEffect,
} from "postprocessing";

const canvas = document.querySelector("#game-canvas");
const lobby = document.querySelector("#lobby");
const finish = document.querySelector("#finish");
const hud = document.querySelector("#hud");
const toast = document.querySelector("#toast");
const rivalSlotsEl = document.querySelector("#rival-slots");
const playerNameEl = document.querySelector("#player-name");
const youLabel = document.querySelector("#you-label");
const addRivalBtn = document.querySelector("#add-rival");
const addBotBtn = document.querySelector("#add-bot");
const copyInviteBtn = document.querySelector("#copy-invite");
const startBtn = document.querySelector("#start-game");
const restartBtn = document.querySelector("#restart-game");
const backToLobbyBtn = document.querySelector("#back-to-lobby");
const soundToggle = document.querySelector("#sound-toggle");
const pauseBtn = document.querySelector("#pause-btn");
const lapReadout = document.querySelector("#lap-readout");
const rankReadout = document.querySelector("#rank-readout");
const boostBar = document.querySelector("#boost-bar");
const staminaBar = document.querySelector("#stamina-bar");
const comboReadout = document.querySelector("#combo-readout");
const podiumEl = document.querySelector("#podium");
const finishTitle = document.querySelector("#finish-title");
const finishKicker = document.querySelector("#finish-kicker");

const RACE_LENGTH = 210;
const START_Z = 96;
const FINISH_Z = START_Z - RACE_LENGTH;
const ENDLESS_WORLD_LENGTH = 60000;
const ENDLESS_WORLD_CENTER_Z = START_Z + 42 - ENDLESS_WORLD_LENGTH / 2;
const LAKE_HALF_WIDTH = 18.4;
const PLAY_HALF_WIDTH = 13.6;
const LANE_X = [-9, -3, 3, 9];
const MAX_RACERS = 3;
const MAX_PARTICIPANTS = MAX_RACERS - 1;
const COURSE_ITEM_COUNT = 24;
const LANE_MARKER_COUNT = 48;
const LANE_MARKER_SPACING = 17.5;
const ENDLESS_RECYCLE_DISTANCE = 260;
const TAU = Math.PI * 2;
const PLAYER_COLORS = [0xff5fa2, 0x32d79a, 0xffc43e, 0x8a73ff];
const RIVAL_NAMES = ["Bia Splash", "Tutu Turbo", "Nina Onda", "Léo Marola", "Mika Veloz", "Gigi Brisa"];

let lobbyParticipants = [];
let gameState = "lobby";
let paused = false;
let soundOn = true;
let raceTime = 0;
let lastFrame = performance.now();
let toastTimer = 0;
let cameraShake = 0;
let finishCelebrated = false;
let finishCountdown = 0;
let racers = [];
let collectibles = [];
let player = null;
let waterMesh = null;
let laneMarkerGroup = null;
let goose = null;
let finishBanner = null;
let finishRibbon = null;
let distanceTraveled = 0;
let highScore = 0;
let scorePopups = [];
let decorItems = [];

const input = {
  left: false,
  right: false,
  pedal: false,
  boost: false,
};
const localInputs = [
  input,
  { left: false, right: false, pedal: false, boost: false },
  { left: false, right: false, pedal: false, boost: false },
];

const noise2D = createNoise2D();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x86dfee);
scene.fog = new THREE.Fog(0x86dfee, 92, 280);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 360);
camera.position.set(0, 24, 126);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  stencil: false,
  depth: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.86;

const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.05).texture;
scene.environmentIntensity = 0.86;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const depthOfField = new DepthOfFieldEffect(camera, {
  focusDistance: 0.026,
  focalLength: 0.018,
  bokehScale: 0.42,
});
const bloom = new BloomEffect({
  intensity: 0.42,
  luminanceThreshold: 0.82,
  luminanceSmoothing: 0.22,
  mipmapBlur: true,
});
const vignette = new VignetteEffect({ eskil: false, offset: 0.24, darkness: 0.34 });
composer.addPass(new EffectPass(camera, new SMAAEffect(), bloom, depthOfField, vignette));

const sun = new THREE.DirectionalLight(0xffffff, 1.72);
sun.position.set(-28, 50, 42);
sun.castShadow = true;
sun.shadow.mapSize.set(1536, 1536);
sun.shadow.camera.left = -72;
sun.shadow.camera.right = 72;
sun.shadow.camera.top = 90;
sun.shadow.camera.bottom = -220;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xd8fbff, 0x66bd80, 1.18));

const materials = {
  grass: new THREE.MeshPhysicalMaterial({ color: 0x5fd38a, roughness: 0.72, sheen: 0.25, sheenRoughness: 0.9 }),
  grassDark: new THREE.MeshPhysicalMaterial({ color: 0x35a96c, roughness: 0.82, sheen: 0.2 }),
  sand: new THREE.MeshPhysicalMaterial({ color: 0xffdc7a, roughness: 0.64, clearcoat: 0.08 }),
  dock: new THREE.MeshPhysicalMaterial({ color: 0xc7844f, roughness: 0.58, clearcoat: 0.16 }),
  dockDark: new THREE.MeshPhysicalMaterial({ color: 0x8f5533, roughness: 0.68, clearcoat: 0.1 }),
  buoyRed: new THREE.MeshPhysicalMaterial({ color: 0xff4773, roughness: 0.28, clearcoat: 0.78, clearcoatRoughness: 0.16 }),
  buoyWhite: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.24, clearcoat: 0.72, clearcoatRoughness: 0.18 }),
  laneGlow: new THREE.MeshBasicMaterial({ color: 0xd9ffff, transparent: true, opacity: 0.16 }),
  shell: new THREE.MeshPhysicalMaterial({
    color: 0xfff1a8,
    emissive: 0xffb931,
    emissiveIntensity: 0.34,
    roughness: 0.18,
    clearcoat: 0.62,
    clearcoatRoughness: 0.12,
  }),
  star: new THREE.MeshPhysicalMaterial({
    color: 0xff79b4,
    emissive: 0xff2f8e,
    emissiveIntensity: 0.55,
    roughness: 0.16,
    clearcoat: 0.8,
    clearcoatRoughness: 0.1,
    iridescence: 0.45,
  }),
  current: new THREE.MeshBasicMaterial({
    color: 0xbaffff,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
  weed: new THREE.MeshPhysicalMaterial({
    color: 0x2f9b55,
    roughness: 0.78,
    clearcoat: 0.08,
  }),
  weedLight: new THREE.MeshPhysicalMaterial({
    color: 0x74e487,
    roughness: 0.72,
    clearcoat: 0.12,
  }),
  log: new THREE.MeshPhysicalMaterial({
    color: 0x8f5533,
    roughness: 0.74,
    clearcoat: 0.1,
  }),
  foam: new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  }),
  flag: new THREE.MeshPhysicalMaterial({
    color: 0xff4773,
    emissive: 0xff174f,
    emissiveIntensity: 0.35,
    roughness: 0.48,
    side: THREE.DoubleSide,
  }),
  finish: new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    emissive: 0xfff0b3,
    emissiveIntensity: 0.22,
    roughness: 0.26,
    clearcoat: 0.56,
    clearcoatRoughness: 0.14,
  }),
};

const waterMaterial = new THREE.ShaderMaterial({
  uniforms: {
    time: { value: 0 },
    colorA: { value: new THREE.Color(0x19abc9) },
    colorB: { value: new THREE.Color(0x73e2eb) },
  },
  vertexShader: `
    varying vec2 vUv;
    varying float vWave;
    uniform float time;
    void main() {
      vUv = uv;
      vec3 p = position;
      float longWave = sin(p.z * 0.095 + time * 2.0) * 0.18;
      float crossWave = cos(p.x * 0.42 - time * 2.8) * 0.09;
      float sparkle = sin((p.x + p.z) * 0.26 + time * 4.2) * 0.045;
      p.y += longWave + crossWave + sparkle;
      vWave = longWave + crossWave;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `,
  fragmentShader: `
    varying vec2 vUv;
    varying float vWave;
    uniform vec3 colorA;
    uniform vec3 colorB;
    uniform float time;
    void main() {
      float stripes = 0.5 + 0.5 * sin(vUv.y * 130.0 + time * 4.0);
      float laneSpark = smoothstep(0.985, 1.0, stripes) * 0.12;
      vec3 color = mix(colorA, colorB, 0.36 + vWave * 0.82 + laneSpark);
      gl_FragColor = vec4(color, 1.0);
    }
  `,
});

class SoundBus {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicTimer = null;
    this.step = 0;
    this.pedalTimer = 0;
  }

  async init() {
    if (!soundOn) return;
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.18;
      this.master.connect(this.ctx.destination);
      this.startMusic();
      this.startWaterBed();
    }
    if (this.ctx.state === "suspended") await this.ctx.resume();
  }

  tone(freq, duration = 0.12, type = "sine", volume = 0.5, slide = 1) {
    if (!soundOn || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(36, freq * slide), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  noise(duration = 0.25, volume = 0.35, filter = 900) {
    if (!soundOn || !this.ctx) return;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * duration, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    const biquad = this.ctx.createBiquadFilter();
    biquad.type = "lowpass";
    biquad.frequency.value = filter;
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(biquad).connect(gain).connect(this.master);
    source.start(this.ctx.currentTime);
  }

  startWaterBed() {
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * 0.16;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0.032;
    filter.type = "lowpass";
    filter.frequency.value = 580;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
  }

  startMusic() {
    const notes = [587, 740, 880, 740, 659, 784, 988, 1175];
    this.musicTimer = window.setInterval(() => {
      if (gameState !== "racing" || paused || !this.ctx || !soundOn) return;
      const freq = notes[this.step % notes.length];
      this.tone(freq, 0.14, "triangle", 0.11, 1.006);
      if (this.step % 4 === 0) this.tone(freq / 2, 0.22, "sine", 0.08, 0.99);
      this.step += 1;
    }, 285);
  }

  pedal(power) {
    const now = performance.now();
    if (now - this.pedalTimer < 130) return;
    this.pedalTimer = now;
    this.tone(128 + power * 70, 0.055, "square", 0.055 + power * 0.04, 0.72);
  }

  coin() {
    this.tone(880, 0.07, "triangle", 0.34, 1.28);
    window.setTimeout(() => this.tone(1320, 0.08, "triangle", 0.25, 1.08), 50);
  }

  boost() {
    this.tone(220, 0.2, "sawtooth", 0.26, 2.55);
    this.noise(0.24, 0.2, 1500);
  }

  bump() {
    this.tone(122, 0.16, "square", 0.18, 0.64);
    this.noise(0.12, 0.13, 420);
  }

  finish(win) {
    const melody = win ? [784, 988, 1175, 1568, 1976] : [523, 659, 784, 988];
    melody.forEach((note, i) => window.setTimeout(() => this.tone(note, 0.16, "triangle", 0.38, 1.05), i * 105));
  }
}

const audio = new SoundBus();

function buildWorld() {
  buildLake();
  buildLaneMarkers();
  buildDecor();
  buildCollectibles();
}

function buildLake() {
  waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(42, ENDLESS_WORLD_LENGTH, 72, 720), waterMaterial);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, 0, ENDLESS_WORLD_CENTER_Z);
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  const leftSand = makeBankGeometry(-1, 1.8, materials.sand);
  const rightSand = makeBankGeometry(1, 1.8, materials.sand);
  const leftGrass = makeBankGeometry(-1, 12, materials.grass);
  const rightGrass = makeBankGeometry(1, 12, materials.grass);
  scene.add(leftSand, rightSand, leftGrass, rightGrass);
}

function makeBankGeometry(side, extraWidth, material) {
  const lengthSegments = 900;
  const vertices = [];
  const indices = [];
  const uvs = [];
  for (let i = 0; i <= lengthSegments; i += 1) {
    const t = i / lengthSegments;
    const z = START_Z + 48 - t * ENDLESS_WORLD_LENGTH;
    const shore = side * (LAKE_HALF_WIDTH + noise2D(t * 5, side * 3) * 1.4 + Math.sin(t * TAU * 3) * 0.52);
    const outer = shore + side * extraWidth;
    vertices.push(shore, -0.045, z, outer, -0.08, z);
    uvs.push(0, t, 1, t);
    if (i < lengthSegments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

function buildLaneMarkers() {
  const markerGroup = new THREE.Group();
  const buoyGeo = new THREE.TorusGeometry(0.43, 0.13, 8, 18);
  const pearlGeo = new THREE.SphereGeometry(0.16, 12, 10);
  const laneLineGeo = new THREE.PlaneGeometry(0.22, ENDLESS_WORLD_LENGTH, 1, 1);

  [-12, -6, 0, 6, 12].forEach((x, index) => {
    const line = new THREE.Mesh(laneLineGeo, materials.laneGlow);
    line.rotation.x = -Math.PI / 2;
    line.position.set(x, 0.055, ENDLESS_WORLD_CENTER_Z);
    markerGroup.add(line);

    for (let i = 0; i < LANE_MARKER_COUNT; i += 1) {
      const z = START_Z - 18 - i * LANE_MARKER_SPACING;
      const buoy = new THREE.Mesh(buoyGeo, (i + index) % 2 ? materials.buoyWhite : materials.buoyRed);
      buoy.position.set(x, 0.27 + Math.sin(i) * 0.04, z);
      buoy.rotation.x = Math.PI / 2;
      buoy.castShadow = true;
      buoy.userData.float = Math.random() * TAU;
      buoy.userData.endlessMarker = true;
      markerGroup.add(buoy);

      if (i % 3 === 0) {
        const pearl = new THREE.Mesh(pearlGeo, materials.laneGlow);
        pearl.position.set(x + 0.75, 0.18, z + 3.5);
        pearl.userData.endlessMarker = true;
        markerGroup.add(pearl);
      }
    }
  });

  markerGroup.userData.animated = true;
  laneMarkerGroup = markerGroup;
  scene.add(markerGroup);
}

function buildFinishLine() {
  const finishGroup = new THREE.Group();
  finishGroup.position.z = FINISH_Z;

  const poleGeo = new THREE.CylinderGeometry(0.22, 0.28, 8, 16);
  [-PLAY_HALF_WIDTH - 1.7, PLAY_HALF_WIDTH + 1.7].forEach((x) => {
    const pole = new THREE.Mesh(poleGeo, materials.finish);
    pole.position.set(x, 4, 0);
    pole.castShadow = true;
    finishGroup.add(pole);
  });

  const arch = new THREE.Mesh(new THREE.BoxGeometry(PLAY_HALF_WIDTH * 2 + 4.8, 0.7, 0.62), materials.finish);
  arch.position.set(0, 8.1, 0);
  arch.castShadow = true;
  finishGroup.add(arch);

  const checkerMats = [
    new THREE.MeshPhysicalMaterial({ color: 0x11354d, roughness: 0.28, clearcoat: 0.4 }),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.24, clearcoat: 0.5 }),
  ];
  for (let i = 0; i < 18; i += 1) {
    const tile = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 1.4), checkerMats[i % 2]);
    tile.position.set(-12.6 + i * 1.48, 0.12, 0);
    tile.castShadow = true;
    finishGroup.add(tile);
  }

  finishBanner = makeTextSprite("RECORDE", 0x12324a, 0xffffff);
  finishBanner.scale.set(8.8, 2.2, 1);
  finishBanner.position.set(0, 8.72, -0.38);
  finishGroup.add(finishBanner);

  finishRibbon = new THREE.Mesh(new THREE.PlaneGeometry(PLAY_HALF_WIDTH * 2.1, 1.6, 16, 1), materials.flag);
  finishRibbon.rotation.x = -Math.PI / 2;
  finishRibbon.position.set(0, 0.18, 0.4);
  finishGroup.add(finishRibbon);

  const dock = new THREE.Mesh(new THREE.BoxGeometry(8, 0.44, 16), materials.dock);
  dock.position.set(PLAY_HALF_WIDTH + 7.2, 0.22, -1.5);
  dock.castShadow = true;
  dock.receiveShadow = true;
  finishGroup.add(dock);
  for (let i = 0; i < 6; i += 1) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.08, 0.16), materials.dockDark);
    board.position.set(PLAY_HALF_WIDTH + 7.2, 0.48, -8 + i * 2.5);
    finishGroup.add(board);
  }

  goose = createGoose();
  goose.position.set(-PLAY_HALF_WIDTH - 4.2, 0.62, -3.2);
  goose.rotation.y = 0.72;
  goose.scale.setScalar(1.5);
  finishGroup.add(goose);

  scene.add(finishGroup);
  gsap.to(finishBanner.scale, { x: 9.35, y: 2.35, repeat: -1, yoyo: true, duration: 1.25, ease: "sine.inOut" });
  gsap.to(goose.userData.flag.rotation, { z: -0.32, repeat: -1, yoyo: true, duration: 0.45, ease: "sine.inOut" });
}

function createGoose() {
  const group = new THREE.Group();
  const white = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.38, clearcoat: 0.28, sheen: 0.36 });
  const feather = new THREE.MeshPhysicalMaterial({ color: 0xf7fbff, roughness: 0.46, clearcoat: 0.18, sheen: 0.5 });
  const shadowFeather = new THREE.MeshPhysicalMaterial({ color: 0xe8f0f3, roughness: 0.52, clearcoat: 0.12, sheen: 0.42 });
  const beak = new THREE.MeshPhysicalMaterial({ color: 0xffa126, roughness: 0.32, clearcoat: 0.48 });
  const dark = new THREE.MeshPhysicalMaterial({ color: 0x11354d, roughness: 0.3, clearcoat: 0.32 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.92, 34, 22), white);
  body.scale.set(1.08, 0.8, 1.72);
  body.position.set(0, 0.9, 0.12);
  body.castShadow = true;
  group.add(body);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.66, 28, 18), white);
  chest.scale.set(1, 1.06, 0.82);
  chest.position.set(0, 1.02, -0.98);
  chest.castShadow = true;
  group.add(chest);

  const hip = new THREE.Mesh(new THREE.SphereGeometry(0.66, 26, 16), feather);
  hip.scale.set(1.08, 0.72, 1.18);
  hip.position.set(0, 0.92, 0.98);
  hip.castShadow = true;
  group.add(hip);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.6, 22, 14), shadowFeather);
  belly.scale.set(1.18, 0.28, 1.18);
  belly.position.set(0, 0.5, -0.18);
  belly.castShadow = true;
  group.add(belly);

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 1.28, -0.9),
    new THREE.Vector3(-0.36, 1.72, -1.2),
    new THREE.Vector3(-0.46, 2.18, -1.0),
    new THREE.Vector3(-0.32, 2.58, -1.2),
    new THREE.Vector3(-0.08, 2.78, -1.48),
  ]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 38, 0.15, 16, false), white);
  neck.castShadow = true;
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 28, 18), white);
  head.position.set(-0.05, 2.77, -1.62);
  head.scale.set(1.04, 0.9, 1.28);
  head.castShadow = true;
  group.add(head);

  const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), feather);
  cheek.position.set(-0.05, 2.66, -1.86);
  cheek.scale.set(1.15, 0.72, 0.58);
  cheek.castShadow = true;
  group.add(cheek);

  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), white);
  crown.position.set(-0.05, 2.98, -1.56);
  crown.scale.set(1.18, 0.55, 0.86);
  crown.castShadow = true;
  group.add(crown);

  const bill = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.34, 5, 10), beak);
  bill.rotation.x = Math.PI / 2;
  bill.scale.set(2.25, 0.58, 0.92);
  bill.position.set(-0.05, 2.65, -2.08);
  bill.castShadow = true;
  group.add(bill);

  const billTip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), beak);
  billTip.scale.set(1.95, 0.48, 0.78);
  billTip.position.set(-0.05, 2.65, -2.31);
  billTip.castShadow = true;
  group.add(billTip);

  [-0.2, 0.1].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), dark);
    eye.position.set(x, 2.86, -1.88);
    group.add(eye);
  });

  [-1, 1].forEach((side) => {
    const wing = createWingMesh(feather);
    wing.position.set(side * 0.68, 0.98, 0.1);
    wing.rotation.set(-0.12, side * 0.06, side * -0.54);
    wing.scale.set(side * 1.08, 1.22, 1);
    wing.castShadow = true;
    group.add(wing);
  });

  [-0.34, 0, 0.34].forEach((x, i) => {
    const tail = createTailFeatherMesh(feather);
    tail.position.set(x, 1.12 + i * 0.03, 1.56);
    tail.rotation.set(-0.72, x * 0.34, x * -0.45);
    tail.scale.set(0.72, 0.88 - Math.abs(x) * 0.3, 0.8);
    tail.castShadow = true;
    group.add(tail);
  });

  [-0.36, 0.36].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.34, 8), beak);
    leg.position.set(x, 0.25, 0.18);
    leg.castShadow = true;
    group.add(leg);

    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.42, 5, 10), beak);
    foot.position.set(x, 0.08, -0.05);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1.4, 0.42, 1);
    foot.castShadow = true;
    group.add(foot);
  });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.2, 8), dark);
  pole.position.set(0.48, 1.72, -0.86);
  pole.rotation.z = -0.2;
  pole.castShadow = true;
  group.add(pole);

  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.52, 4, 2), materials.flag);
  flag.position.set(0.72, 2.48, -0.96);
  flag.rotation.y = -0.18;
  flag.castShadow = true;
  group.add(flag);
  group.userData.flag = flag;

  gsap.to(group.position, { y: 0.72, duration: 0.82, repeat: -1, yoyo: true, ease: "sine.inOut" });
  return group;
}

function createWingMesh(material) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.1, 0.48);
  shape.bezierCurveTo(0.42, 0.62, 1.2, 0.34, 1.36, -0.26);
  shape.bezierCurveTo(1.08, -0.18, 0.92, -0.44, 0.68, -0.52);
  shape.bezierCurveTo(0.48, -0.32, 0.32, -0.62, 0.08, -0.58);
  shape.bezierCurveTo(0.0, -0.22, -0.18, 0.06, -0.1, 0.48);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelSize: 0.035,
    bevelThickness: 0.035,
    bevelSegments: 3,
  });
  geometry.center();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.set(0.86, 1.16, 1);
  return mesh;
}

function createTailFeatherMesh(material) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.48);
  shape.bezierCurveTo(0.22, 0.22, 0.2, -0.28, 0, -0.58);
  shape.bezierCurveTo(-0.2, -0.28, -0.22, 0.22, 0, 0.48);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSize: 0.025,
    bevelThickness: 0.025,
    bevelSegments: 2,
  });
  geometry.center();
  return new THREE.Mesh(geometry, material);
}

function createPedalBoatWingPanel(material) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.48, 0.28);
  shape.bezierCurveTo(0.16, 0.56, 0.98, 0.28, 1.12, -0.2);
  shape.bezierCurveTo(0.72, -0.1, 0.58, -0.42, 0.26, -0.48);
  shape.bezierCurveTo(0.06, -0.26, -0.28, -0.1, -0.48, 0.28);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSize: 0.025,
    bevelThickness: 0.025,
    bevelSegments: 2,
  });
  geometry.center();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.set(0.78, 0.78, 1);
  return mesh;
}

function createBoatHullGeometry() {
  const sections = [
    { z: -1.72, half: 0.12, y: 0.18, deck: 0.38, keel: -0.22 },
    { z: -1.36, half: 0.46, y: 0.24, deck: 0.48, keel: -0.26 },
    { z: -0.72, half: 0.82, y: 0.28, deck: 0.5, keel: -0.3 },
    { z: 0.18, half: 0.92, y: 0.28, deck: 0.48, keel: -0.28 },
    { z: 0.96, half: 0.74, y: 0.25, deck: 0.42, keel: -0.24 },
    { z: 1.42, half: 0.42, y: 0.22, deck: 0.34, keel: -0.18 },
  ];
  const vertices = [];
  const indices = [];
  const ring = (section) => [
    [-section.half, section.y, section.z],
    [-section.half * 0.88, section.deck, section.z],
    [-section.half * 0.42, section.deck + 0.08, section.z],
    [0, section.deck + 0.1, section.z],
    [section.half * 0.42, section.deck + 0.08, section.z],
    [section.half * 0.88, section.deck, section.z],
    [section.half, section.y, section.z],
    [section.half * 0.52, section.keel, section.z],
    [0, section.keel - 0.08, section.z],
    [-section.half * 0.52, section.keel, section.z],
  ];
  sections.forEach((section) => {
    ring(section).forEach(([x, y, z]) => vertices.push(x, y, z));
  });
  const ringSize = 10;
  for (let s = 0; s < sections.length - 1; s += 1) {
    for (let i = 0; i < ringSize; i += 1) {
      const a = s * ringSize + i;
      const b = s * ringSize + ((i + 1) % ringSize);
      const c = (s + 1) * ringSize + i;
      const d = (s + 1) * ringSize + ((i + 1) % ringSize);
      indices.push(a, c, b, b, c, d);
    }
  }
  for (const s of [0, sections.length - 1]) {
    const center = vertices.length / 3;
    const z = sections[s].z;
    vertices.push(0, sections[s].y, z);
    for (let i = 0; i < ringSize; i += 1) {
      const a = s * ringSize + i;
      const b = s * ringSize + ((i + 1) % ringSize);
      if (s === 0) indices.push(center, b, a);
      else indices.push(center, a, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createDeckShellGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -1.08);
  shape.bezierCurveTo(0.78, -0.92, 0.86, -0.1, 0.66, 0.86);
  shape.bezierCurveTo(0.34, 1.12, -0.34, 1.12, -0.66, 0.86);
  shape.bezierCurveTo(-0.86, -0.1, -0.78, -0.92, 0, -1.08);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelSize: 0.08,
    bevelThickness: 0.08,
    bevelSegments: 5,
  });
  geometry.center();
  geometry.rotateX(Math.PI / 2);
  geometry.scale(1.04, 0.72, 1);
  return geometry;
}

function buildDecor() {
  decorItems = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 });
  for (let i = 0; i < 16; i += 1) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 4; j += 1) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(1.4 + Math.random() * 1.1, 16, 10), cloudMat);
      puff.position.set(j * 1.5, Math.random() * 0.4, Math.random() * 0.5);
      cloud.add(puff);
    }
    cloud.position.set(-50 + Math.random() * 100, 24 + Math.random() * 18, START_Z - 30 - Math.random() * 520);
    cloud.scale.setScalar(1.2 + Math.random() * 1.7);
    cloud.userData.decorType = "cloud";
    scene.add(cloud);
    decorItems.push(cloud);
    gsap.to(cloud.position, { x: cloud.position.x + 8 + Math.random() * 12, duration: 18 + Math.random() * 12, repeat: -1, yoyo: true, ease: "sine.inOut" });
  }

  const flowerGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.1, 8);
  const flowerMats = [
    new THREE.MeshPhysicalMaterial({ color: 0xff5fa2, roughness: 0.45, clearcoat: 0.18 }),
    new THREE.MeshPhysicalMaterial({ color: 0xffc43e, roughness: 0.45, clearcoat: 0.18 }),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, clearcoat: 0.22 }),
  ];
  for (let i = 0; i < 180; i += 1) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const z = START_Z + 16 - Math.random() * 920;
    const x = side * (LAKE_HALF_WIDTH + 3.2 + Math.random() * 10);
    const flower = new THREE.Mesh(flowerGeo, flowerMats[i % flowerMats.length]);
    flower.position.set(x, 0.02, z);
    flower.castShadow = true;
    flower.userData.decorType = "flower";
    flower.userData.side = side;
    scene.add(flower);
    decorItems.push(flower);
  }

  const padMat = new THREE.MeshPhysicalMaterial({ color: 0x3cae69, roughness: 0.66, clearcoat: 0.18 });
  const padGeo = new THREE.CircleGeometry(1.2, 18, 0.25, TAU * 0.86);
  for (let i = 0; i < 58; i += 1) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = Math.random() * TAU;
    pad.position.set(side * (13.8 + Math.random() * 3.2), 0.08, START_Z - 24 - Math.random() * 920);
    pad.userData.decorType = "lily";
    pad.userData.side = side;
    scene.add(pad);
    decorItems.push(pad);
  }
}

function buildCollectibles() {
  collectibles = [];
  for (let i = 0; i < COURSE_ITEM_COUNT; i += 1) {
    const z = START_Z - 24 - i * ((RACE_LENGTH - 42) / COURSE_ITEM_COUNT);
    const lane = LANE_X[(i * 2 + Math.floor(i / 3)) % LANE_X.length] + (Math.random() - 0.5) * 0.9;
    const item = createCourseItem(i % 4 === 0 ? "current" : i % 5 === 2 ? "boostGate" : i % 3 === 0 ? "log" : "weed");
    placeCourseItem(item, z, lane);
    collectibles.push(item);
    scene.add(item);
  }
}

function resetCourseItems() {
  collectibles.forEach((item, index) => {
    const z = START_Z - 24 - index * ((RACE_LENGTH - 42) / COURSE_ITEM_COUNT);
    const lane = index === 2 ? LANE_X[0] : LANE_X[(index * 2 + Math.floor(index / 3)) % LANE_X.length];
    const type = index % 4 === 0 ? "current" : index % 5 === 2 ? "boostGate" : index % 3 === 0 ? "log" : "weed";
    const target = item.userData.type === type ? item : replaceCourseItem(item, type);
    placeCourseItem(target, z, lane);
  });
}

function createCourseItem(type) {
  if (type === "boostGate") return createBoostGate();
  if (type === "current") return createCurrentPatch();
  if (type === "log") return createLogObstacle();
  return createWeedPatch();
}

function placeCourseItem(item, z, lane = randomLaneX()) {
  const type = item.userData.type || item.userData.initialType;
  item.visible = true;
  item.position.x = THREE.MathUtils.clamp(lane + (Math.random() - 0.5) * 1.2, -PLAY_HALF_WIDTH + 1.2, PLAY_HALF_WIDTH - 1.2);
  item.position.z = z;
  item.userData.cooldown = 0;
  if (type === "boostGate") {
    item.position.y = 1.08;
    item.userData = { ...item.userData, type, cooldown: 0, baseY: item.position.y, radiusX: 1.55, radiusZ: 2.4, collected: false };
  } else if (type === "current") {
    item.position.y = 0.09;
    item.userData = { ...item.userData, type, cooldown: 0, baseY: item.position.y, radiusX: 2.35, radiusZ: 7.4 };
  } else if (type === "log") {
    item.position.y = 0.28;
    item.rotation.y = (Math.random() - 0.5) * 0.8;
    item.userData = { ...item.userData, type, cooldown: 0, baseY: item.position.y, radiusX: 1.65, radiusZ: 1.6, hitCooldown: 0 };
  } else {
    item.position.y = 0.11;
    item.userData = { ...item.userData, type: "weed", cooldown: 0, baseY: item.position.y, radiusX: 1.15, radiusZ: 2.05 };
  }
}

function randomLaneX() {
  return LANE_X[Math.floor(Math.random() * LANE_X.length)];
}

function createCurrentPatch() {
  const group = new THREE.Group();
  group.userData.initialType = "current";
  const arrowGeo = createCurrentArrowGeometry();
  for (let i = 0; i < 4; i += 1) {
    const arrow = new THREE.Mesh(arrowGeo, materials.current.clone());
    arrow.rotation.x = -Math.PI / 2;
    arrow.position.set((i % 2 ? 0.42 : -0.42), 0.01, -2.5 + i * 1.55);
    arrow.scale.setScalar(0.9 + i * 0.08);
    group.add(arrow);
  }
  return group;
}

function createCurrentArrowGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.78);
  shape.lineTo(0.68, 0.04);
  shape.lineTo(0.26, 0.04);
  shape.lineTo(0.26, 0.78);
  shape.lineTo(-0.26, 0.78);
  shape.lineTo(-0.26, 0.04);
  shape.lineTo(-0.68, 0.04);
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

function createBoostGate() {
  const group = new THREE.Group();
  group.userData.initialType = "boostGate";
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.075, 10, 44), materials.star);
  ring.rotation.x = Math.PI / 2;
  ring.castShadow = true;
  group.add(ring);

  [-0.82, 0.82].forEach((x) => {
    const buoy = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), materials.buoyRed);
    buoy.position.set(x, -0.62, 0);
    buoy.scale.set(1, 0.5, 1);
    buoy.castShadow = true;
    group.add(buoy);
  });
  return group;
}

function createWeedPatch() {
  const group = new THREE.Group();
  group.userData.initialType = "weed";
  const padGeo = new THREE.CircleGeometry(0.62, 18, 0.2, TAU * 0.82);
  for (let i = 0; i < 5; i += 1) {
    const pad = new THREE.Mesh(padGeo, i % 2 ? materials.weedLight : materials.weed);
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = Math.random() * TAU;
    pad.position.set((Math.random() - 0.5) * 1.6, 0.02, (Math.random() - 0.5) * 2.2);
    pad.scale.setScalar(0.72 + Math.random() * 0.48);
    pad.castShadow = true;
    group.add(pad);
  }
  return group;
}

function createLogObstacle() {
  const group = new THREE.Group();
  group.userData.initialType = "log";
  const log = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 2.2, 8, 18), materials.log);
  log.rotation.z = Math.PI / 2;
  log.scale.set(1, 0.72, 0.72);
  log.castShadow = true;
  group.add(log);

  [-0.7, 0.1, 0.8].forEach((x, index) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.025, 8, 18), materials.dockDark);
    ring.position.set(x, 0, 0);
    ring.rotation.y = Math.PI / 2;
    ring.scale.setScalar(0.7 + index * 0.06);
    group.add(ring);
  });
  return group;
}

function makeTextSprite(text, color, background) {
  const canvasEl = document.createElement("canvas");
  canvasEl.width = 1024;
  canvasEl.height = 256;
  const ctx = canvasEl.getContext("2d");
  ctx.fillStyle = `#${background.toString(16).padStart(6, "0")}`;
  roundRect(ctx, 42, 34, 940, 188, 34);
  ctx.fill();
  ctx.strokeStyle = "#ff4773";
  ctx.lineWidth = 16;
  ctx.stroke();
  ctx.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
  ctx.font = "900 112px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 512, 130);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
  return new THREE.Sprite(material);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function createPedalinho(color, name, index) {
  const group = new THREE.Group();
  group.scale.setScalar(1.25);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.22,
    metalness: 0.01,
    clearcoat: 0.88,
    clearcoatRoughness: 0.16,
    iridescence: 0.16,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.28, clearcoat: 0.5, sheen: 0.18 });
  const darkMat = new THREE.MeshPhysicalMaterial({ color: 0x12324a, roughness: 0.22, clearcoat: 0.62 });
  const beakMat = new THREE.MeshPhysicalMaterial({ color: 0xffc43e, roughness: 0.26, clearcoat: 0.58 });
  const chromeMat = new THREE.MeshPhysicalMaterial({ color: 0xf4fbff, roughness: 0.18, metalness: 0.08, clearcoat: 0.8 });

  const hull = new THREE.Mesh(createBoatHullGeometry(), bodyMat);
  hull.position.set(0, 0.42, 0.14);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  [-0.88, 0.88].forEach((x) => {
    const pontoon = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 2.55, 8, 24), bodyMat);
    pontoon.rotation.x = Math.PI / 2;
    pontoon.scale.set(0.82, 1, 0.58);
    pontoon.position.set(x, 0.25, 0.28);
    pontoon.castShadow = true;
    group.add(pontoon);

    const pontoonNose = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 10), bodyMat);
    pontoonNose.scale.set(0.82, 0.56, 1.25);
    pontoonNose.position.set(x, 0.25, -1.08);
    pontoonNose.castShadow = true;
    group.add(pontoonNose);

    const trim = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 2.05, 4, 10), accentMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.set(x, 0.46, 0.12);
    trim.castShadow = true;
    group.add(trim);
  });

  const upperShell = new THREE.Mesh(createDeckShellGeometry(), bodyMat);
  upperShell.position.set(0, 0.7, 0.18);
  upperShell.castShadow = true;
  upperShell.receiveShadow = true;
  group.add(upperShell);

  const cockpitWell = new THREE.Mesh(new THREE.CapsuleGeometry(0.43, 0.78, 6, 18), darkMat);
  cockpitWell.rotation.x = Math.PI / 2;
  cockpitWell.scale.set(1.3, 0.82, 0.18);
  cockpitWell.position.set(0, 0.92, 0.38);
  cockpitWell.castShadow = true;
  group.add(cockpitWell);

  const cockpitRim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.052, 10, 44), chromeMat);
  cockpitRim.rotation.x = Math.PI / 2;
  cockpitRim.scale.set(1.42, 0.82, 1);
  cockpitRim.position.set(0, 1.03, 0.36);
  cockpitRim.castShadow = true;
  group.add(cockpitRim);

  const swanChest = new THREE.Mesh(new THREE.SphereGeometry(0.42, 26, 16), accentMat);
  swanChest.scale.set(0.95, 1.18, 0.72);
  swanChest.position.set(0, 0.95, -1.46);
  swanChest.castShadow = true;
  group.add(swanChest);

  const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 0.65, 6, 18), darkMat);
  seat.rotation.x = Math.PI / 2;
  seat.scale.set(1.25, 0.85, 0.42);
  seat.position.set(0, 1.04, 0.46);
  seat.castShadow = true;
  group.add(seat);

  const backrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.44, 0.72, 6, 18), darkMat);
  backrest.rotation.x = 0.18;
  backrest.position.set(0, 1.32, 0.92);
  backrest.scale.set(1.35, 0.48, 0.2);
  backrest.castShadow = true;
  group.add(backrest);

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.08, -1.62),
    new THREE.Vector3(0, 1.52, -1.96),
    new THREE.Vector3(0, 1.96, -1.72),
    new THREE.Vector3(0, 2.28, -2.04),
  ]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 34, 0.145, 16, false), accentMat);
  neck.castShadow = true;
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 18), accentMat);
  head.position.set(0, 2.31, -2.16);
  head.scale.set(0.98, 0.84, 1.22);
  head.castShadow = true;
  group.add(head);

  const beak = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.34, 5, 10), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.scale.set(2, 0.56, 0.82);
  beak.position.set(0, 2.22, -2.55);
  beak.castShadow = true;
  group.add(beak);

  [-0.17, 0.17].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), darkMat);
    eye.position.set(x, 2.39, -2.39);
    group.add(eye);
  });

  [-1, 1].forEach((side) => {
    const wing = createPedalBoatWingPanel(accentMat);
    wing.position.set(side * 0.7, 0.68, -0.1);
    wing.rotation.set(-0.28, side * 0.15, side * -0.28);
    wing.scale.set(side * 1.08, 1.05, 1);
    wing.castShadow = true;
    group.add(wing);
  });

  const wheelGeo = new THREE.TorusGeometry(0.5, 0.055, 10, 30);
  const bladeGeo = new THREE.BoxGeometry(0.14, 0.06, 0.58);
  [-1.18, 1.18].forEach((x) => {
    const wheel = new THREE.Group();
    wheel.position.set(x, 0.47, 0.42);
    wheel.rotation.z = Math.PI / 2;
    wheel.userData.paddle = true;
    const tire = new THREE.Mesh(wheelGeo, chromeMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    wheel.add(tire);
    for (let i = 0; i < 6; i += 1) {
      const blade = new THREE.Mesh(bladeGeo, beakMat);
      blade.rotation.y = (i / 6) * TAU;
      blade.position.set(0, Math.cos((i / 6) * TAU) * 0.34, Math.sin((i / 6) * TAU) * 0.34);
      blade.castShadow = true;
      wheel.add(blade);
    }
    group.add(wheel);
  });

  [-0.58, 0.58].forEach((x) => {
    const rail = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 1.42, 4, 10), chromeMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(x, 1.06, -0.14);
    rail.castShadow = true;
    group.add(rail);
  });

  const wake = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 5.4, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(0, 0.07, 2.6);
  wake.userData.wake = true;
  group.add(wake);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.65, 28),
    new THREE.MeshBasicMaterial({ color: 0x0d5e70, transparent: true, opacity: 0.17 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  group.add(shadow);

  return {
    name,
    index,
    type: "friend",
    mesh: group,
    x: LANE_X[index] ?? LANE_X[0],
    z: START_Z + index * 3,
    lane: index,
    targetX: LANE_X[index] ?? 0,
    laneVelocity: 0,
    speed: 0,
    cadence: 0,
    stamina: 1,
    boost: 0.42 + index * 0.06,
    boostPulse: 0,
    dragPulse: 0,
    feedbackCooldown: 0,
    score: 0,
    finished: false,
    finishTime: 0,
    bob: Math.random() * TAU,
    isPlayer: index === 0,
    aiPersonality: 0.92 + Math.random() * 0.22,
    aiPulse: Math.random() * 2,
    rank: index + 1,
  };
}

function resetRace() {
  racers.forEach((r) => scene.remove(r.mesh));
  racers = [];
  clearScorePopups();
  localInputs.forEach((state) => {
    state.left = false;
    state.right = false;
    state.pedal = false;
    state.boost = false;
  });
  const participants = [
    { name: playerNameEl.value.trim() || "Você", type: "player" },
    ...lobbyParticipants.slice(0, MAX_PARTICIPANTS),
  ];
  racers = participants.map((participant, index) => {
    const racer = createPedalinho(PLAYER_COLORS[index], participant.name, index);
    racer.type = participant.type;
    racer.isPlayer = index === 0;
    return racer;
  });
  racers.forEach((racer) => scene.add(racer.mesh));
  player = racers[0];
  raceTime = 0;
  distanceTraveled = 0;
  paused = false;
  finishCelebrated = false;
  finishCountdown = 0;
  cameraShake = 0.18;
  gameState = "racing";
  finish.classList.add("hidden");
  lobby.classList.add("hidden");
  hud.classList.remove("hidden");
  pauseBtn.textContent = "Ⅱ";
  resetCourseItems();
  showToast("valendo!");
  gsap.fromTo(hud, { y: -18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.42, ease: "back.out(1.8)" });
}

function updateEndlessScenery() {
  if (!player) return;
  const markerSpan = LANE_MARKER_COUNT * LANE_MARKER_SPACING;
  laneMarkerGroup?.children.forEach((part) => {
    if (!part.userData.endlessMarker) return;
    while (part.position.z > player.z + 42) part.position.z -= markerSpan;
  });

  decorItems.forEach((item) => {
    if (item.position.z <= player.z + 80) return;
    recycleDecorItem(item);
  });
}

function recycleDecorItem(item) {
  const type = item.userData.decorType;
  const side = item.userData.side || (Math.random() < 0.5 ? -1 : 1);
  item.userData.side = side;
  item.position.z = player.z - 320 - Math.random() * 720;

  if (type === "cloud") {
    item.position.x = -50 + Math.random() * 100;
    item.position.y = 24 + Math.random() * 18;
    item.scale.setScalar(1.2 + Math.random() * 1.7);
    return;
  }

  if (type === "flower") {
    item.position.x = side * (LAKE_HALF_WIDTH + 3.2 + Math.random() * 10);
    item.rotation.y = Math.random() * TAU;
    return;
  }

  item.position.x = side * (13.8 + Math.random() * 3.2);
  item.rotation.z = Math.random() * TAU;
}

function returnToLobby() {
  gameState = "lobby";
  paused = false;
  finishCelebrated = false;
  player = null;
  racers.forEach((racer) => scene.remove(racer.mesh));
  racers = [];
  clearScorePopups();
  localInputs.forEach((state) => {
    state.left = false;
    state.right = false;
    state.pedal = false;
    state.boost = false;
  });
  hud.classList.add("hidden");
  finish.classList.add("hidden");
  toast.classList.add("hidden");
  lobby.classList.remove("hidden");
  pauseBtn.textContent = "Ⅱ";
  renderLobbySlots();
  gsap.fromTo(lobby.querySelector(".lobby-panel"), { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.32, ease: "back.out(1.6)" });
}

function clearScorePopups() {
  scorePopups.forEach((sprite) => {
    scene.remove(sprite);
    sprite.material.map?.dispose();
    sprite.material.dispose();
  });
  scorePopups = [];
}

function updateRacer(racer, dt) {
  if (racer.finished) return;

  if (racer.isPlayer || racer.type === "friend") updatePlayerPhysics(racer, dt);
  else updateAiPhysics(racer, dt);

  applyDraft(racer, dt);
  applyLaneBuoyPenalty(racer, dt);
  racer.x += (racer.targetX - racer.x) * (1 - Math.pow(0.0008, dt));
  const travel = racer.speed * dt;
  racer.z -= travel;
  if (racer.isPlayer) distanceTraveled += travel;
  racer.bob += dt * (4.5 + racer.speed * 0.38);
  racer.boostPulse = Math.max(0, racer.boostPulse - dt);
  racer.dragPulse = Math.max(0, racer.dragPulse - dt);
  racer.feedbackCooldown = Math.max(0, racer.feedbackCooldown - dt);
  placeRacer(racer);
  emitSpray(racer, racer.speed > 24 ? 3 : 1, racer.dragPulse > 0 ? 0x74e487 : racer.boostPulse > 0 ? 0xfff1a8 : 0xffffff);
}

function updatePlayerPhysics(racer, dt) {
  const controls = localInputs[racer.index] ?? input;
  const steer = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
  if (steer !== 0) {
    racer.lane = THREE.MathUtils.clamp(racer.lane + steer * dt * 3.15, 0, LANE_X.length - 1);
    racer.targetX = THREE.MathUtils.clamp(racer.targetX + steer * dt * 24, -PLAY_HALF_WIDTH, PLAY_HALF_WIDTH);
  }

  const pedaling = controls.pedal ? 1 : 0;
  racer.cadence += (pedaling ? 1.18 : -0.92) * dt;
  racer.cadence = THREE.MathUtils.clamp(racer.cadence, 0, 1);
  racer.stamina += (pedaling ? -0.2 - racer.cadence * 0.18 : 0.24) * dt;
  racer.stamina = THREE.MathUtils.clamp(racer.stamina, 0, 1);

  const burnPenalty = racer.stamina < 0.18 ? (0.18 - racer.stamina) * 22 : 0;
  const usingBoost = controls.boost && racer.boost > 0.02 && racer.stamina > 0.08;
  if (usingBoost) {
    racer.boost = Math.max(0, racer.boost - dt * 0.42);
    racer.boostPulse = 0.2;
    cameraShake = Math.max(cameraShake, 0.2);
  } else {
    racer.boost = Math.min(1, racer.boost + dt * 0.036 + (1 - racer.cadence) * dt * 0.018);
  }

  let targetSpeed = 10.5 + racer.cadence * 38 + racer.stamina * 5 + (usingBoost ? 21 : 0) - burnPenalty;
  if (pedaling && racer.stamina > 0.22) targetSpeed = Math.max(targetSpeed, 30);
  if (usingBoost) targetSpeed = Math.max(targetSpeed, 48);
  racer.speed += (targetSpeed - racer.speed) * (1 - Math.pow(0.018, dt));
  racer.speed = THREE.MathUtils.clamp(racer.speed, 4, 68);

  if (racer.isPlayer && pedaling) audio.pedal(racer.cadence);
  if (usingBoost && racer.boostPulse > 0.19) emitSpray(racer, 5, 0xff79b4);
}

function updateAiPhysics(racer, dt) {
  const playerProgress = START_Z - player.z;
  const aiProgress = START_Z - racer.z;
  const tension = THREE.MathUtils.clamp((playerProgress - aiProgress) / RACE_LENGTH, -0.08, 0.12);
  racer.aiPulse += dt * (1.4 + racer.aiPersonality);
  racer.cadence = THREE.MathUtils.clamp(0.62 + Math.sin(racer.aiPulse) * 0.18 + racer.aiPersonality * 0.12, 0, 1);
  racer.stamina = THREE.MathUtils.clamp(racer.stamina + (0.72 - racer.cadence) * dt * 0.12, 0.32, 1);

  if (Math.random() < dt * 0.26) {
    const nearest = collectibles.find((item) => item.visible && item.userData.type !== "weed" && Math.abs(item.position.z - racer.z) < 45 && item.position.z < racer.z);
    if (nearest) racer.targetX = THREE.MathUtils.clamp(nearest.position.x + (Math.random() - 0.5) * 1.8, -PLAY_HALF_WIDTH, PLAY_HALF_WIDTH);
  }
  const weed = collectibles.find((item) => item.userData.type === "weed" && Math.abs(item.position.z - racer.z) < 16 && item.position.z < racer.z && Math.abs(item.position.x - racer.targetX) < 2.4);
  if (weed) racer.targetX = THREE.MathUtils.clamp(racer.targetX + Math.sign(racer.targetX - weed.position.x || 1) * 4.5 * dt, -PLAY_HALF_WIDTH, PLAY_HALF_WIDTH);
  racer.targetX += Math.sin(raceTime * 0.8 + racer.index) * dt * 1.7;
  racer.targetX = THREE.MathUtils.clamp(racer.targetX, -PLAY_HALF_WIDTH, PLAY_HALF_WIDTH);

  if (Math.random() < dt * 0.1 && racer.boost > 0.3) {
    racer.boostPulse = 0.8;
    racer.boost -= 0.22;
  }
  const aiBoost = racer.boostPulse > 0 ? 8 : 0;
  racer.boostPulse = Math.max(0, racer.boostPulse - dt);
  const targetSpeed = 27 + racer.cadence * 17 + racer.aiPersonality * 2.2 + tension * 50 + aiBoost;
  racer.speed += (targetSpeed - racer.speed) * (1 - Math.pow(0.03, dt));
  racer.speed = THREE.MathUtils.clamp(racer.speed, 10, 54);
}

function applyDraft(racer, dt) {
  if (racer.finished || racers.length < 2) return;
  const leader = racers.find((other) => other !== racer && !other.finished && other.z < racer.z && racer.z - other.z < 13 && Math.abs(racer.x - other.x) < 2.2);
  if (!leader) return;
  racer.speed += 4.2 * dt;
  racer.boost = Math.min(1, racer.boost + 0.055 * dt);
  if (racer.isPlayer && racer.feedbackCooldown <= 0) {
    showToast("vácuo!");
    racer.feedbackCooldown = 1.4;
  }
}

function applyLaneBuoyPenalty(racer, dt) {
  if (Math.abs(racer.x) < PLAY_HALF_WIDTH - 0.9) return;
  const buoyStartZ = START_Z - 18;
  const buoySpacing = LANE_MARKER_SPACING;
  const buoyIndex = Math.round((buoyStartZ - racer.z) / buoySpacing);
  if (buoyIndex < 0) return;
  const buoyZ = buoyStartZ - buoyIndex * buoySpacing;
  if (Math.abs(racer.z - buoyZ) > 0.78) return;
  const boundaryX = [-12, 12].find((x) => Math.abs(racer.x - x) < 0.7);
  if (boundaryX === undefined) return;

  racer.speed = Math.max(14, racer.speed - 12 * dt);
  racer.stamina = Math.max(0, racer.stamina - 0.04 * dt);
  racer.targetX += Math.sign(racer.x - boundaryX || 1) * 2.4 * dt;
  racer.dragPulse = 0.15;
  if (racer.isPlayer && racer.feedbackCooldown <= 0) {
    audio.bump();
    showToast("raspou na boia!");
    racer.feedbackCooldown = 1.4;
  }
}

function placeRacer(racer) {
  racer.mesh.position.set(racer.x, 0.24 + Math.sin(racer.bob) * 0.08, racer.z);
  const yaw = (racer.targetX - racer.x) * -0.035;
  racer.mesh.rotation.set(Math.sin(racer.bob * 0.8) * 0.025, yaw, (racer.x - racer.targetX) * 0.04);
  racer.mesh.children.forEach((child) => {
    if (child.userData.paddle) child.rotation.x += 0.08 + racer.cadence * 0.16 + racer.speed * 0.002;
    if (child.userData.wake) child.material.opacity = THREE.MathUtils.clamp(0.07 + racer.speed / 150, 0.1, 0.42);
  });
}

const particleCount = 1100;
const particleGeometry = new THREE.BufferGeometry();
const particlePositions = new Float32Array(particleCount * 3);
const particleColors = new Float32Array(particleCount * 3);
const particleMaterial = new THREE.PointsMaterial({
  size: 0.3,
  vertexColors: true,
  transparent: true,
  opacity: 0.96,
  depthWrite: false,
});
const particles = new THREE.Points(particleGeometry, particleMaterial);
const particlePool = Array.from({ length: particleCount }, () => ({
  life: 0,
  maxLife: 1,
  velocity: new THREE.Vector3(),
  color: new THREE.Color(),
}));
let particleCursor = 0;
particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
particleGeometry.setAttribute("color", new THREE.BufferAttribute(particleColors, 3));
scene.add(particles);

function spawnParticle(position, velocity, color, life = 0.55) {
  const i = particleCursor;
  particleCursor = (particleCursor + 1) % particleCount;
  const p = particlePool[i];
  p.life = life;
  p.maxLife = life;
  p.velocity.copy(velocity);
  p.color.set(color);
  particlePositions[i * 3] = position.x;
  particlePositions[i * 3 + 1] = position.y;
  particlePositions[i * 3 + 2] = position.z;
  particleColors[i * 3] = p.color.r;
  particleColors[i * 3 + 1] = p.color.g;
  particleColors[i * 3 + 2] = p.color.b;
}

function emitSpray(racer, amount, color) {
  const origin = racer.mesh.position.clone().add(new THREE.Vector3(0, 0.3, 2.1));
  for (let i = 0; i < amount; i += 1) {
    spawnParticle(
      origin,
      new THREE.Vector3((Math.random() - 0.5) * 1.7, Math.random() * 1.2 + 0.25, 2 + Math.random() * 2.7),
      color,
      0.34 + Math.random() * 0.34,
    );
  }
}

function emitBurst(position, color, amount = 34) {
  for (let i = 0; i < amount; i += 1) {
    const angle = Math.random() * TAU;
    const speed = 1.4 + Math.random() * 4.8;
    spawnParticle(
      position,
      new THREE.Vector3(Math.cos(angle) * speed, 1.5 + Math.random() * 4.4, Math.sin(angle) * speed),
      color,
      0.62 + Math.random() * 0.58,
    );
  }
}

function spawnScorePopup(points, position) {
  const sprite = makeScoreSprite(`+${points}`);
  sprite.position.copy(position).add(new THREE.Vector3(0, 2.2, 0));
  sprite.scale.set(2.6, 1.2, 1);
  sprite.userData.life = 1;
  sprite.userData.velocity = new THREE.Vector3((Math.random() - 0.5) * 0.6, 2.2, 0.3);
  scorePopups.push(sprite);
  scene.add(sprite);
}

function makeScoreSprite(text) {
  const canvasEl = document.createElement("canvas");
  canvasEl.width = 256;
  canvasEl.height = 128;
  const ctx = canvasEl.getContext("2d");
  ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
  ctx.fillStyle = "rgba(18, 50, 74, 0.82)";
  roundRect(ctx, 20, 28, 216, 72, 24);
  ctx.fill();
  ctx.fillStyle = "#ffcf47";
  ctx.font = "900 54px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 66);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
}

function updateScorePopups(dt) {
  scorePopups = scorePopups.filter((sprite) => {
    sprite.userData.life -= dt;
    sprite.position.addScaledVector(sprite.userData.velocity, dt);
    sprite.material.opacity = Math.max(0, sprite.userData.life);
    sprite.scale.multiplyScalar(1 + dt * 0.32);
    if (sprite.userData.life > 0) return true;
    scene.remove(sprite);
    sprite.material.map?.dispose();
    sprite.material.dispose();
    return false;
  });
}

function updateParticles(dt) {
  for (let i = 0; i < particleCount; i += 1) {
    const p = particlePool[i];
    if (p.life <= 0) {
      particlePositions[i * 3 + 1] = -1000;
      continue;
    }
    p.life -= dt;
    p.velocity.y -= 4.4 * dt;
    particlePositions[i * 3] += p.velocity.x * dt;
    particlePositions[i * 3 + 1] += p.velocity.y * dt;
    particlePositions[i * 3 + 2] += p.velocity.z * dt;
    const alpha = Math.max(0, p.life / p.maxLife);
    particleColors[i * 3] = p.color.r * alpha;
    particleColors[i * 3 + 1] = p.color.g * alpha;
    particleColors[i * 3 + 2] = p.color.b * alpha;
  }
  particleGeometry.attributes.position.needsUpdate = true;
  particleGeometry.attributes.color.needsUpdate = true;
}

function updateCollectibles(dt) {
  collectibles.forEach((item, index) => {
    if (item.userData.hitCooldown > 0) item.userData.hitCooldown -= dt;
    if (player && item.position.z > player.z + 34) {
      const nextType = chooseNextCourseItemType();
      const replacement = item.userData.type === nextType ? item : replaceCourseItem(item, nextType);
      placeCourseItem(replacement, player.z - ENDLESS_RECYCLE_DISTANCE - Math.random() * 110, randomLaneX());
      item = replacement;
    }

    if (item.userData.type === "boostGate") {
      item.rotation.y += dt * (1.2 + (index % 4) * 0.12);
      item.position.y = item.userData.baseY + Math.sin(raceTime * 3 + index) * 0.1;
    } else if (item.userData.type === "current") {
      item.children.forEach((child, childIndex) => {
        child.material.opacity = 0.28 + Math.sin(raceTime * 5 + childIndex) * 0.12;
        child.position.z += dt * 2.2;
        if (child.position.z > 3.2) child.position.z = -3.2;
      });
    } else {
      item.rotation.y += Math.sin(raceTime + index) * dt * 0.08;
      if (item.userData.type === "log") item.position.x += Math.sin(raceTime * 1.5 + index) * dt * 0.45;
    }
    if (item.userData.cooldown > 0) {
      item.userData.cooldown -= dt;
      item.visible = false;
      if (item.userData.cooldown <= 0) item.visible = true;
      return;
    }

    racers.forEach((racer) => {
      if (racer.finished) return;
      const hit = Math.abs(racer.z - item.position.z) < item.userData.radiusZ && Math.abs(racer.x - item.position.x) < item.userData.radiusX;
      if (!hit) return;

      if (item.userData.type === "boostGate") {
        item.userData.cooldown = 7.5;
        item.visible = false;
        const points = 10 + Math.min(40, Math.floor(racer.speed / 4));
        racer.score += points;
        racer.boost = Math.min(1, racer.boost + 0.42);
        racer.stamina = Math.min(1, racer.stamina + 0.08);
        racer.boostPulse = Math.max(racer.boostPulse, 0.9);
        racer.speed += 8.5;
        emitBurst(item.position, 0xff79b4, racer.isPlayer ? 46 : 14);
        if (racer.isPlayer) {
          audio.boost();
          showToast(`+${points} boia!`);
          spawnScorePopup(points, item.position);
          gsap.fromTo(boostBar, { scaleX: 1.12 }, { scaleX: 1, duration: 0.28, ease: "back.out(2)" });
          gsap.fromTo(lapReadout, { scale: 1.35 }, { scale: 1, duration: 0.34, ease: "back.out(2.4)" });
        }
      } else if (item.userData.type === "current") {
        racer.speed += 12 * dt;
        racer.boost = Math.min(1, racer.boost + 0.035 * dt);
        racer.stamina = Math.min(1, racer.stamina + 0.025 * dt);
        racer.boostPulse = Math.max(racer.boostPulse, 0.08);
        if (racer.isPlayer && racer.feedbackCooldown <= 0) {
          showToast("correnteza!");
          racer.feedbackCooldown = 1.4;
        }
      } else if (item.userData.type === "weed") {
        racer.speed = Math.max(18, racer.speed - 10 * dt);
        racer.stamina = Math.max(0, racer.stamina - 0.07 * dt);
        racer.dragPulse = 0.18;
        racer.targetX += Math.sign(racer.x - item.position.x || 1) * 1.0 * dt;
        if (racer.isPlayer && racer.feedbackCooldown <= 0) {
          audio.noise(0.12, 0.08, 380);
          showToast("plantas segurando!");
          racer.feedbackCooldown = 1.6;
        }
      } else if (item.userData.type === "log") {
        if (item.userData.hitCooldown > 0) return;
        item.userData.hitCooldown = 1.1;
        racer.speed = Math.max(10, racer.speed - 20);
        racer.stamina = Math.max(0, racer.stamina - 0.12);
        racer.targetX += Math.sign(racer.x - item.position.x || 1) * 1.8;
        racer.dragPulse = 0.35;
        emitBurst(racer.mesh.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xffdc7a, racer.isPlayer ? 28 : 10);
        if (racer.isPlayer) {
          audio.bump();
          showToast("tronco!");
          cameraShake = Math.max(cameraShake, 0.35);
        }
      }
    });
  });
}

function chooseNextCourseItemType() {
  const roll = Math.random();
  if (roll < 0.28) return "boostGate";
  if (roll < 0.5) return "current";
  if (roll < 0.75) return "weed";
  return "log";
}

function replaceCourseItem(oldItem, type) {
  scene.remove(oldItem);
  const replacement = createCourseItem(type);
  const index = collectibles.indexOf(oldItem);
  if (index >= 0) collectibles[index] = replacement;
  scene.add(replacement);
  return replacement;
}

function updateRanks() {
  const ranked = [...racers].sort(compareRacers);
  ranked.forEach((r, i) => {
    r.rank = i + 1;
  });
  return ranked;
}

function compareRacers(a, b) {
  if (a.score !== b.score) return b.score - a.score;
  return a.z - b.z;
}

function updateHud() {
  if (!player) return;
  highScore = Math.max(highScore, player.score);
  lapReadout.textContent = `${player.score}`;
  rankReadout.textContent = `${Math.floor(distanceTraveled)}m`;
  boostBar.style.width = `${Math.round(player.boost * 100)}%`;
  staminaBar.style.width = `${Math.round(player.stamina * 100)}%`;
  comboReadout.textContent = `${Math.round(player.speed)} km/h`;
}

function updateCamera(dt) {
  if (!player || gameState === "lobby") {
    const idle = new THREE.Vector3(Math.sin(performance.now() * 0.00025) * 9, 34, 102);
    camera.position.lerp(idle, 1 - Math.pow(0.02, dt));
    camera.lookAt(0, 1.2, START_Z - 74);
    return;
  }
  const target = player.mesh.position.clone();
  const desired = target.clone().add(new THREE.Vector3(0, 11.5 + player.speed * 0.055, 22 + player.speed * 0.12));
  desired.x += (player.targetX - player.x) * 0.5;
  if (cameraShake > 0) {
    desired.x += (Math.random() - 0.5) * cameraShake;
    desired.y += (Math.random() - 0.5) * cameraShake * 0.45;
    desired.z += (Math.random() - 0.5) * cameraShake;
    cameraShake = Math.max(0, cameraShake - dt * 1.8);
  }
  camera.position.lerp(desired, 1 - Math.pow(0.001, dt));
  camera.lookAt(target.x, target.y + 1.35, target.z - 9.5);
}

function finishRace() {
  if (finishCelebrated) return;
  finishCelebrated = true;
  finishCountdown = 1.35;
  gameState = "finished";
  hud.classList.add("hidden");
  while (finishCountdown > 0 && racers.some((racer) => !racer.finished)) {
    racers.forEach((racer) => {
      if (!racer.finished) updateRacer(racer, 1 / 60);
    });
    raceTime += 1 / 60;
    finishCountdown -= 1 / 60;
  }
  racers.forEach((racer) => {
    if (!racer.finished) {
      racer.finished = true;
      racer.finishTime = raceTime + Math.max(0, (racer.z - FINISH_Z) / Math.max(8, racer.speed));
    }
  });
  const ranked = updateRanks();
  const won = player.rank === 1;
  finishTitle.textContent = won ? "O ganso te coroou!" : "A bandeira quase foi sua!";
  finishKicker.textContent = won ? "campeão do lago" : "revanche no pedal";
  podiumEl.innerHTML = "";
  ranked.forEach((racer, index) => {
    const li = document.createElement("li");
    const time = racer.finishTime ? `${racer.finishTime.toFixed(1)}s` : "chegando";
    const label = racer.type === "bot" ? "BOT" : racer.isPlayer ? "VOCÊ" : "LOCAL";
    li.innerHTML = `<span>${index + 1}º</span><strong>${racer.name}<em>${label}</em></strong><small>${time}</small>`;
    podiumEl.append(li);
  });
  finish.classList.remove("hidden");
  audio.finish(won);
  emitBurst(player.mesh.position.clone().add(new THREE.Vector3(0, 2, 0)), won ? 0xffc43e : 0x8a73ff, 150);
  if (goose) {
    gsap.fromTo(goose.rotation, { y: -0.62 }, { y: -1.05, duration: 0.22, repeat: 7, yoyo: true, ease: "sine.inOut" });
    gsap.fromTo(goose.scale, { x: 1, y: 1, z: 1 }, { x: 1.18, y: 0.9, z: 1.18, duration: 0.18, repeat: 5, yoyo: true, ease: "back.out(2)" });
  }
  gsap.fromTo(finish, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.35, ease: "back.out(1.8)" });
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.remove("hidden");
  toastTimer = 1.45;
  gsap.fromTo(toast, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.22, ease: "back.out(2)" });
}

function updateToast(dt) {
  if (toastTimer <= 0) return;
  toastTimer -= dt;
  if (toastTimer <= 0) {
    gsap.to(toast, { y: 8, opacity: 0, duration: 0.18, onComplete: () => toast.classList.add("hidden") });
  }
}

function renderLobbySlots() {
  youLabel.textContent = playerNameEl.value.trim() || "Você";
  rivalSlotsEl.innerHTML = "";
  lobbyParticipants.forEach((participant, index) => {
    const slot = document.createElement("div");
    slot.className = `slot ${participant.type}`;
    const typeLabel = participant.type === "bot" ? "Bot" : "Amigo";
    slot.innerHTML = `<span class="avatar">${participant.type === "bot" ? "CPU" : index + 1}</span><span>${typeLabel}</span><strong>${participant.name}</strong>`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      lobbyParticipants.splice(index, 1);
      renderLobbySlots();
    });
    slot.append(remove);
    rivalSlotsEl.append(slot);
  });
  const isFull = lobbyParticipants.length >= MAX_PARTICIPANTS;
  addRivalBtn.disabled = isFull;
  addBotBtn.disabled = isFull;
  addRivalBtn.textContent = isFull ? "3 pilotos" : "+ amigo local";
  addBotBtn.textContent = isFull ? "3 pilotos" : "+ bot";
}

function addRival() {
  if (lobbyParticipants.length >= MAX_PARTICIPANTS) return;
  const next = `Amigo ${lobbyParticipants.filter((p) => p.type === "friend").length + 1}`;
  lobbyParticipants.push({ name: next, type: "friend" });
  renderLobbySlots();
  audio.tone(660, 0.08, "triangle", 0.2, 1.25);
}

function addBot() {
  if (lobbyParticipants.length >= MAX_PARTICIPANTS) return;
  const used = lobbyParticipants.map((participant) => participant.name);
  const next = RIVAL_NAMES.find((name) => !used.includes(name)) || `Bot ${lobbyParticipants.length + 1}`;
  lobbyParticipants.push({ name: next, type: "bot" });
  renderLobbySlots();
  audio.tone(740, 0.08, "triangle", 0.2, 1.18);
}

async function copyInvite() {
  const params = new URLSearchParams();
  params.set("piloto", playerNameEl.value.trim() || "Você");
  params.set("jogadores", lobbyParticipants.map((participant) => `${participant.type}:${participant.name}`).join(","));
  params.set("seed", Math.floor(Math.random() * 999999).toString(36));
  const url = `${location.origin}${location.pathname}?${params.toString()}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast("convite copiado");
  } catch {
    showToast("convite pronto");
  }
}

function hydrateFromUrl() {
  const params = new URLSearchParams(location.search);
  const piloto = params.get("piloto");
  const jogadores = params.get("jogadores") || params.get("rivais");
  if (piloto) playerNameEl.value = piloto.slice(0, 14);
  if (jogadores) {
    lobbyParticipants = jogadores
      .split(",")
      .filter(Boolean)
      .slice(0, MAX_PARTICIPANTS)
      .map((entry) => {
        const [maybeType, ...nameParts] = entry.split(":");
        const type = maybeType === "bot" || maybeType === "friend" ? maybeType : "friend";
        const name = (nameParts.length ? nameParts.join(":") : maybeType).slice(0, 14);
        return { type, name };
      });
  }
}

function setTouch(name, value) {
  input[name] = value;
}

function applyKeyboardInput(code, value) {
  if (code === "ArrowLeft" || code === "KeyA") localInputs[0].left = value;
  if (code === "ArrowRight" || code === "KeyD") localInputs[0].right = value;
  if (code === "ArrowUp" || code === "KeyW") localInputs[0].pedal = value;
  if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") localInputs[0].boost = value;

  if (code === "KeyJ") localInputs[1].left = value;
  if (code === "KeyL") localInputs[1].right = value;
  if (code === "KeyI") localInputs[1].pedal = value;
  if (code === "KeyK") localInputs[1].boost = value;

  if (code === "KeyF") localInputs[2].left = value;
  if (code === "KeyH") localInputs[2].right = value;
  if (code === "KeyT") localInputs[2].pedal = value;
  if (code === "KeyY") localInputs[2].boost = value;
}

function bindEvents() {
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
  });

  window.addEventListener("keydown", (event) => {
    applyKeyboardInput(event.code, true);
    if (event.code === "KeyP" && gameState === "racing") paused = !paused;
  });

  window.addEventListener("keyup", (event) => {
    applyKeyboardInput(event.code, false);
  });

  document.querySelectorAll("[data-touch]").forEach((button) => {
    const name = button.dataset.touch;
    const down = (event) => {
      event.preventDefault();
      setTouch(name, true);
    };
    const up = (event) => {
      event.preventDefault();
      setTouch(name, false);
    };
    button.addEventListener("pointerdown", down);
    button.addEventListener("pointerup", up);
    button.addEventListener("pointercancel", up);
    button.addEventListener("pointerleave", up);
  });

  playerNameEl.addEventListener("input", renderLobbySlots);
  addRivalBtn.addEventListener("click", addRival);
  addBotBtn.addEventListener("click", addBot);
  copyInviteBtn.addEventListener("click", copyInvite);
  startBtn.addEventListener("click", async () => {
    await audio.init();
    resetRace();
  });
  restartBtn.addEventListener("click", async () => {
    await audio.init();
    resetRace();
  });
  backToLobbyBtn.addEventListener("click", returnToLobby);
  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "▶" : "Ⅱ";
    showToast(paused ? "pausado" : "valendo");
  });
  soundToggle.addEventListener("click", async () => {
    soundOn = !soundOn;
    soundToggle.textContent = soundOn ? "♪" : "×";
    if (soundOn) await audio.init();
  });
}

function animate(now) {
  const rawDt = Math.min(0.033, (now - lastFrame) / 1000);
  lastFrame = now;
  const dt = paused ? 0 : rawDt;
  waterMaterial.uniforms.time.value += rawDt;

  if (gameState === "racing" && dt > 0) {
    raceTime += dt;
    racers.forEach((racer) => updateRacer(racer, dt));
    updateEndlessScenery();
    updateCollectibles(dt);
    updateRanks();
    updateHud();
  } else {
    collectibles.forEach((item, index) => {
      if (item.userData.type === "boostGate") {
        item.rotation.y += rawDt * 1.2;
        item.position.y = item.userData.baseY + Math.sin(now * 0.002 + index) * 0.1;
      } else if (item.userData.type === "current") {
        item.children.forEach((child, childIndex) => {
          child.material.opacity = 0.28 + Math.sin(now * 0.004 + childIndex) * 0.12;
        });
      }
    });
  }

  scene.children.forEach((child) => {
    if (child.userData.animated) {
      child.children.forEach((part, i) => {
        if (part.geometry?.type === "TorusGeometry") part.position.y = 0.27 + Math.sin(now * 0.0022 + i) * 0.08;
      });
    }
  });

  if (finishRibbon?.geometry?.attributes?.position) {
    const pos = finishRibbon.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      pos.setZ(i, Math.sin(now * 0.006 + x * 0.7) * 0.13);
    }
    pos.needsUpdate = true;
  }

  updateParticles(rawDt);
  updateScorePopups(rawDt);
  updateCamera(rawDt);
  updateToast(rawDt);
  composer.render();
  requestAnimationFrame(animate);
}

hydrateFromUrl();
buildWorld();
bindEvents();
renderLobbySlots();
updateCamera(1);
requestAnimationFrame(animate);
