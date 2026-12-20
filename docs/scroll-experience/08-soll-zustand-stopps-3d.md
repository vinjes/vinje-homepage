# 08 · Soll-Zustand: Scroll-Stopps, klare Aussage, 3D-Graph, 3D-Leistungen

Stand 18.12.2026. Auftrag von Vincent, Ist-Zustand = Commit 78236a2.

## Anforderungen (aus dem Auftrag)
1. Beim Scrollen kleine Stopps an jeder Station, damit man die Punkte lesen kann.
2. Nicht zu schnell scrollbar: ein schneller Wisch darf nicht bis ganz unten führen.
3. Sofort klar, was wir verkaufen, ganz einfach gesagt. Details erst weiter unten.
4. Netz/Graph neu: futuristisch, „Obsidian 3D“, keine billigen Punkte, kein 08/15-Ring um die Knoten.
5. Reaktiv: Hover hebt Elemente hervor, das Netz bewegt sich unter der Maus.
6. Leistungen visueller in 3D, einfacher zu verstehen, mit Scroll-Effekt und Pausen.
7. Hero und Durchscroll-Aufbau bleiben; Ergänzungen passen zu diesem Flow.

## Soll-Zustand (prüfbar)
- [x] S1 Mausrad/Trackpad: Jede Station hat einen Haltepunkt. Wer darüber scrollt, wird dort angehalten (≥ 0,7 s, Trackpad-Schwung wird geschluckt). Danach geht es mit einer neuen Geste weiter.
- [x] S2 Pro Geste höchstens knapp ein Bildschirm, Geschwindigkeit gedeckelt. Tastatur, Anker-Links, Modals, Chat und Formulare funktionieren normal.
- [x] S3 Direkt nach dem Hero eine Station „Kurz gesagt“: ein Satz, was wir verkaufen, drei Dinge (E-Mails, Anrufe, Bewertungen), Preismodell in einem Satz.
- [x] S4 Knoten sind beleuchtete Kugeln mit Leuchten und Tiefenunschärfe; Kanten mit wandernden Lichtimpulsen; Hubs mit geneigter Umlaufbahn (Kometen-Bogen) statt flachem Ring.
- [x] S5 Hover über dem Netz: Knoten unter der Maus leuchtet, Nachbarn und Kanten heben sich hervor, Rest tritt zurück, Tooltip nennt die Art der Anfrage. Das Netz weicht der Maus leicht aus.
- [x] S6 Leistungen: drei gepinnte 3D-Szenen (Anfragen → Assistent → Entwürfe; Balken Vergangenheit → Vorhersage; Kacheln fügen sich zum Dashboard), vom Scroll gesteuert, mit Haltepunkt nach jeder Szene. Kurzer Text links.
- [x] S7 Darunter „Im Detail“: die bisherigen Karten und Demos für alle, die mehr lesen wollen.
- [x] S8 Karten, Schritte und Chips reagieren auf Hover (Anheben, Lichtfleck unter der Maus).
- [ ] S9 Reduzierte Bewegung und Mobil funktionieren (statisch bzw. ohne Bremse), `npm run build` ohne Fehler, keine Konsolenfehler.

## Ergebnis (18.12.2026)
S1–S8 im Browser geprüft (Desktop 1440 × 900 und Mobil 375 × 812): Mausrad hält an jeder Station, ein Trackpad-Wisch mit 2.700 px Schwung endet am ersten Haltepunkt, Sprungmarke „Leistungen“ landet am Haltepunkt. S9: Build läuft, Mobil geprüft; reduzierte Bewegung nur im Code geprüft, nicht im Browser.
Dateien: `src/scroll/brake.ts` (Bremse), `src/scroll/services3d.ts` (3D-Leistungen), Shader-Bausteine `NODE_LOOK`/`REPEL`/`PULSE` in `src/scroll/world.ts`, Stationen in `src/scroll/timeline.ts`.

## Überarbeitung 20.12.2026 (Feedback Vincent)
- Kein Weltall-Look mehr: Knoten sind flache, scharfe Punkte wie in einem Netzplan (`NODE_LOOK`), keine Leuchthöfe, Umlaufbahnen oder Glaskugeln; Punktgröße gedeckelt, Außenwelt mit 1.800 statt 4.000 Knoten. Hover bleibt. Ersetzt S4.
- Scroll kürzer: gepinnte Strecke 460 statt 750 vh (Desktop), Bremse hält 0,45–1,1 s, bis 1,1 Bildschirme pro Geste.
- Leistung 01: Assistent ist dieselbe Lichtpunkt-Kugel wie bei „Kurz gesagt“; Szene passt rechts neben den Text.
- Leistungen 02 und 03 sind HTML/SVG statt 3D (scharf, frontal), Ablauf über `--p` aus `journey.ts`.
- „Im Detail“ ist jetzt eine kompakte Übersicht mit drei Karten (Demos entfernt). „So arbeiten wir“ ist ein Ablaufdiagramm mit Ergebnis je Schritt.
