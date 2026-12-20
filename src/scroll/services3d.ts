import * as THREE from 'three';

/*
 * 3D-Szene für Leistung 01 (Anfragen beantworten); 02 und 03 sind HTML-Grafiken in Journey.astro.
 * Alles hängt nur von prog/vis ab und ist damit vorwärts wie rückwärts scrubbar; t nur für leichtes Schweben.
 * Keine Lichter: Basic-Materialien und eigene Shader (Fresnel, Leuchtlinien), additiv auf Schwarz.
 */

export interface ServiceScenes {
  group: THREE.Group;
  centers: THREE.Vector3[];
  update(prog: number[], vis: number[], t: number): void;
}

const INK = new THREE.Color('#F7F6F2');
const SILVER = new THREE.Color('#8A8884');
const C_INK = '#F7F6F2';
const C_MUTED = '#B4B2AC';
const C_SIGNAL = '#C84B31';
const FONT = 'Inter, sans-serif';
const PX = 440; // Canvas-Pixel je Welteinheit, über der Bildschirmauflösung (Retina), damit Text scharf bleibt

type Redraws = (() => void)[];
type Draw = (g: CanvasRenderingContext2D, k: number, W: number, H: number) => void;
type Scene = (p: number, vis: number, t: number) => void;

const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

function bez(o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, t: number) {
  const m = 1 - t;
  return o.set(
    m * m * a.x + 2 * m * t * b.x + t * t * c.x,
    m * m * a.y + 2 * m * t * b.y + t * t * c.y,
    m * m * a.z + 2 * m * t * b.z + t * t * c.z,
  );
}

// ---------- Canvas-Texturen ----------

function canvasTex(w: number, h: number, draw: Draw, redraws: Redraws, px = PX) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * px);
  c.height = Math.round(h * px);
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8; // schräg stehende Karten bleiben scharf
  const paint = () => {
    g.clearRect(0, 0, c.width, c.height);
    g.save();
    draw(g, px, c.width, c.height);
    g.restore();
    tex.needsUpdate = true;
  };
  paint();
  redraws.push(paint); // nach dem Laden von Inter neu zeichnen
  return tex;
}

const basic = (map: THREE.Texture) =>
  new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0 });

function op(o: THREE.Mesh | THREE.Points | THREE.LineSegments, a: number) {
  (o.material as THREE.Material).opacity = a;
  o.visible = a > 0.003;
}

function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Dünne Glasfläche mit leuchtender Kante
function glass(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, k: number, edge = 0.55) {
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, 'rgba(247,246,242,0.11)');
  gr.addColorStop(1, 'rgba(247,246,242,0.025)');
  rrect(g, x, y, w, h, r);
  g.fillStyle = 'rgba(16,16,15,0.86)'; // dunkler Glaskörper, verdeckt Karten dahinter
  g.fill();
  g.fillStyle = gr;
  g.fill();
  g.save();
  g.shadowColor = 'rgba(247,246,242,0.75)';
  g.shadowBlur = 0.05 * k;
  g.strokeStyle = `rgba(247,246,242,${edge})`;
  g.lineWidth = 0.011 * k;
  g.stroke();
  g.restore();
}

function label(text: string, size: number, color: string, redraws: Redraws, weight = 500, align: 'center' | 'left' = 'center') {
  const font = `${weight} ${Math.round(size * PX)}px ${FONT}`;
  const m = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
  m.font = font;
  const w = (m.measureText(text).width / PX) * 1.15 + size * 0.5;
  const h = size * 1.7;
  const tex = canvasTex(
    w,
    h,
    (g, _k, W, H) => {
      g.font = font;
      g.fillStyle = color;
      g.textBaseline = 'middle';
      g.textAlign = align;
      g.fillText(text, align === 'center' ? W / 2 : size * 0.25 * PX, H / 2);
    },
    redraws,
  );
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(tex));
  if (align === 'left') mesh.geometry.translate(w / 2, 0, 0);
  return mesh;
}

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  // wie die Kugel bei „Kurz gesagt“: fester Kern, schwacher Hof
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,1)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- Shader ----------

