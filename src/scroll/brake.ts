/*
 * Scroll-Bremse für Mausrad und Trackpad (nur feiner Zeiger, nicht bei reduzierter Bewegung):
 * 1. Tempo: Das Rad bewegt ein weich nachlaufendes Ziel; pro Geste höchstens MAX_AHEAD Bildschirme, Geschwindigkeit gedeckelt.
 * 2. Haltepunkte: Liegt ein Stopp auf dem Weg, endet die Fahrt dort. Danach wird das Rad gesperrt, bis die Geste
 *    (inkl. Trackpad-Schwung) vorbei ist, mindestens HOLD_MIN ms. Die nächste Geste fährt weiter.
 * Tastatur, Scrollbalken, Anker-Links und Touch bleiben nativ; Scrollbereiche in Dialogen und Listen auch.
 */

const MAX_AHEAD = 1.1; // Bildschirmhöhen pro Geste
const MAX_SPEED = 3; // Bildschirmhöhen pro Sekunde
const EASE = 9; // Nachlauf pro Sekunde
const HOLD_MIN = 450; // ms Mindest-Halt an einem Stopp
const HOLD_MAX = 1100; // ms, danach geht es auch bei andauerndem Schwung weiter
const GESTURE_GAP = 170; // ms ohne Rad-Ereignis = neue Geste

export function mountBrake(getStops: () => number[]) {
  if (!window.matchMedia('(pointer: fine)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let cur = window.scrollY;
  let target = cur;
  let moving = false;
  let raf = 0;
  let last = 0;
  let lastWheel = 0;
  let holdSince = 0; // 0 = kein Halt

  const maxY = () => document.documentElement.scrollHeight - window.innerHeight;

  // Rad gehört einem inneren Scrollbereich oder Dialog → nicht eingreifen
  const native = (el: EventTarget | null) => {
    for (let n = el instanceof Element ? el : null; n && n !== document.body; n = n.parentElement) {
      if (n.matches('[role="dialog"], #legal-modal, iframe')) return true;
      const oy = getComputedStyle(n).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return true;
    }
    return document.body.style.overflow === 'hidden';
  };

  const step = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const vh = window.innerHeight;
    let d = (target - cur) * (1 - Math.exp(-EASE * dt));
    const cap = MAX_SPEED * vh * dt;
    d = Math.max(-cap, Math.min(cap, d));
    cur += d;
    if (Math.abs(target - cur) < 0.5) cur = target;
    window.scrollTo({ top: cur, behavior: 'instant' });
    if (cur !== target) raf = requestAnimationFrame(step);
    else moving = false;
  };

  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.defaultPrevented || native(e.target)) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
      if (Math.abs(dy) < Math.abs(e.deltaX)) return; // horizontale Geste
      e.preventDefault();
      const now = performance.now();
      const gap = now - lastWheel;
      lastWheel = now;
      if (holdSince) {
        const held = now - holdSince;
        if (held < HOLD_MAX && (held < HOLD_MIN || gap < GESTURE_GAP)) return;
        holdSince = 0;
      }
      if (!moving) cur = target = window.scrollY;
      const vh = window.innerHeight;
      target = Math.max(cur - MAX_AHEAD * vh, Math.min(cur + MAX_AHEAD * vh, target + dy));
      // erster Stopp in Fahrtrichtung zwischen aktueller Position und Ziel
      const stops = getStops();
      if (dy > 0) {
        for (const s of stops) if (s > cur + 2 && s <= target) { target = s; holdSince = now; break; }
      } else {
        for (let i = stops.length - 1; i >= 0; i--) if (stops[i] < cur - 2 && stops[i] >= target) { target = stops[i]; holdSince = now; break; }
      }
      target = Math.max(0, Math.min(maxY(), target));
      if (!moving) {
        moving = true;
        last = now;
        raf = requestAnimationFrame(step);
      }
    },
    { passive: false },
  );

  // Fremdes Scrollen (Tastatur, Scrollbalken, Anker): Fahrt abbrechen, Position übernehmen
  window.addEventListener(
    'scroll',
    () => {
      if (moving && Math.abs(window.scrollY - cur) > 4) {
        cancelAnimationFrame(raf);
        moving = false;
      }
      if (!moving) cur = target = window.scrollY;
    },
    { passive: true },
  );
}
