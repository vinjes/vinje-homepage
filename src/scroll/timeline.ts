/*
 * Zentrale Zeitachse der Scroll-Experience.
 * Stationen (Text, wichtige Bilder) bekommen viel Scroll-Strecke für wenig p: das Bild steht, Text schaltet langsam frei.
 * Übergänge (move) laufen im normalen Tempo; dort liegen Kamerafahrten und Effekte.
 * Aus dieser Liste folgen Scroll-Längen (Journey.astro), p-Bereiche, Overlay-Zeiten und Kamera-Stationen (journey.ts).
 * Spätere scroll-gesteuerte Videos lesen dieselben p-Bereiche über at() und local().
 */

export interface Segment {
  id: string;
  kind: 'station' | 'move';
  vh: [number, number]; // Scroll-Länge [Desktop, Mobil] in vh; bei flow nur Gewicht für p bzw. Mindesthöhe
  flow?: boolean; // Inhalt im normalen Fluss über der Bühne (unterer Teil); Länge = Höhe des Inhalts
}

export const TIMELINE: Segment[] = [
  { id: 'hero', kind: 'station', vh: [25, 20] }, // erstes Bild, bewusst kurz (Plan 05)
  { id: 'to-offer', kind: 'move', vh: [25, 20] }, // Stern zerfällt in lose Anfragen
  { id: 'offer', kind: 'station', vh: [40, 30] }, // „Kurz gesagt“: was wir verkaufen, in einem Satz
  { id: 'to-graph', kind: 'move', vh: [30, 25] }, // lose Anfragen ordnen sich zum Graphen
  { id: 'graph', kind: 'station', vh: [35, 25] }, // fertiger Graph mit Alltags-Beschriftungen, Hover erkundet ihn
  { id: 'to-inbox', kind: 'move', vh: [20, 15] }, // Kamera fährt auf den Knoten „Posteingang“
  { id: 'inbox', kind: 'station', vh: [40, 30] }, // eine Anfrage läuft Schritt für Schritt durch
  { id: 'to-svc-mail', kind: 'move', vh: [25, 20] }, // Herauszoom in die Welt, erste 3D-Leistung
  // Leistungen: 01 als 3D-Szene (services3d.ts), 02 und 03 als HTML-Grafik (Journey.astro); Ablauf im ersten Teil der Station, danach Haltepunkt
  { id: 'svc-mail', kind: 'station', vh: [55, 40] },
  { id: 'to-svc-forecast', kind: 'move', vh: [20, 15] },
  { id: 'svc-forecast', kind: 'station', vh: [50, 35] },
  { id: 'to-svc-dash', kind: 'move', vh: [20, 15] },
  { id: 'svc-dash', kind: 'station', vh: [50, 35] },
  { id: 'to-lower', kind: 'move', vh: [25, 20] }, // Szenen treten zurück, der untere Teil schiebt sich darüber
  // Unterer Teil: Inhalt scrollt nativ über der weiterlaufenden Bühne
  { id: 'details', kind: 'station', vh: [80, 60], flow: true }, // Leistungen im Detail (Karten, Demos)
  { id: 'process', kind: 'station', vh: [80, 60], flow: true },
  { id: 'about', kind: 'station', vh: [60, 50], flow: true },
  { id: 'contact', kind: 'station', vh: [60, 50], flow: true },
];

// Haltepunkt je gepinnter Station (Anteil 0..1 der Station): dort bremst das Mausrad (brake.ts). 3D-Szenen halten nach ihrem Ablauf.
export const STOP_AT: Record<string, number> = {
  offer: 0.55, graph: 0.5, inbox: 0.85, 'svc-mail': 0.78, 'svc-forecast': 0.78, 'svc-dash': 0.78,
};

// Mindesthöhe eines Blocks im unteren Teil (Desktop/Mobil) als CSS-Variablen für .journey-block
export const segStyle = (id: string) => {
  const s = TIMELINE.find((x) => x.id === id);
  if (!s) throw new Error(`Unbekanntes Segment: ${id}`);
  return `--seg-d: ${s.vh[0]}vh; --seg-m: ${s.vh[1]}vh;`;
};

// p pro vh an Stationen im Verhältnis zu Übergängen (Plateau)
export const STATION_SPEED = 0.25;

const weight = (s: Segment) => s.vh[0] * (s.kind === 'station' ? STATION_SPEED : 1);
const total = TIMELINE.reduce((sum, s) => sum + weight(s), 0);

// p-Bereich je Segment
export const P: Record<string, [number, number]> = {};
let acc = 0;
for (const s of TIMELINE) {
  const p0 = acc / total;
  acc += weight(s);
  P[s.id] = [p0, acc / total];
}

const range = (id: string) => {
  const r = P[id];
  if (!r) throw new Error(`Unbekanntes Segment: ${id}`);
  return r;
};

// p an Stelle t (0..1, auch darüber hinaus) innerhalb eines Segments
export const at = (id: string, t: number) => {
  const [a, b] = range(id);
  return a + (b - a) * t;
};

/*
 * Scroll-Anteil t (0..1) des Segments i → Anteil an seinem p-Bereich.
 * Übergänge bremsen zu Stationen hin weich ab (Hermite-Kurve; Tempo an der Kante = Stationstempo, in der Mitte schneller).
 * Das ist die Dämpfung, mit der das Bild an Stationen einrastet, ohne den Scroll selbst anzufassen.
 * CSS-Scroll-Snap wurde verworfen: Chrome hält Pfeiltasten an den Kanten von Snap-Flächen fest.
 */
export function easeSegment(i: number, t: number) {
  if (TIMELINE[i].kind === 'station') return t;
  const m0 = TIMELINE[i - 1]?.kind === 'station' ? STATION_SPEED : 1;
  const m1 = TIMELINE[i + 1]?.kind === 'station' ? STATION_SPEED : 1;
  const t2 = t * t;
  const t3 = t2 * t;
  return (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) + (t3 - t2) * m1;
}

// Fortschritt 0..1 innerhalb eines Segments
export const local = (id: string, p: number) => {
  const [a, b] = range(id);
  return Math.min(1, Math.max(0, (p - a) / (b - a)));
};

export const span = (id: string) => {
  const [a, b] = range(id);
  return b - a;
};

// 0 an beiden Enden eines Segments, 1 in der Mitte: Effekte, die nur im Übergang leben (Rolle, Dolly-Zoom, Aufleuchten)
export const bump = (id: string, p: number) => Math.sin(Math.PI * local(id, p));