// Leuchtlinien und -flächen: erscheinen ab Scroll-Zeitpunkt aT, optional mit wanderndem Lichtpuls (Ambient)
class TrailBuf {
  p: number[] = [];
  t: number[] = [];
  u: number[] = [];
  s: number[] = [];
  c: number[] = [];
  v(x: number, y: number, z: number, t: number, u: number, s: number, col: THREE.Color, k: number) {
    this.p.push(x, y, z);
    this.t.push(t);
    this.u.push(u);
    this.s.push(s);
    this.c.push(col.r * k, col.g * k, col.b * k);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(this.t, 1));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(this.u, 1));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(this.s, 1));
    g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}

function trailMaterial(pulse: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uP: { value: 0 }, uA: { value: 0 }, uTime: { value: 0 }, uPulse: { value: pulse }, uGlow: { value: INK.clone() } },
    vertexShader: `
      attribute float aT;
      attribute float aU;
      attribute float aS;
      attribute vec3 aC;
      uniform float uP;
      uniform float uA;
      uniform float uTime;
      uniform float uPulse;
      uniform vec3 uGlow;
      varying vec3 vC;
      void main() {
        float r = smoothstep(aT, aT + 0.015, uP);
        float ph = fract(aU - uTime * 0.22 + aS);
        vC = (aC + uGlow * uPulse * pow(ph, 14.0)) * r * uA;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vC;
      void main() {
        gl_FragColor = vec4(vC, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ---------- Szene 0: Anfragen beantworten ----------

type Kind = 'mail' | 'call' | 'review' | 'reply';
const CW = 1.6; // Karte inkl. Rand für den Leuchtsaum
const CH = 1.05;

function icon(g: CanvasRenderingContext2D, kind: Kind, cx: number, cy: number, k: number) {
  const s = 0.08 * k;
  g.beginPath();
  if (kind === 'mail') {
    g.rect(cx - s, cy - s * 0.7, s * 2, s * 1.4);
    g.moveTo(cx - s, cy - s * 0.7);
    g.lineTo(cx, cy + s * 0.15);
    g.lineTo(cx + s, cy - s * 0.7);
  } else if (kind === 'call') {
    const ox = cx - s * 0.6;
    const oy = cy + s * 0.6;
    g.moveTo(ox + s * 0.25, oy);
    g.arc(ox, oy, s * 0.25, 0, Math.PI * 2);
    g.moveTo(ox, oy - s * 0.8);
    g.arc(ox, oy, s * 0.8, -Math.PI / 2, 0);
    g.moveTo(ox, oy - s * 1.35);
    g.arc(ox, oy, s * 1.35, -Math.PI / 2, 0);
  } else if (kind === 'review') {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? s * 0.45 : s * 1.05;
      if (i) g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      else g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.closePath();
  } else {
    g.moveTo(cx + s, cy + s * 0.8);
    g.quadraticCurveTo(cx + s, cy - s * 0.3, cx - s * 0.8, cy - s * 0.3);
    g.moveTo(cx - s * 0.25, cy - s * 0.9);
    g.lineTo(cx - s * 0.85, cy - s * 0.3);
    g.lineTo(cx - s * 0.25, cy + s * 0.3);
  }
  g.stroke();
}

function cardTex(kind: Kind, redraws: Redraws) {
  const text: Record<Kind, [string, string]> = {
    mail: ['E-Mail', 'Wo bleibt meine Bestellung?'],
    call: ['Anruf', 'Bitte um Rückruf'],
    review: ['Bewertung', '4 von 5 Sternen'],
    reply: ['Antwort', 'Entwurf mit Bestelldaten'],
  };
  const [title, sub] = text[kind];
  return canvasTex(
    CW,
    CH,
    (g, k, W, H) => {
      const m = 0.05 * k;
      glass(g, m, m, W - 2 * m, H - 2 * m, 0.08 * k, k, kind === 'reply' ? 0.7 : 0.55);
      const cx = m + 0.27 * k;
      const cy = m + 0.24 * k;
      g.strokeStyle = 'rgba(247,246,242,0.22)';
      g.lineWidth = 0.008 * k;
      g.beginPath();
      g.arc(cx, cy, 0.15 * k, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = C_INK;
      g.lineWidth = 0.014 * k;
      g.lineJoin = g.lineCap = 'round';
      icon(g, kind, cx, cy, k);
      g.fillStyle = C_INK;
      g.textBaseline = 'middle';
      g.font = `600 ${Math.round(0.17 * k)}px ${FONT}`;
      g.fillText(title, m + 0.5 * k, cy);
      g.fillStyle = C_MUTED;
      // Untertitel so groß wie möglich, aber innerhalb der Karte
      g.font = `400 100px ${FONT}`;
      const fs = Math.min(0.13 * k, (100 * (W - 2 * m - 0.24 * k)) / g.measureText(sub).width);
      g.font = `400 ${Math.round(fs)}px ${FONT}`;
      g.fillText(sub, m + 0.12 * k, m + 0.62 * k);
      g.fillStyle = 'rgba(247,246,242,0.14)';
      g.fillRect(m + 0.12 * k, m + 0.8 * k, 0.9 * k, 0.025 * k);
    },
    redraws,
  );
}

function buildInbox(root: THREE.Group, redraws: Redraws, dot: THREE.Texture, mobile: boolean): Scene {
  const kinds: Kind[] = (['mail', 'call', 'review', 'mail', 'review', 'call', 'mail', 'mail'] as Kind[]).slice(0, mobile ? 6 : 8);
  const N = kinds.length;
  const D = 0.2; // Flugdauer je Karte in prog
  const start = kinds.map((_, i) => 0.04 + (i * 0.42) / (N - 1)); // letzte Karte fertig bei 0,66
  const C = new THREE.Vector3(0, 0, 0);
  const cardGeo = new THREE.PlaneGeometry(CW, CH);
  const tex: Record<Kind, THREE.Texture> = {
    mail: cardTex('mail', redraws),
    call: cardTex('call', redraws),
    review: cardTex('review', redraws),
    reply: cardTex('reply', redraws),
  };

  const S: THREE.Vector3[] = [];
  const E: THREE.Vector3[] = [];
  const cIn: THREE.Vector3[] = [];
  const cOut: THREE.Vector3[] = [];
  const ins: THREE.Mesh[] = [];
  const outs: THREE.Mesh[] = [];
  for (let i = 0; i < N; i++) {
    // Eingang: nach hinten oben gestaffelt, damit von jeder Karte die Kopfzeile sichtbar bleibt
    S.push(new THREE.Vector3(-2.75 + i * 0.03, -1.3 + i * 0.36, 0.4 - i * 0.22));
    // Ablage: neue Antworten landen vorne unten
    E.push(new THREE.Vector3(2.75 - i * 0.02, (N - 1) * 0.15 + 0.15 - i * 0.3, -1.2 + i * 0.2));
    cIn.push(new THREE.Vector3(S[i].x * 0.45, S[i].y * 0.5 + 1.1, 0.9));
    cOut.push(new THREE.Vector3(E[i].x * 0.5, E[i].y * 0.5 - 1.0, 0.9));
    const a = new THREE.Mesh(cardGeo, basic(tex[kinds[i]]));
    const b = new THREE.Mesh(cardGeo, basic(tex.reply));
    root.add(a, b);
    ins.push(a);
    outs.push(b);
  }

  // Haken auf der obersten Antwort (Akzent)
  const checkTex = canvasTex(
    0.34,
    0.34,
    (g, k, W) => {
      g.fillStyle = C_SIGNAL;
      g.beginPath();
      g.arc(W / 2, W / 2, 0.15 * k, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = C_INK;
      g.lineWidth = 0.025 * k;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(W / 2 - 0.065 * k, W / 2 + 0.005 * k);
      g.lineTo(W / 2 - 0.015 * k, W / 2 + 0.055 * k);
      g.lineTo(W / 2 + 0.07 * k, W / 2 - 0.05 * k);
      g.stroke();
    },
    redraws,
  );
  const check = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), basic(checkTex));
  check.position.set(CW / 2 - 0.22, CH / 2 - 0.22, 0.01);
  outs[N - 1].add(check);

  // Bahnlinien: je Karte ein Bogen Eingang → Kern und Kern → Ablage
  const buf = new TrailBuf();
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const SEG = 36;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < SEG; j++) {
      for (const [a, b, c, t0, t1, off] of [
        [S[i], cIn[i], C, start[i] - 0.06, start[i], 0],
        [C, cOut[i], E[i], start[i] + D * 0.5, start[i] + D, 0.5],
      ] as const) {
        const v0 = j / SEG;
        const v1 = (j + 1) / SEG;
        bez(tmp, a, b, c, v0);
        bez(tmp2, a, b, c, v1);
        buf.v(tmp.x, tmp.y, tmp.z, lerp(t0, t1, v0), v0, i * 0.17 + off, SILVER, 0.2);
        buf.v(tmp2.x, tmp2.y, tmp2.z, lerp(t0, t1, v1), v1, i * 0.17 + off, SILVER, 0.2);
      }
    }
  }
  const trailMat = trailMaterial(0.85);
  root.add(new THREE.LineSegments(buf.geo(), trailMat));

  // Kern: dieselbe Lichtpunkt-Kugel wie bei „Kurz gesagt“ (journey.ts, starCore): Fibonacci-Kugel, ein Teil leicht im Inneren
  const core = new THREE.Group();
  root.add(core);
  const SN = mobile ? 380 : 520;
  const vtx: number[] = [];
  for (let i = 0; i < SN; i++) {
    const fy = 1 - ((i + 0.5) / SN) * 2;
    const fr = Math.sqrt(1 - fy * fy);
    const r = 1.15 * (i % 5 ? 1 : 0.35 + ((i * 0.618) % 1) * 0.5);
    vtx.push(Math.cos(i * 2.39996) * fr * r, fy * r, Math.sin(i * 2.39996) * fr * r);
  }
  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute('position', new THREE.Float32BufferAttribute(vtx, 3));
  const nodes = new THREE.Points(
    nodeGeo,
    new THREE.PointsMaterial({ map: dot, size: 0.1, color: INK, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }),
  );
  core.add(nodes);

  // Beschriftungen und Ablage
  const lIn = label('Eingang', 0.21, C_MUTED, redraws);
  lIn.position.set(-2.7, S[N - 1].y + 0.8, S[N - 1].z);
  const lCore = label('Assistent', 0.21, C_MUTED, redraws);
  lCore.position.set(0, -1.6, 0.3);
  const top = E[0].y + CH / 2 + 0.12;
  const bottom = E[N - 1].y - CH / 2 - 0.12;
  const trayTex = canvasTex(
    CW + 0.3,
    top - bottom,
    (g, k, W, H) => {
      const m = 0.04 * k;
      rrect(g, m, m, W - 2 * m, H - 2 * m, 0.1 * k);
      g.fillStyle = 'rgba(247,246,242,0.025)';
      g.fill();
      g.setLineDash([0.05 * k, 0.04 * k]);
      g.strokeStyle = 'rgba(180,178,172,0.45)';
      g.lineWidth = 0.012 * k;
      g.stroke();
    },
    redraws,
    160,
  );
  const tray = new THREE.Mesh(new THREE.PlaneGeometry(CW + 0.3, top - bottom), basic(trayTex));
  tray.position.set(2.75, (top + bottom) / 2, -1.45);
  tray.rotation.y = -0.12;
  const lTray = label('Zur Freigabe', 0.21, C_MUTED, redraws);
  lTray.position.set(2.75, top + 0.3, -1.3);
  lTray.rotation.y = -0.12;
  root.add(lIn, lCore, tray, lTray);

  return (p, vis, t) => {
    let pulse = 0;
    for (let i = 0; i < N; i++) {
      const u = clamp((p - start[i]) / D);
      const a = ins[i];
      const b = outs[i];
      if (u < 0.5) {
        const v = ease(u / 0.5);
        bez(a.position, S[i], cIn[i], C, v);
        a.position.y += Math.sin(t * 0.6 + i * 1.7) * 0.03 * (1 - v);
        a.scale.setScalar(1 - 0.75 * v);
        a.rotation.set(0.15 * Math.sin(v * Math.PI), 0.12 * (1 - v), 0);
        op(a, vis * (1 - smooth(0.7, 1, v)));
      } else op(a, 0);
      if (u > 0.5) {
        const w = ease((u - 0.5) / 0.5);
        bez(b.position, C, cOut[i], E[i], w);
        b.scale.setScalar(0.25 + 0.75 * w);
        b.rotation.set(-0.15 * Math.sin(w * Math.PI), -0.12 * w, 0);
        op(b, vis * smooth(0, 0.3, w));
      } else op(b, 0);
      pulse = Math.max(pulse, 1 - Math.abs(u - 0.5) / 0.12);
    }
    const c = smooth(0.62, 0.7, p);
    op(check, vis * c);
    check.scale.setScalar(0.6 + 0.4 * ease(c));

    core.rotation.set(0, t * 0.35 + p * 1.4, 0); // dreht wie die Kugel bei „Kurz gesagt“
    core.scale.setScalar(1 + 0.06 * pulse);
    op(nodes, vis * (0.75 + 0.25 * pulse));

    trailMat.uniforms.uP.value = p;
    trailMat.uniforms.uA.value = vis;
    trailMat.uniforms.uTime.value = t;
    op(lIn, vis * 0.85);
    op(lCore, vis * 0.85);
    op(lTray, vis * 0.85);
    op(tray, vis);
  };
}

// ---------- Einstieg ----------

export function buildServiceScenes(anchors: THREE.Vector3[], mobile: boolean): ServiceScenes {
  const group = new THREE.Group();
  const centers = anchors.slice(0, 3).map((a) => a.clone().add(new THREE.Vector3(0, 0, 14)));
  const redraws: Redraws = [];
  const roots = centers.map((c) => {
    const r = new THREE.Group();
    r.position.copy(c);
    r.scale.setScalar(mobile ? 0.85 : 1);
    r.visible = false;
    group.add(r);
    return r;
  });
  // nur Leistung 01 ist eine 3D-Szene; 02 und 03 sind scharfe HTML-Grafiken (Journey.astro), ihre Zentren dienen nur als Kamera-Ziel
  const scenes = [buildInbox(roots[0], redraws, dotTexture(), mobile)];

  // Canvas kennt Inter erst nach dem Laden der Webfont: dann alle Texturen neu zeichnen
  if (typeof document !== 'undefined' && document.fonts) {
    Promise.all([document.fonts.load(`500 32px ${FONT}`), document.fonts.load(`600 32px ${FONT}`)])
      .then(() => redraws.forEach((f) => f()))
      .catch(() => {});
  }

  return {
    group,
    centers,
    update(prog, vis, t) {
      for (let k = 0; k < scenes.length; k++) {
        const v = clamp(vis[k] ?? 0);
        roots[k].visible = v > 0.001;
        if (!roots[k].visible) continue;
        roots[k].position.y = centers[k].y + Math.sin(t * 0.5 + k * 2.1) * 0.05;
        scenes[k](clamp(prog[k] ?? 0), v, t);
      }
    },
  };
}
