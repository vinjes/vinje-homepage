import * as THREE from 'three';
import { starPoints } from './star';
import { mountBrake } from './brake';
import { buildServiceScenes } from './services3d';
import { P, STOP_AT, TIMELINE, at, bump, easeSegment, local, span } from './timeline';
import { NODE_LOOK, PULSE, REPEL, SERVICE_GROUPS, buildWorld } from './world';

/*
 * Scroll-Experience: Ein sticky Canvas, dessen Zustand allein vom Scroll-Fortschritt p (0..1) abhängt.
 * Vorwärts und rückwärts laufen dadurch identisch. Zeitachse und Stationen: timeline.ts.
 * Ablauf: vinje-Stern → Knowledge Graph → Welt aus Clustern → unterer Teil (Leistungen, Ablauf, Über uns, Kontakt)
 * über derselben Bühne. Ebenen: Stern und innerer Graph (hier), äußere Welt (world.ts).
 */

type Vec3 = [number, number, number];
interface Pose {
  pos: Vec3;
  look: Vec3;
}

const FOV = 42;
const K = 9; // Cluster im inneren Graphen
// Glättung des Scroll-Fortschritts pro Sekunde (bildratenunabhängig)
const P_DAMP = 7;
// Einblenden eines Graph-Knotens bzw. Wachsen einer Kante
const RV = span('to-graph') * 0.3;
// Feste Orte in der Welt: Ablauf-Pfad, Vincent & Jesse
const PROCESS_C = new THREE.Vector3(-8, -27, 10);
const ABOUT_C = new THREE.Vector3(14, -30, 6);
const INK = new THREE.Color('#F7F6F2'); // Kern der Knoten und Stern: Paper-Weiß auf Schwarz (Visitenkarte)
const EDGE = new THREE.Color('#8A8884');
const SIGNAL = new THREE.Color('#C84B31'); // Akzent: Knoten unter der Maus und seine Kanten
// Art der Anfrage je Cluster (Tooltip beim Hover); Cluster 0–4 tragen die Beschriftungen aus Journey.astro
const CLUSTER_KIND = ['E-Mail', 'Anruf', 'Google-Bewertung', 'Termin', 'Lagerbestand', 'Bestellung', 'Rückfrage', 'Rechnung', 'Angebot'];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const fract = (x: number) => x - Math.floor(x);
// 0 außerhalb von [a, b], 1 in der Mitte
const win = (a: number, b: number, x: number) => Math.sin(Math.PI * clamp((x - a) / (b - a)));

// Deterministischer Zufall, damit Graph und Partikel bei jedem Laden gleich aussehen
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Graph {
  count: number;
  final: Float32Array; // Zielposition je Knoten (nach dem Ordnen)
  scatter: Float32Array; // Startposition (verstreut)
  size: Float32Array;
  tone: Float32Array; // 0 = Ink, 1 = Silber
  ring: Float32Array; // 1 = Hub mit Ring
  reveal: Float32Array; // Scroll-Wert, ab dem der Knoten erscheint
  cluster: Uint8Array;
  pairs: [number, number][];
  edges: Uint16Array; // Knotenpaare, nach Erscheinen sortiert (orderEdges)
  edgeReveal: Float32Array; // aufsteigend sortiert
}

function buildGraph(count: number, seed = 42): Graph {
  const rand = mulberry32(seed);
  const bell = () => rand() + rand() + rand() - 1.5;
  const R = 5.4;

  const centers: THREE.Vector3[] = [];
  for (let k = 0; k < K; k++) {
    const y = 1 - (k / (K - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = k * 2.399963;
    centers.push(new THREE.Vector3(Math.cos(th) * r * R, y * R * 0.8, Math.sin(th) * r * R * 0.6));
  }
  // Zwei Unterzentren je Cluster mit eigenem Hub: Cluster zeigen Struktur statt einer Wolke
  const subs = centers.flatMap((c) => [0, 1].map(() => c.clone().add(new THREE.Vector3(bell() * 1.7, bell() * 1.7, bell() * 1.2))));
  const subHub = new Array<number>(K * 2).fill(-1);

  const final = new Float32Array(count * 3);
  const scatter = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const tone = new Float32Array(count);
  const ring = new Float32Array(count);
  const reveal = new Float32Array(count);
  const cluster = new Uint8Array(count);
  const hubOf = new Uint16Array(count);

  for (let i = 0; i < count; i++) {
    const c = i % K;
    const si = c * 2 + (Math.floor(i / K) % 2);
    const isHub = subHub[si] < 0; // die ersten 2K Knoten sind die Hubs
    if (isHub) subHub[si] = i;
    hubOf[i] = subHub[si];
    cluster[i] = c;
    const sc = subs[si];
    const spread = isHub ? 0 : 0.9;
    final[i * 3] = sc.x + bell() * spread;
    final[i * 3 + 1] = sc.y + bell() * spread;
    final[i * 3 + 2] = sc.z + bell() * spread * 0.8;

    const u = rand() * 2 - 1;
    const th = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const rad = 7 + rand() * 4;
    scatter[i * 3] = Math.cos(th) * s * rad;
    scatter[i * 3 + 1] = u * rad;
    scatter[i * 3 + 2] = Math.sin(th) * s * rad;

    ring[i] = isHub ? 1 : 0;
    size[i] = isHub ? 0.3 : 0.032 + rand() ** 3 * 0.07;
    tone[i] = isHub ? 0 : 0.15 + rand() * 0.65;
    // Der Graph wächst im Übergang zur Graph-Station; dort steht er
    reveal[i] = isHub ? at('to-graph', 0.05 + rand() * 0.3) : lerp(at('to-graph', 0.15), at('graph', 0) - RV, rand());
  }

  const seen = new Set<number>();
  const pairs: [number, number][] = [];
  const add = (a: number, b: number | undefined) => {
    if (b === undefined || a === b) return;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const key = lo * count + hi;
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push([lo, hi]);
  };
  const d2 = (a: number, b: number) => {
    const dx = final[a * 3] - final[b * 3];
    const dy = final[a * 3 + 1] - final[b * 3 + 1];
    const dz = final[a * 3 + 2] - final[b * 3 + 2];
    return dx * dx + dy * dy + dz * dz;
  };

  // Kanten: Speichen zum Hub, 2 nächste Nachbarn im Cluster, selten ein Querverweis
  const members: number[][] = Array.from({ length: K }, () => []);
  for (let i = 0; i < count; i++) members[cluster[i]].push(i);
  for (let i = 0; i < count; i++) {
    if (!ring[i] && rand() < 0.6) add(i, hubOf[i]);
    const near = members[cluster[i]].filter((j) => j !== i).sort((a, b) => d2(i, a) - d2(i, b));
    add(i, near[0]);
    add(i, near[1]);
    if (!ring[i] && rand() < 0.06) {
      let best = -1;
      for (let j = 0; j < count; j++) if (cluster[j] !== cluster[i] && (best < 0 || d2(i, j) < d2(i, best))) best = j;
      add(i, best);
    }
  }
  // Rückgrat: beide Hubs eines Clusters verbunden, jeder Cluster mit seinen zwei nächsten Nachbar-Clustern
  for (let c = 0; c < K; c++) {
    add(subHub[c * 2], subHub[c * 2 + 1]);
    const order = [...Array(K).keys()]
      .filter((o) => o !== c)
      .sort((a, b) => centers[c].distanceToSquared(centers[a]) - centers[c].distanceToSquared(centers[b]));
    for (const o of order.slice(0, 2)) add(subHub[c * 2 + (o % 2)], subHub[o * 2 + (c % 2)]);
  }

  return {
    count, final, scatter, size, tone, ring, reveal, cluster, pairs,
    edges: new Uint16Array(0), edgeReveal: new Float32Array(0),
  };
}

// Kanten nach Erscheinen sortieren; erst nach allen Änderungen an reveal aufrufen
function orderEdges(g: Graph) {
  const list = g.pairs
    .map(([a, b]) => ({ a, b, r: Math.max(g.reveal[a], g.reveal[b]) + RV * 0.4 }))
    .sort((x, y) => x.r - y.r);
  g.edges = new Uint16Array(list.length * 2);
  g.edgeReveal = new Float32Array(list.length);
  list.forEach((e, i) => {
    g.edges[i * 2] = e.a;
    g.edges[i * 2 + 1] = e.b;
    g.edgeReveal[i] = e.r;
  });
}

// Kamera: feste Pose je Station (ruhiges Bild), Übergänge interpolieren zwischen den Stationen.
// Stationen des unteren Teils werden beim Start aus der Welt berechnet.
const POSES: Record<string, Pose> = {
  hero: { pos: [0, 0.4, 15.5], look: [0, 0, 0] },
  offer: { pos: [1.2, 0.2, 16.5], look: [1.2, 0, 0] }, // lose Anfragen treiben neben dem Text
  graph: { pos: [3.5, 0.6, 14], look: [0.5, 0, 0] }, // der ganze Graph neben dem Hero-Text
  contact: { pos: [-3.5, 0.6, 24], look: [-3.5, 0, 0] }, // zurück zum Kern
};
// Zwischenpunkte in Übergängen (Segment, Anteil 0..1, Pose)
const VIAS: { at: string; t: number; pose: Pose }[] = [
  { at: 'to-graph', t: 0.6, pose: { pos: [-1.8, 3.2, 7.5], look: [-0.5, 0, 0] } }, // Eintauchen in den Graphen
  { at: 'to-svc-mail', t: 0.5, pose: { pos: [-22, 14, 72], look: [-28, 6, -8] } }, // großer Herauszoom in die Welt
];

let KF: { p: number; pos: Vec3; look: Vec3 }[] = [];
function buildKeyframes() {
  const list: typeof KF = [];
  for (const s of TIMELINE) {
    const pose = POSES[s.id];
    if (s.kind !== 'station' || !pose) continue;
    // unterer Teil: Inhalt scrollt durch; das Bild steht, solange der Block die Bildschirmmitte füllt
    const [t0, t1] = s.flow ? [0.3, 0.7] : [0, 1];
    list.push({ p: at(s.id, t0), ...pose }, { p: at(s.id, t1), ...pose });
  }
  for (const v of VIAS) list.push({ p: at(v.at, v.t), ...v.pose });
  KF = list.sort((a, b) => a.p - b.p);
}

function keyframe(p: number, key: 'pos' | 'look', out: Vec3): Vec3 {
  let i = 0;
  while (i < KF.length - 2 && p > KF[i + 1].p) i++;
  const a = KF[i];
  const b = KF[i + 1];
  const t = b.p > a.p ? smooth(a.p, b.p, p) : 1;
  for (let k = 0; k < 3; k++) out[k] = lerp(a[key][k], b[key][k], t);
  return out;
}

function canvasTexture(draw: (g: CanvasRenderingContext2D) => void, px = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d');
  if (g) draw(g);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Runder Punkt statt Quadrat für Partikel
const dotTexture = () =>
  canvasTexture((g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.45, 'rgba(255,255,255,0.7)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  });

export function mountJourney(section: HTMLElement | null) {
  if (!section) return;
  const stage = section.querySelector<HTMLElement>('[data-stage]');
  const canvas = section.querySelector<HTMLCanvasElement>('[data-canvas]');
  if (!stage || !canvas) return;
  const lowerVeil = section.querySelector<HTMLElement>('[data-veil-lower]');
  const heroBits = (['by', 'h1', 'sub'] as const).map((k) => section.querySelector<HTMLElement>(`[data-hero-${k}]`));

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = window.matchMedia('(max-width: 767px)').matches;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true });
  } catch {
    // Kein WebGL: statische Darstellung über die CSS-Klasse
    section.classList.add('journey-static');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // Retina voll: Karten und Text in der 3D-Szene bleiben scharf
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 600);
  const world = new THREE.Group();
  scene.add(world);
  const dot = dotTexture();

  const graph = buildGraph(mobile ? 200 : 520);
  const N = graph.count;
  const nodePos = new Float32Array(N * 3);
  const nodeSize = new Float32Array(N);
  const nodeAlpha = new Float32Array(N);

  // vinje-Stern aus Partikeln: steht im ersten Bild und zerfällt im ersten Übergang (Positionen im Vertex-Shader)
  const S = mobile ? 1000 : 1600;
  const srand = mulberry32(5);
  const star2d = starPoints(S, srand);
  const starC = mobile ? new THREE.Vector3(0, 8.2, 0) : new THREE.Vector3(4.4, 0.4, 0);
  const starH = mobile ? 4.6 : 5.4;
  const starFrom = new Float32Array(S * 3);
  const starTo = new Float32Array(S * 3);
  const starCore = new Float32Array(S * 3); // Station offer: der Stern wird zur Kugel aus Licht (der Assistent)
  const starDelay = new Float32Array(S);
  const starSize = new Float32Array(S);
  for (let i = 0; i < S; i++) {
    const x = star2d[i * 2] * starH;
    const y = star2d[i * 2 + 1] * starH;
    const z = (srand() * 2 - 1) * 0.25;
    starFrom.set([x, y, z], i * 3);
    const d = new THREE.Vector3(x, y, z + (srand() - 0.5) * 2).normalize().multiplyScalar(2 + srand() * 7);
    starTo.set([x + d.x + (srand() - 0.5) * 3, y + d.y + (srand() - 0.5) * 3, z + d.z + (srand() - 0.5) * 4], i * 3);
    // Fibonacci-Kugel, ein Teil leicht im Inneren
    const fy = 1 - ((i + 0.5) / S) * 2;
    const fr = Math.sqrt(1 - fy * fy);
    const rad = (mobile ? 1.7 : 2.5) * (srand() < 0.8 ? 1 + (srand() - 0.5) * 0.06 : 0.35 + srand() * 0.5);
    starCore.set([Math.cos(i * 2.39996) * fr * rad, fy * rad, Math.sin(i * 2.39996) * fr * rad], i * 3);
    starDelay[i] = srand();
    starSize[i] = 0.05 + srand() ** 2 * 0.06;
  }
  const uPx = { value: 1 };
  const uFar = { value: 30 };
  const shared = {
    uPx,
    uFar,
    uFocus: { value: 15 },
    uPush: { value: 0 },
    uRayO: { value: new THREE.Vector3() },
    uRayD: { value: new THREE.Vector3(0, 0, -1) },
  };
  const uTime = { value: 0 };
  const uDim = { value: 0 }; // 0..1: Hover aktiv, alles außer Knoten und Nachbarn tritt zurück
  const starU = { uT: { value: 0 }, uOut: { value: 0 }, uTime: { value: 0 }, uPx, uInk: { value: INK } };
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starFrom, 3));
  starGeo.setAttribute('aTo', new THREE.BufferAttribute(starTo, 3));
  starGeo.setAttribute('aCore', new THREE.BufferAttribute(starCore, 3));
  starGeo.setAttribute('aDelay', new THREE.BufferAttribute(starDelay, 1));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  const starGroup = new THREE.Group();
  starGroup.position.copy(starC);
  starGroup.add(
    new THREE.Points(
      starGeo,
      new THREE.ShaderMaterial({
        uniforms: starU,
        vertexShader: `
          attribute vec3 aTo;
          attribute vec3 aCore;
          attribute float aDelay;
          attribute float aSize;
          uniform float uT;
          uniform float uOut;
          uniform float uTime;
          uniform float uPx;
          varying float vA;
          varying float vK;
          void main() {
            float k = clamp((uT - aDelay * 0.3) / 0.7, 0.0, 1.0);
            k = k * k * (3.0 - 2.0 * k);
            // Stern → Kugel: die Punkte fliegen erst deutlich nach außen (Richtung aTo) und sammeln sich dann zur Kugel
            float burst = sin(3.14159 * k) * 0.75;
            float o = clamp((uOut - aDelay * 0.4) / 0.6, 0.0, 1.0);
            o = o * o * (3.0 - 2.0 * o);
            // Kugel dreht sich und atmet leicht
            float a = uTime * 0.35;
            vec3 c = vec3(cos(a) * aCore.x + sin(a) * aCore.z, aCore.y, -sin(a) * aCore.x + cos(a) * aCore.z) * (1.0 + 0.03 * sin(uTime * 1.3 + aDelay * 6.0));
            vec3 p = mix(mix(position, c, k) + (aTo - position) * burst, aTo, o);
            p.xy += 0.025 * vec2(sin(uTime * 0.8 + aDelay * 40.0), cos(uTime * 0.7 + aDelay * 31.0));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = aSize * (1.0 + 0.6 * k) * uPx / -mv.z;
            gl_Position = projectionMatrix * mv;
            // Rückseite der Kugel dunkler: Tiefe
            vA = (1.0 - smoothstep(0.4, 1.0, o)) * mix(1.0, 0.45 + 0.55 * smoothstep(-2.5, 2.5, c.z), k);
            vK = k;
          }`,
        fragmentShader: `
          uniform vec3 uInk;
          varying float vA;
          varying float vK;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            // Stern im Hero wie bisher (volle Punkte), als Kugel feine Lichtpunkte mit Hof
            float a = mix(1.0 - smoothstep(0.3, 0.5, d), (1.0 - smoothstep(0.15, 0.3, d)) + 0.35 * exp(-d * 9.0), vK) * vA;
            if (a < 0.01) discard;
            gl_FragColor = vec4(uInk, a);
            #include <colorspace_fragment>
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  world.add(starGroup);

  orderEdges(graph);

  // Kamera-Stationen des unteren Teils, abhängig von der Welt
  const sh = mobile ? 0 : -4.5;
  const near = (c: THREE.Vector3, d: number): Pose => ({ look: [c.x + sh, c.y, c.z], pos: [c.x + sh, c.y + d * 0.08, c.z + d] });
  // Leistungen: 3D-Szenen (services3d.ts) vor den drei Cluster-Gruppen; Desktop rechts neben dem Text, mobil oberhalb
  const svc = buildServiceScenes(SERVICE_GROUPS, mobile);
  world.add(svc.group);
  const SVC = ['svc-mail', 'svc-forecast', 'svc-dash'];
  const SVC_NEIGHBORS = SVC.map((id) => {
    const i = TIMELINE.findIndex((x) => x.id === id);
    return [TIMELINE[i - 1].id, TIMELINE[i + 1].id];
  });
  SVC.forEach((id, k) => {
    const c = svc.centers[k];
    POSES[id] = mobile
      ? { look: [c.x, c.y - 2.4, c.z], pos: [c.x, c.y - 1.8, c.z + 9.5] } // mobil skaliert syncCamera den Abstand hoch (zMul)
      : { look: [c.x - 3.9, c.y, c.z], pos: [c.x - 3.9, c.y + 0.4, c.z + 12.5] }; // Szene füllt die rechte Hälfte
  });
  POSES.details = near(SERVICE_GROUPS[1], 46); // weiter Blick über die Welt hinter den Detail-Karten
  POSES.process = near(PROCESS_C, 20);
  POSES.about = near(ABOUT_C, 14);
  // Mobil: Motive mittig und oberhalb des Textblocks
  if (mobile) POSES.contact = { pos: [0, -1, 24], look: [0, -2, 0] };
  // Posteingang (Knoten 0): Desktop rechts neben dem Text, mobil oberhalb davon (fitMobile)
  const [hx, hy, hz] = graph.final.subarray(0, 3);
  const [ox, oy] = mobile ? [0, -3] : [-1.3, 0];
  POSES.inbox = { look: [hx + ox, hy + oy, hz], pos: [hx + ox, hy + oy + 0.4, hz + 6.5] };
  /*
   * Mobil hängen die Textblöcke unten und sind je nach Gerät verschieden hoch. Stern (hero), Kugel (offer) und
   * Posteingang (inbox) kommen deshalb genau in die freie Lücke darüber, statt unter Kopfzeile oder Text zu rutschen.
   */
  const sceneEl = (id: string) => section.querySelector<HTMLElement>(`[data-scene="${id}"]`);
  const textTop = (el: HTMLElement | null, h: number) => (el ? h - parseFloat(getComputedStyle(el).bottom) - el.offsetHeight : h / 2);
  let starR = 0;
  for (let i = 0; i < S * 3; i += 3) starR = Math.max(starR, Math.abs(starFrom[i]), Math.abs(starFrom[i + 1]));
  const fitMobile = (h: number, aspect: number) => {
    const zMul = Math.max(1, 0.9 / aspect);
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const head = document.querySelector('header')?.offsetHeight ?? 64;
    // Motiv mit Weltradius R in die Lücke [top, bottom] (px) setzen: Radius höchstens maxR px; liefert Blickhöhe und Abstand
    const fit = (top: number, bottom: number, R: number, maxR: number, cy: number) => {
      const kPx = Math.min(maxR, Math.max(18, ((bottom - top) / 2) * 0.82)) / R;
      return { y: cy - (h / 2 - (top + bottom) / 2) / kPx, d: h / (2 * kPx * tan) / zMul };
    };
    // Hero: Stage liegt im ersten Bild noch unter der Kopfzeile, die Lücke beginnt also oben an der Stage
    const hero = fit(12, textTop(sceneEl('hero'), h) - 12, starR, 82, starC.y);
    POSES.hero = { pos: [0, hero.y + 0.4, hero.d], look: [0, hero.y, 0] };
    const offer = fit(head, textTop(sceneEl('offer'), h), 1.8, 62, starC.y); // Kugelradius 1,7 plus Atmen und Punktgröße
    POSES.offer = { pos: [0, offer.y, offer.d], look: [0, offer.y, 0] };
    // Posteingang: Abstand bleibt, nur die Höhe wandert in die Mitte der Lücke
    const kIn = h / (2 * 6.5 * zMul * tan);
    const yIn = hy - (h / 2 - (head + textTop(sceneEl('inbox'), h)) / 2) / kIn;
    POSES.inbox = { look: [hx, yIn, hz], pos: [hx, yIn + 0.4, hz + 6.5] };
    buildKeyframes();
  };
  buildKeyframes();

  // Knoten: flache Punkte wie in einem Netzplan (NODE_LOOK in world.ts); Hover hebt Knoten und Nachbarn hervor
  const nodeHi = new Float32Array(N); // 0 normal, 1 Nachbar, 2 unter der Maus
  const nodePh = new Float32Array(N).map((_, i) => (i * 1.37) % 6.283);
  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePos, 3));
  nodeGeo.setAttribute('aSize', new THREE.BufferAttribute(nodeSize, 1));
  nodeGeo.setAttribute('aAlpha', new THREE.BufferAttribute(nodeAlpha, 1));
  nodeGeo.setAttribute('aTone', new THREE.BufferAttribute(graph.tone, 1));
  nodeGeo.setAttribute('aRing', new THREE.BufferAttribute(graph.ring, 1));
  nodeGeo.setAttribute('aHi', new THREE.BufferAttribute(nodeHi, 1));
  nodeGeo.setAttribute('aPh', new THREE.BufferAttribute(nodePh, 1));
  const nodeMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, uTime, uDim, uInk: { value: INK }, uSilver: { value: EDGE }, uAccent: { value: SIGNAL } },
    vertexShader: `
      attribute float aSize;
      attribute float aAlpha;
      attribute float aTone;
      attribute float aRing;
      attribute float aHi;
      attribute float aPh;
      uniform float uPx;
      uniform float uFar;
      uniform float uFocus;
      uniform float uDim;
      varying float vA;
      varying float vTone;
      varying float vRing;
      varying float vBlur;
      varying float vPh;
      varying float vHi;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float z = -mv.z;
        float blur = clamp(abs(z - uFocus) / uFocus * 1.3, 0.0, 1.0);
        float s = aSize * (aRing > 0.5 ? 1.0 : 1.1) * uPx / z * (1.0 + 0.7 * step(1.5, aHi));
        gl_PointSize = clamp(s, 2.0, 30.0); // nah vor der Kamera kein großer Ball, sondern ein Punkt
        gl_Position = projectionMatrix * mv;
        // fern: blasser; sehr nah vor der Kamera: ausblenden statt großer Flecken; Hover: Unbeteiligte treten zurück
        vA = aAlpha * min(1.0, s / 2.5) * mix(1.0, 0.25, smoothstep(uFar * 0.45, uFar, z)) * smoothstep(1.2, 4.5, z) * (1.0 - 0.4 * blur);
        vA *= mix(1.0, aHi > 0.5 ? 1.25 : 0.22, uDim);
        vTone = aHi > 0.5 ? 0.0 : aTone;
        vRing = aRing;
        vBlur = blur;
        vPh = aPh;
        vHi = aHi;
      }`,
    fragmentShader: `
      uniform vec3 uInk;
      uniform vec3 uSilver;
      uniform vec3 uAccent;
      uniform float uTime;
      varying float vA;
      varying float vTone;
      varying float vRing;
      varying float vBlur;
      varying float vPh;
      varying float vHi;
      ${NODE_LOOK}
      void main() {
        vec3 L = nodeLook(gl_PointCoord, vRing, vBlur, vPh, uTime);
        float v = L.x * L.y + L.z;
        if (v * vA < 0.004) discard;
        vec3 col = vHi > 1.5 ? mix(uAccent, uInk, 0.25 * L.x * L.y) : mix(uInk, uSilver, vTone);
        gl_FragColor = vec4(col * v, vA);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  world.add(new THREE.Points(nodeGeo, nodeMat));

  // Verbindungen (Reihenfolge nach Erscheinen, drawRange steuert Sichtbarkeit, jede Kante wächst von a nach b).
  // Lichtimpulse wandern entlang u; Kanten am Knoten unter der Maus leuchten im Akzent.
  const E = graph.edgeReveal.length;
  const edgePos = new Float32Array(E * 6);
  const edgeU = new Float32Array(E * 2).map((_, k) => k % 2);
  const edgePh = new Float32Array(E * 2).map((_, k) => ((k >> 1) * 0.618) % 1);
  const edgeHi = new Float32Array(E * 2);
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePos, 3));
  edgeGeo.setAttribute('aU', new THREE.BufferAttribute(edgeU, 1));
  edgeGeo.setAttribute('aPh', new THREE.BufferAttribute(edgePh, 1));
  edgeGeo.setAttribute('aHi', new THREE.BufferAttribute(edgeHi, 1));
  const edgeMat = new THREE.ShaderMaterial({
    uniforms: { uFar, uTime, uDim, uColor: { value: EDGE.clone() }, uInk: { value: INK }, uAccent: { value: SIGNAL }, uOpacity: { value: 0.42 }, uFlow: { value: 1 } },
    vertexShader: `
      attribute float aU;
      attribute float aPh;
      attribute float aHi;
      uniform float uFar;
      varying float vF;
      varying float vU;
      varying float vPh;
      varying float vHi;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float z = -mv.z;
        vF = mix(1.0, 0.2, smoothstep(uFar * 0.45, uFar, z)) * smoothstep(1.2, 4.5, z);
        vU = aU;
        vPh = aPh;
        vHi = aHi;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uInk;
      uniform vec3 uAccent;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uDim;
      uniform float uFlow;
      varying float vF;
      varying float vU;
      varying float vPh;
      varying float vHi;
      ${PULSE}
      void main() {
        float pl = pulse(vU, vPh, uTime) * uFlow;
        vec3 col = mix(uColor, uInk, pl);
        float a = uOpacity * vF * (1.0 + 2.2 * pl);
        col = mix(col, uAccent, vHi * uDim);
        a *= mix(1.0, vHi > 0.5 ? 2.6 : 0.25, uDim);
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  world.add(new THREE.LineSegments(edgeGeo, edgeMat));

  // Kanten am Posteingang (Knoten 0): beim Zoom fließen alle Datenströme dorthin
  const inboxEdges: number[] = [];
  for (let e = 0; e < E; e++) if (graph.edges[e * 2] === 0 || graph.edges[e * 2 + 1] === 0) inboxEdges.push(e);

  // Datenströme auf den Kanten
  const FLOW = mobile ? 50 : 180;
  const flowPos = new Float32Array(FLOW * 3);
  const flowOff = new Float32Array(FLOW);
  const flowSpd = new Float32Array(FLOW);
  const flowSel = new Float32Array(FLOW);
  const frand = mulberry32(99);
  for (let i = 0; i < FLOW; i++) {
    flowOff[i] = frand();
    flowSpd[i] = 0.04 + frand() * 0.08;
    flowSel[i] = frand();
  }
  const flowGeo = new THREE.BufferGeometry();
  flowGeo.setAttribute('position', new THREE.BufferAttribute(flowPos, 3));
  const flowMat = new THREE.PointsMaterial({ color: 0xf7f6f2, size: 0.07, map: dot, transparent: true, opacity: 0, depthWrite: false });
  world.add(new THREE.Points(flowGeo, flowMat));

  // Hintergrund-Partikel (Anrufe, Dokumente): treiben ungeordnet und verschmelzen später mit den Knoten
  const DUST = mobile ? 140 : 300;
  const drand = mulberry32(7);
  const dustPos = new Float32Array(DUST * 3);
  const dustChaos = new Float32Array(DUST * 3);
  const dustPh = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) {
    dustChaos[i * 3] = (drand() * 2 - 1) * 8;
    dustChaos[i * 3 + 1] = (drand() * 2 - 1) * 4.5;
    dustChaos[i * 3 + 2] = (drand() * 2 - 1) * 3;
    dustPh[i] = drand() * Math.PI * 2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ color: 0xb4b2ac, size: 0.12, map: dot, transparent: true, opacity: 0, depthWrite: false });
  const dustPts = new THREE.Points(dustGeo, dustMat);
  world.add(dustPts);

  // Vincent & Jesse: zwei verbundene Knoten bei „Über uns“; ihre Fotos wachsen darauf und fliegen in die Karten (syncPeople)
  const PEOPLE = [ABOUT_C.clone().add(new THREE.Vector3(-2.4, 2.3, 0)), ABOUT_C.clone().add(new THREE.Vector3(0.8, 2.8, 0))]; // über den Karten, damit die Fotos frei stehen, bevor sie hineinfliegen
  const peopleGeo = new THREE.BufferGeometry().setFromPoints(PEOPLE);
  const peopleMat = new THREE.PointsMaterial({ color: 0xf7f6f2, size: 0.45, map: dot, transparent: true, opacity: 0, depthWrite: false });
  const peopleLineMat = new THREE.LineBasicMaterial({ color: EDGE, transparent: true, opacity: 0 });
  world.add(new THREE.Points(peopleGeo, peopleMat), new THREE.Line(peopleGeo, peopleLineMat));

  // Äußere Welt (world.ts): mehrere tausend Knoten, komplett im Vertex-Shader
  const outer = buildWorld(mobile ? 700 : 1800, mulberry32(23), shared);
  world.add(...outer.objects);

  // Overlay-Texte je Station: Einblenden am Ende des Übergangs davor, Ausblenden am Anfang des Übergangs danach
  const scenes = Array.from(section.querySelectorAll<HTMLElement>('[data-scene]')).map((el) => {
    const id = el.dataset.scene ?? '';
    const i = TIMELINE.findIndex((s) => s.id === id);
    const prev = TIMELINE[i - 1];
    const next = TIMELINE[i + 1];
    const [p0, p1] = P[id];
    return {
      el,
      id,
      a: prev ? p0 - span(prev.id) * 0.3 : p0 - 1,
      b: p0,
      c: next ? p1 : 2,
      d: next ? p1 + span(next.id) * (id === 'hero' ? 0.5 : 0.3) : 3,
      focusables: Array.from(el.querySelectorAll<HTMLElement>('a, button')),
      on: null as boolean | null, // erster Frame schreibt immer
    };
  });

  // Beschriftungen an Knoten; Texte der Stationen dürfen sie nicht überdecken (Rechtecke beim Resize gemessen)
  const labels = Array.from(section.querySelectorAll<HTMLElement>('[data-node-label]')).map((el) => ({ el, i: Number(el.dataset.nodeLabel), w: 0 }));
  const textEls = Array.from(section.querySelectorAll<HTMLElement>('[data-scene="graph"], [data-scene="inbox"]'));
  let textRects: DOMRect[] = [];
  const measureLabels = () => {
    textRects = textEls.map((el) => el.getBoundingClientRect());
    for (const l of labels) l.w = l.el.offsetWidth;
  };
  const steps = Array.from(section.querySelectorAll<HTMLElement>('[data-step]'));
  const lv = new THREE.Vector3();
  const syncLabels = (p: number) => {
    const vis = tw('labelsIn', p) * (1 - tw('labelsOut', p));
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    for (const l of labels) {
      let a = vis * nodeAlpha[l.i];
      if (a > 0.001) {
        lv.fromArray(nodePos, l.i * 3).applyMatrix4(world.matrixWorld).project(camera);
        const x = (lv.x * 0.5 + 0.5) * w;
        const y = (-lv.y * 0.5 + 0.5) * h;
        const hit = textRects.some((r) => x + 14 + l.w > r.left - 8 && x < r.right + 8 && y + 20 > r.top && y - 20 < r.bottom);
        if (lv.z > 1 || hit || x < 0 || x + l.w > w || y < 0 || y > h) a = 0;
        // im Posteingang tritt alles außer dem Posteingang zurück
        else if (l.i > 0) a *= 1 - 0.8 * focus(p);
        css(l.el, 'transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
      }
      css(l.el, 'opacity', a > 0.001 ? String(a) : '0');
    }
    // Schritte im Posteingang: einer nach dem anderen, der erste steht schon beim Ankommen
    steps.forEach((el, k) => css(el, 'opacity', String(0.15 + 0.85 * smooth(at('inbox', -0.15 + k * 0.25), at('inbox', -0.05 + k * 0.25), p))));
  };

  // Fotos fliegen nur, wenn die Karten neben dem Bild stehen (zweispaltig ab 1024px); sonst zeigen die Karten ihre Fotos wie immer
  const flyers = Array.from(section.querySelectorAll<HTMLElement>('[data-person-fly]'));
  const cardImgs = Array.from(section.querySelectorAll<HTMLElement>('[data-person]'));
  const wide = window.matchMedia('(min-width: 1024px)');
  const FLY = 72; // Ausgangsgröße der Flug-Fotos in px (CSS .journey-people img)
  const pv = new THREE.Vector3();
  const syncPeople = (p: number) => {
    const show = tw('peopleIn', p);
    peopleMat.opacity = show;
    peopleLineMat.opacity = 0.6 * show;
    const on = wide.matches && !reduced;
    const grow = tw('peopleGrow', p);
    const fly = on ? tw('peopleFly', p) : 1;
    const landed = fly >= 0.999;
    flyers.forEach((el, k) => {
      const card = cardImgs[k];
      if (!card) return;
      css(card, 'opacity', landed ? '1' : '0');
      const a = on && !landed ? grow : 0;
      css(el, 'opacity', a > 0.001 ? String(Math.min(1, a * 1.5)) : '0');
      if (a <= 0.001) return;
      pv.copy(PEOPLE[k]).applyMatrix4(world.matrixWorld).project(camera);
      const nx = (pv.x * 0.5 + 0.5) * canvas.clientWidth;
      const ny = (-pv.y * 0.5 + 0.5) * canvas.clientHeight;
      const r = card.getBoundingClientRect();
      const sz = lerp(lerp(10, FLY, grow), r.width, fly);
      const x = lerp(nx, r.left + r.width / 2, fly) - sz / 2;
      const y = lerp(ny, r.top + r.height / 2, fly) - sz / 2;
      css(el, 'transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(sz / FLY).toFixed(3)})`);
    });
  };

  const svcPanels = Array.from(section.querySelectorAll<HTMLElement>('[data-svc-panel]'));
  const svcRail = section.querySelector<HTMLElement>('[data-svc-rail]');
  const svcFill = section.querySelector<HTMLElement>('[data-svc-fill]');
  const svcSteps = Array.from(section.querySelectorAll<HTMLElement>('[data-svc-step]'));

  let fov = FOV;
  const resize = () => {
    // Canvas statt Stage messen: im statischen Modus enthält die Stage auch die Texte
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (mobile) fitMobile(h, w / h);
    uPx.value = renderer.domElement.height / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
  };

  // Zeitpunkte (p) der einzelnen Abläufe, aus der Zeitachse abgeleitet
  const T = {
    star: [at('hero', 0.35), at('to-offer', 0.85)],
    starOut: [at('to-graph', 0), at('to-graph', 0.5)],
    hero: [at('hero', 0.15), at('to-offer', 0.4)],
    dustIn: [at('to-offer', 0.25), at('to-offer', 0.9)],
    org: [at('to-graph', 0), at('graph', 0)],
    dustMerge: [at('to-graph', 0.05), at('graph', 0) - RV * 0.3],
    dustOut: [at('to-graph', 0.3), at('graph', 0)],
    flowIn: [at('to-graph', 0.6), at('graph', 0)],
    calm: [at('to-svc-mail', 0), at('to-svc-mail', 0.6)],
    lowerVeil: [at('to-lower', 0.5), at('details', 0.1)],
    // ab den Detail-Karten: Graph tritt hinter Karten und Texte zurück
    quiet: [at('details', 0.5), at('process', 0.2)],
    // Posteingang im Fokus: an, solange die Kamera davor steht
    focusIn: [at('to-inbox', 0.4), at('inbox', 0)],
    focusOut: [at('to-svc-mail', 0), at('to-svc-mail', 0.3)],
    labelsIn: [at('to-graph', 0.85), at('graph', 0)],
    labelsOut: [at('to-svc-mail', 0), at('to-svc-mail', 0.25)],
    // Hover über dem Graphen: solange er steht
    hoverIn: [at('to-graph', 0.8), at('graph', 0)],
    hoverOut: [at('to-svc-mail', 0), at('to-svc-mail', 0.2)],
    // Vincent & Jesse: Knoten erscheinen, Fotos wachsen, wenn die Kamera ankommt (steht ab about 0.3), dann Flug in die Karten
    peopleIn: [at('process', 0.6), at('about', 0)],
    peopleGrow: [at('about', 0.1), at('about', 0.3)],
    peopleFly: [at('about', 0.33), at('about', 0.5)],
  } satisfies Record<string, [number, number]>;
  const tw = (k: keyof typeof T, p: number) => smooth(T[k][0], T[k][1], p);
  const focus = (p: number) => tw('focusIn', p) * (1 - tw('focusOut', p));

  // Knotenpositionen: ordnen sich von verstreut zu Clustern
  nodeSize.set(graph.size);
  // Ausweichen vor der Maus wie im Shader (REPEL in world.ts), hier auf der CPU, damit die Kanten mitgehen; schwächer, damit Knoten greifbar bleiben
  const ro = shared.uRayO.value;
  const rd = shared.uRayD.value;
  const repel = (j: number, k: number) => {
    const vx = nodePos[j] - ro.x;
    const vy = nodePos[j + 1] - ro.y;
    const vz = nodePos[j + 2] - ro.z;
    const t = Math.max(0, vx * rd.x + vy * rd.y + vz * rd.z);
    const ox = vx - rd.x * t;
    const oy = vy - rd.y * t;
    const oz = vz - rd.z * t;
    const d = Math.hypot(ox, oy, oz) || 1e-4;
    const R = t * 0.075 + 0.2;
    const f = (k * R * 0.8 * Math.exp(-(d * d) / (R * R))) / d;
    nodePos[j] += ox * f;
    nodePos[j + 1] += oy * f;
    nodePos[j + 2] += oz * f;
  };
  const syncNodes = (p: number, t: number) => {
    const org = tw('org', p);
    const push = shared.uPush.value * 0.35;
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      const drift = Math.sin(t * 0.6 + i) * 0.06;
      nodePos[j] = lerp(graph.scatter[j], graph.final[j], org) + drift;
      nodePos[j + 1] = lerp(graph.scatter[j + 1], graph.final[j + 1], org) + drift * 0.7;
      nodePos[j + 2] = lerp(graph.scatter[j + 2], graph.final[j + 2], org) + drift * 0.5;
      nodeAlpha[i] = smooth(graph.reveal[i], graph.reveal[i] + RV, p);
      if (push > 0.001 && nodeHi[i] < 1.5) repel(j, push);
    }
    nodeSize[0] = graph.size[0] * (1 + 0.8 * focus(p));
    nodeGeo.attributes.aSize.needsUpdate = true;
    nodeGeo.attributes.position.needsUpdate = true;
    nodeGeo.attributes.aAlpha.needsUpdate = true;
  };

  const syncEdges = (p: number) => {
    let revealed = 0;
    while (revealed < E && graph.edgeReveal[revealed] <= p) revealed++;
    for (let e = 0; e < revealed; e++) {
      const a = graph.edges[e * 2] * 3;
      const b = graph.edges[e * 2 + 1] * 3;
      const grow = smooth(graph.edgeReveal[e], graph.edgeReveal[e] + RV * 0.8, p);
      const o = e * 6;
      for (let c = 0; c < 3; c++) {
        edgePos[o + c] = nodePos[a + c];
        edgePos[o + 3 + c] = lerp(nodePos[a + c], nodePos[b + c], grow);
      }
    }
    edgeGeo.setDrawRange(0, revealed * 2);
    edgeGeo.attributes.position.needsUpdate = true;
    return revealed;
  };

  const syncDust = (p: number, t: number) => {
    dustMat.opacity = 0.6 * tw('dustIn', p) * (1 - tw('dustOut', p));
    dustPts.visible = dustMat.opacity > 0.001;
    if (!dustPts.visible) return; // Staub lebt nur im ersten Übergang
    const m = tw('dustMerge', p);
    for (let i = 0; i < DUST; i++) {
      const j = i * 3;
      const ph = dustPh[i];
      const target = (i % N) * 3;
      dustPos[j] = lerp(dustChaos[j] + Math.sin(t * 0.5 + ph) * 0.7, nodePos[target], m);
      dustPos[j + 1] = lerp(dustChaos[j + 1] + Math.cos(t * 0.45 + ph * 1.3) * 0.7, nodePos[target + 1], m);
      dustPos[j + 2] = lerp(dustChaos[j + 2] + Math.sin(t * 0.35 + ph * 0.7) * 0.8, nodePos[target + 2], m);
    }
    dustGeo.attributes.position.needsUpdate = true;
  };

  const syncFlow = (p: number, t: number, revealed: number) => {
    flowMat.opacity = 0.8 * tw('flowIn', p) * (1 - tw('quiet', p) * 0.8);
    const n = Math.max(1, revealed);
    const toInbox = inboxEdges.length > 0 && focus(p) > 0.5;
    for (let k = 0; k < FLOW; k++) {
      const e = toInbox ? inboxEdges[Math.floor(flowSel[k] * inboxEdges.length)] : Math.floor(flowSel[k] * n) % n;
      let a = graph.edges[e * 2] * 3;
      let b = graph.edges[e * 2 + 1] * 3;
      if (toInbox && a === 0) [a, b] = [b, a]; // Mails laufen in den Posteingang hinein
      const u = fract(flowOff[k] + t * flowSpd[k]);
      for (let c = 0; c < 3; c++) flowPos[k * 3 + c] = lerp(nodePos[a + c], nodePos[b + c], u);
    }
    flowGeo.attributes.position.needsUpdate = true;
  };

  const look: Vec3 = [0, 0, 0];
  const pos: Vec3 = [0, 0, 0];
  const syncCamera = (p: number) => {
    const aspect = camera.aspect || 1;
    // Desktop: an Leistung 01 so weit zurück, dass Eingang bis Ablage auch auf schmaleren Bildschirmen ganz drauf sind
    const svcFit = smooth(at('to-svc-mail', 0.3), at('svc-mail', 0), p) * (1 - smooth(at('svc-mail', 1), at('to-svc-forecast', 0.6), p));
    const zMul = mobile ? Math.max(1, 0.9 / aspect) : lerp(1, Math.max(1, 1.72 / aspect), svcFit);
    keyframe(p, 'look', look);
    keyframe(p, 'pos', pos);
    // Dolly-Zoom im ersten Übergang (Brennweite gegen Kamerafahrt), umgekehrt beim großen Herauszoom
    const f = FOV + 16 * bump('to-graph', p) + 12 * bump('to-inbox', p) - 16 * bump('to-svc-mail', p);
    if (f !== fov) {
      fov = f;
      camera.fov = f;
      camera.updateProjectionMatrix();
      uPx.value = renderer.domElement.height / 2 / Math.tan(THREE.MathUtils.degToRad(f / 2));
    }
    const k = zMul * (Math.tan(THREE.MathUtils.degToRad(FOV / 2)) / Math.tan(THREE.MathUtils.degToRad(f / 2)));
    camera.position.set(
      look[0] + (pos[0] - look[0]) * k + pointer.x * 0.3,
      look[1] + (pos[1] - look[1]) * k - pointer.y * 0.2,
      look[2] + (pos[2] - look[2]) * k,
    );
    camera.lookAt(look[0], look[1], look[2]);
    shared.uFocus.value = Math.hypot(camera.position.x - look[0], camera.position.y - look[1], camera.position.z - look[2]);
    uFar.value = camera.position.distanceTo(world.position) + 10;
  };

  // Styles nur bei Änderung schreiben: spart Style-Neuberechnung in jedem Frame
  const lastCss = new WeakMap<HTMLElement, Record<string, string>>();
  const css = (el: HTMLElement, k: 'opacity' | 'transform', v: string) => {
    let c = lastCss.get(el);
    if (!c) lastCss.set(el, (c = {}));
    if (c[k] !== v) el.style[k] = c[k] = v;
  };

  const syncOverlay = (p: number) => {
    for (const s of scenes) {
      const a = smooth(s.a, s.b, p) * (1 - smooth(s.c, s.d, p));
      css(s.el, 'opacity', String(a));
      if (s.id !== 'hero') css(s.el, 'transform', `translateY(${(1 - a) * 16}px)`);
      const on = a > 0.5;
      if (on !== s.on) {
        // Ausgeblendete Szenen: nicht klickbar und nicht per Tab erreichbar
        s.on = on;
        s.el.style.pointerEvents = on ? 'auto' : 'none';
        for (const f of s.focusables) f.tabIndex = on ? 0 : -1;
      }
    }
    // Hero reagiert auf den ersten Scroll: Überschrift zoomt in die Tiefe, Subline gleitet seitlich weg
    const hu = tw('hero', p);
    const [by, h1, sub] = heroBits;
    if (by) css(by, 'transform', `translateY(${-hu * 24}px)`);
    if (h1) css(h1, 'transform', `scale(${1 + hu * 0.35})`);
    if (sub) css(sub, 'transform', `translateX(${-hu * 90}px)`);
    // Stufen-Balken: füllt sich von Leistung 01 bis 03 (Mitte der Stationen = Text in Bildmitte)
    if (svcRail && svcFill) {
      const f = clamp((p - at('svc-mail', 0.4)) / (at('svc-dash', 0.4) - at('svc-mail', 0.4)));
      css(svcRail, 'opacity', String(smooth(at('to-svc-mail', 0.8), at('svc-mail', 0.1), p) * (1 - smooth(at('svc-dash', 0.9), at('to-lower', 0.5), p))));
      css(svcFill, 'transform', `scaleY(${f})`);
      svcSteps.forEach((el, k) => el.classList.toggle('is-on', f >= k / 2 - 0.001));
    }
    if (lowerVeil) css(lowerVeil, 'opacity', String(tw('lowerVeil', p)));
    css(renderer.domElement, 'opacity', String(1 - 0.55 * tw('quiet', p)));

  };

  // Hover wie in Obsidian: nächster Knoten am Mauszeiger leuchtet im Akzent, Nachbarn und Kanten heben sich ab, der Rest tritt zurück
  const nbrs: number[][] = Array.from({ length: N }, () => []);
  for (const [a, b] of graph.pairs) {
    nbrs[a].push(b);
    nbrs[b].push(a);
  }
  const tip = section.querySelector<HTMLElement>('[data-node-tip]');
  let hovered = -1;
  const hv = new THREE.Vector3();
  const setHover = (i: number) => {
    if (i === hovered) return;
    hovered = i;
    nodeHi.fill(0);
    edgeHi.fill(0);
    if (i >= 0) {
      nodeHi[i] = 2;
      for (const j of nbrs[i]) nodeHi[j] = 1;
      for (let e = 0; e < E; e++) if (graph.edges[e * 2] === i || graph.edges[e * 2 + 1] === i) edgeHi[e * 2] = edgeHi[e * 2 + 1] = 1;
      if (tip) tip.textContent = `${CLUSTER_KIND[graph.cluster[i]]} · ${nbrs[i].length} Verbindungen`;
    }
    nodeGeo.attributes.aHi.needsUpdate = true;
    edgeGeo.attributes.aHi.needsUpdate = true;
  };
  const syncHover = (p: number, dt: number) => {
    const on = tw('hoverIn', p) * (1 - tw('hoverOut', p)) > 0.5 && pointer.free;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    let best = -1;
    let bd = 34 * 34;
    if (on) {
      const mx = (pointer.tx * 0.5 + 0.5) * w;
      const my = (pointer.ty * 0.5 + 0.5) * h;
      for (let i = 0; i < N; i++) {
        if (nodeAlpha[i] < 0.5) continue;
        hv.fromArray(nodePos, i * 3).applyMatrix4(world.matrixWorld).project(camera);
        if (hv.z > 1) continue;
        const dx = (hv.x * 0.5 + 0.5) * w - mx;
        const dy = (-hv.y * 0.5 + 0.5) * h - my;
        const d2 = dx * dx + dy * dy;
        if (d2 < bd) {
          bd = d2;
          best = i;
        }
      }
    }
    if (best >= 0) setHover(best);
    uDim.value += ((best >= 0 ? 1 : 0) - uDim.value) * (1 - Math.exp(-9 * dt));
    if (best < 0 && uDim.value < 0.01) setHover(-1);
    if (tip) {
      if (hovered >= 0) {
        hv.fromArray(nodePos, hovered * 3).applyMatrix4(world.matrixWorld).project(camera);
        css(tip, 'transform', `translate(${((hv.x * 0.5 + 0.5) * w + 18).toFixed(1)}px, ${((-hv.y * 0.5 + 0.5) * h - 14).toFixed(1)}px)`);
      }
      css(tip, 'opacity', uDim.value > 0.02 ? uDim.value.toFixed(3) : '0');
    }
  };

  // Mausstrahl im lokalen Raum der Welt-Gruppe (für REPEL); Stärke folgt, ob die Maus über der Bühne ist
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const inv = new THREE.Matrix4();
  const syncRay = (dt: number) => {
    ndc.set(pointer.x, -pointer.y);
    ray.setFromCamera(ndc, camera);
    inv.copy(world.matrixWorld).invert();
    shared.uRayO.value.copy(ray.ray.origin).applyMatrix4(inv);
    shared.uRayD.value.copy(ray.ray.direction).transformDirection(inv);
    shared.uPush.value += ((pointer.in ? 1 : 0) - shared.uPush.value) * (1 - Math.exp(-4 * dt));
  };

  const update = (p: number, t: number, dt = 0) => {
    syncCamera(p);
    world.updateMatrixWorld();
    syncRay(dt);
    uTime.value = t;
    // Leistungen: Ablauf im ersten Teil der Station (bis 0,75), Sichtbarkeit über die Übergänge davor und danach
    const prog = SVC.map((id) => clamp(local(id, p) / 0.75));
    const vis = SVC_NEIGHBORS.map(([prev, next]) => smooth(at(prev, 0.25), at(prev, 0.85), p) * (1 - smooth(at(next, 0.15), at(next, 0.75), p)));
    svc.update(prog, vis, t);
    // HTML-Grafiken zu 02 und 03 (Journey.astro): Ablauf über --p im CSS, Sichtbarkeit wie die Texte (data-scene)
    for (const el of svcPanels) {
      const v = prog[Number(el.dataset.svcPanel)].toFixed(3);
      if (el.dataset.p !== v) el.style.setProperty('--p', (el.dataset.p = v));
    }
    outer.uniforms.uFade.value = 1 - 0.85 * Math.max(...vis);
    // unterer Teil: Welt steht still, die Kamera trägt die Bewegung (Drehung um den Ursprung würde ferne Motive verschieben)
    const still = 1 - tw('calm', p);
    world.rotation.y = pointer.x * 0.12 * still;
    world.rotation.x = pointer.y * 0.06 * still;
    starU.uT.value = tw('star', p);
    starU.uOut.value = tw('starOut', p);
    starU.uTime.value = t;
    starGroup.rotation.y = Math.sin(t * 0.3) * 0.08 * (1 - starU.uT.value);
    starGroup.visible = starU.uOut.value < 0.999;
    syncNodes(p, t);
    const revealed = syncEdges(p);
    syncDust(p, t);
    syncFlow(p, t, revealed);
    outer.uniforms.uP.value = p;
    outer.uniforms.uTime.value = t;
    outer.uniforms.uFlow.value = 1 - tw('quiet', p) * 0.85;
    syncOverlay(p);
    renderer.render(scene, camera);
    // nach dem Rendern: Matrizen von Welt und Kamera sind aktuell
    syncLabels(p);
    syncPeople(p);
    syncHover(p, dt);
  };

  // Zustand: Scroll-Ziel, geglätteter Wert, Mauszeiger
  let pTarget = 0;
  let pCur = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, in: false, free: false };
  let raf = 0;
  let running = false;
  const startT = performance.now();
  let lastT = startT;

  // Segmente der Zeitachse im DOM (Strecke data-track, danach der untere Teil), Position relativ zur Section
  const segs = Array.from(section.querySelectorAll<HTMLElement>('[data-seg]')).map((el) => {
    const id = el.dataset.seg ?? '';
    const i = TIMELINE.findIndex((s) => s.id === id);
    return { el, i, flow: !!TIMELINE[i]?.flow, top: 0, h: 1, p0: P[id][0], p1: P[id][1] };
  });
  const measure = () => {
    const base = section.getBoundingClientRect().top;
    for (const s of segs) {
      const r = s.el.getBoundingClientRect();
      s.top = r.top - base;
      s.h = Math.max(1, r.height);
    }
  };

  // Scroll → p je Segment: Stationen haben wenig p auf langer Strecke (Plateau), Übergänge bremsen zu ihnen hin ab.
  // Unterer Teil (flow): Fortschritt an der Bildschirmmitte; die Lücke (journey-tail) schließt an die Strecke an.
  const computeP = () => {
    const y = -section.getBoundingClientRect().top;
    const yc = y + window.innerHeight / 2;
    for (const s of segs) {
      const yy = s.flow ? yc : y;
      if (yy < s.top + s.h) return s.p0 + (s.p1 - s.p0) * easeSegment(s.i, clamp((yy - s.top) / s.h));
    }
    return 1;
  };

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    if (scrollDirty) {
      scrollDirty = false;
      pTarget = computeP();
    }
    pCur += (pTarget - pCur) * (1 - Math.exp(-P_DAMP * dt));
    if (Math.abs(pTarget - pCur) < 0.0001) pCur = pTarget;
    const k = 1 - Math.exp(-3.7 * dt);
    pointer.x += (pointer.tx - pointer.x) * k;
    pointer.y += (pointer.ty - pointer.y) * k;
    update(pCur, (now - startT) / 1000, dt);
  };

  const start = () => {
    if (running) return;
    running = true;
    lastT = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };

  let scrollDirty = false;
  const onScroll = () => {
    scrollDirty = true;
  };
  const onResize = () => {
    resize();
    measure();
    measureLabels();
    pTarget = computeP();
    if (reduced) update(pCur, 0);
  };

  resize();

  if (reduced) {
    // Keine Bewegung: ein Standbild der Welt, Texte statisch darunter
    section.classList.add('journey-static');
    resize();
    pTarget = pCur = at('svc-mail', 0.8);
    update(pCur, 0);
    window.addEventListener('resize', onResize, { passive: true });
    return;
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  // Inhalte im unteren Teil ändern ihre Höhe (Kalender, Formular-Bestätigung, Webfonts, Bilder)
  new ResizeObserver(() => {
    measure();
    measureLabels();
    pTarget = computeP();
  }).observe(section);

  if (window.matchMedia('(pointer: fine)').matches) {
    section.addEventListener('pointermove', (e) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
      pointer.in = true;
      // frei = Maus über dem Netz, nicht über Text oder Karten
      pointer.free = !(e.target instanceof Element && e.target.closest('[data-scene], .journey-lower'));
    });
    section.addEventListener('pointerleave', () => {
      pointer.in = pointer.free = false;
    });
  }

  const io = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) start();
      else stop();
    },
    { rootMargin: '100px 0px' },
  );
  io.observe(section);

  // Haltepunkte fürs Mausrad (brake.ts): gepinnte Stationen an STOP_AT, Blöcke im unteren Teil an ihrer Oberkante unter dem Header
  mountBrake(() => {
    const base = window.scrollY + section.getBoundingClientRect().top;
    const ys: number[] = [];
    for (const s of segs) {
      const id = TIMELINE[s.i].id;
      if (s.flow) ys.push(base + s.top - 80);
      else if (STOP_AT[id] !== undefined) ys.push(base + s.top + STOP_AT[id] * s.h);
    }
    return ys.sort((a, b) => a - b);
  });

  measure();
  measureLabels();
  pTarget = pCur = computeP();
  update(pCur, 0);
  start();
}
