# Anleitung für einen neuen Chat: Website verständlich machen

Stand: 17.12.2026 · Repo `vinje-homepage`, Branch `main` · Nichts committet. Grundlage: Durchsicht der laufenden Seite (localhost:4321) und des Quellcodes.

## Auftrag in einem Satz

Die Seite so umbauen, dass ein Geschäftsführer mit 55 oder 60, der mit Technik wenig am Hut hat, in fünf Sekunden versteht, **was wir machen, wer wir sind und warum gerade wir**. Dabei bleibt sie futuristisch, mit Scroll-Effekten wie Zoom und Kamerafahrten.

## Zuerst lesen

1. Diese Datei ganz.
2. `src/pages/index.astro` und `src/scroll/timeline.ts` (Aufbau und Scroll-Stationen).
3. Alle Komponenten in `src/components/`, vor allem `Hero`, `Journey`, `Services`, `Process`, `About`, `Contact`, `ChatWidget`, `Footer`, dazu `src/layouts/Layout.astro`.
4. `docs/scroll-experience/04-prompt-neuer-chat.md` (technische Regeln der Scroll-Bühne) und `06-prompt-neuer-chat.md` (Stand der Technik, Testtricks).
5. Skill `vinje-apple-design` vor jeder Änderung an Layout, Design oder Animation.

## Zielgruppe

- Inhaber und Geschäftsführer erfolgreicher kleiner und mittlerer Betriebe, meist 50+. Beispiele: Online-Shop, Hotel, Eventlocation, Immobilien.
- Sie wollen KI haben, verstehen sie aber nicht. Manche kennen sich mit Technik überhaupt nicht aus.
- Sie kaufen keine Technik, sondern Vertrauen: jemanden, der es erklärt, macht und erreichbar bleibt.
- Sie lesen auf dem Laptop oder Tablet, oft mit Mausrad, nicht immer mit perfekten Augen.

## Die drei Fragen, die das erste Bild beantworten muss

| Frage | Heute | Ziel |
|---|---|---|
| Was macht ihr? | „Daten. Insights. Automatisierung.“, Subline mit „Forecasting-Modelle und Datenpipelines“ | Ein Satz in Kundensprache: Wir nehmen Ihnen E-Mails, Anrufe und Bewertungen ab, Sie geben nur noch frei. |
| Wer seid ihr? | Im Hero nicht sichtbar. „Studium“ taucht erst weit unten in „Über uns“ auf. | Zwei Gesichter und „zwei Studenten der Angewandten KI“ schon im ersten Bild oder direkt darunter. |
| Warum ihr? | „Echte Data-Science-Expertise statt Standard-Baukasten“ (Fachsprache, Abgrenzung gegen andere) | Ihr bringt das neueste Wissen direkt aus Studium und Praxis mit, sprecht verständlich und seid persönlich erreichbar. |

## Slogan: gebündeltes Feedback

Der alte Spruch „Daten. Insights. Automatisierung.“ ist beliebig. „Insights“ sagt die Zielgruppe nicht, „Automatisierung“ macht eher Angst. Er steht an drei Stellen: `src/components/Hero.astro:8`, `src/components/Footer.astro:16`, `src/layouts/Layout.astro:10` (Seitentitel). Beim Wechsel alle drei ändern.

Grundsätze:
- Der Spruch beschreibt die Beziehung, nicht die Technik.
- Jung sein als Ergänzung zeigen: wir bringen das neue Wissen, der Kunde seine Erfahrung. Das schmeichelt erfolgreichen Unternehmern.
- „Studenten“ in die Unterzeile, nicht in die Überschrift. Allein wirkt es unerfahren, mit Können daneben ehrlich und sympathisch. Auf den Einwand „Seid ihr nach dem Studium noch da?“ braucht es eine Antwort (Seite oder FAQ).
- „Günstig“ nicht schreiben. „Persönlich, kein Konzern“ sagt es ohne Abwertung.

Vorschläge:
1. **Sie kennen Ihr Geschäft. Wir kennen die KI.** Unterzeile: *Zwei Studenten der Angewandten KI, die Ihrem Betrieb die lästige Routine abnehmen.* (Favorit: respektvoll, zeigt Können.)
2. **Sie müssen KI nicht verstehen. Dafür sind wir da.** Trifft die Technikfernen genau, kann leicht belehrend klingen.
3. **KI mit Handschlag.** Kurz, einprägsam, persönlich, mittelständisch. Braucht eine starke Unterzeile.
4. **Was heute im Hörsaal steht, läuft morgen in Ihrem Betrieb.** Zeigt „an der Quelle“ am besten, ist aber lang und ohne Kundennutzen.
5. **Frisch aus dem Hörsaal. Direkt in Ihren Betrieb.** Jung und schwungvoll, „frisch“ kann aber „grün hinter den Ohren“ heißen.

Die kleine Zeile über der H1 bleibt sachlich („KI-Assistenten für den Mittelstand“ o. ä.), damit die Überschrift persönlich sein darf. Welcher Spruch es wird, entscheiden Vincent und Jesse. Bis dahin mit Vorschlag 1 bauen.

## Befunde je Abschnitt

### Durchgehend
- **Du oder Sie:** Die Seite sagt „ihr/euer“. Für 50+-Geschäftsführer passt „Sie“ fast immer besser. Das ist eine Entscheidung für Vincent und Jesse (siehe unten); bis dahin auf „Sie“ umstellen und es im Bericht nennen.
- **Fachsprache raus:** Forecasting, Datenpipelines, Insights, BI, ML, CRM, ERP, Sprints, Monitoring, Architektur, Audit, Python-Pipelines, Multi-Agenten, Assistant. Jedes Fachwort ersetzen oder in einem Halbsatz erklären.
- **Entwickler-Optik in Texten:** `//` in Überschriften („UNSER PREISMODELL //“, „01 // WOBEI…“, „02 // EURE PROJEKTDATEN“), Versalien-Labels. Für die Zielgruppe wirkt das kryptisch.
- **Datenschutz verständlich:** Statt Flaggen und „BDSG-konform“: „Ihre Daten bleiben in der EU. Wir trainieren keine KI mit Ihren Daten.“ (beides gilt laut unseren Grundsätzen).
- **Bewertungen fehlen:** Antworten auf Google-Bewertungen gehören zum Angebot, stehen aber nirgends.
- **Zu viele verschiedene Knöpfe:** „Projekt anfragen“, „Erstgespräch vereinbaren“, „Projektumfang besprechen“, „Termin direkt buchen“, „Unverbindliche Anfrage senden“. Eine Hauptaktion festlegen (Vorschlag: „Erstgespräch vereinbaren“) und überall gleich nennen.
- **Lesbarkeit:** Viel `text-xs` in `text-inkMuted` (Rollen, Hinweise, Vorteile in „Über uns“). Für ältere Augen Fließtext mindestens 17–18 px, Grau nur für Nebensachen, Kontrast prüfen (WCAG AA).

### Kopf und Navigation (`Header.astro`)
- „Ansatz“ ist unklar, besser „So arbeiten wir“.
- Knopf oben rechts heißt anders als im Hero. Angleichen.
- Hinweis: Die alte Regel „Navigation bleibt, wie sie ist“ aus `docs/scroll-experience/` gilt für diese Überarbeitung nicht mehr für die Beschriftungen.

### Hero (`Hero.astro`)
- Neuer Slogan (oben).
- „Mittelstand und E-Commerce“ steht doppelt (Kicker und Subline).
- Subline in Kundensprache, ein Satz: was wir dem Kunden abnehmen.
- Wer wir sind, fehlt: kleine Fotos oder „Vincent & Jesse, Studenten der Angewandten KI“ nah an die H1.
- Der vinje-Stern rechts ist schön, sagt aber nichts. Er darf bleiben, wenn der Text links alles erklärt.

### Scroll-Strecke Stern → Graph (`Journey.astro`, `src/scroll/`)
- Nach dem Hero kommen rund 1,25 Bildschirmhöhen Scrollen (Desktop, `to-graph` + `graph` + `to-services` in `timeline.ts`), in denen nur ein abstraktes Netz ohne Beschriftung zu sehen ist. Ein Technikferner versteht das nicht und denkt eventuell, die Seite lädt nicht.
- Regel für die Überarbeitung: **Kein Scroll-Bild ohne einen Satz, der sagt, was man sieht.** Höchstens eine Bildschirmhöhe ohne Text.
- Die Zoom-Effekte sollen die Geschichte erzählen, nicht nur schön sein. Siehe „Visuelle Richtung“.

### Leistungen (`Services.astro` und Demos)
- Überschrift „Echte Data-Science- & KI-Expertise statt Standard-Baukasten“ spricht über uns. Besser über den Kunden: was weniger wird (Zeit, Stress, verpasste Anfragen).
- Stufen-Namen in Kundensprache, z. B. „Anfragen beantworten“ (heute KI-Automatisierung), „Vorausplanen“ (Prognosen & ML), „Alles auf einen Blick“ (Dashboards & BI).
- Gewichtung: Was die Zielgruppe heute kauft, ist Stufe 01 (E-Mail, Telefon, Bewertungen). Stufe 01 groß, 02 und 03 deutlich kleiner.
- Produktnamen zuerst erklären: „E-Mail-Assistent (backmail)“, „Telefon-Assistent (backcall)“. Die Namen allein sagen dem Kunden nichts. Nach außen sind beide Prototypen mit Demo-Daten; keine Formulierung, die echten Einsatz bei Kunden behauptet.
- backcall-Ablauf: „Nach dem Ausweisen“ ist unklar.
- Demo-Zahlen sind als Beispieldaten gekennzeichnet, das bleibt so. Keine neuen Zahlen erfinden, die wie echte Ergebnisse wirken.

### So arbeiten wir (`Process.astro`)
- „Audit & Potenzialanalyse“, „Architektur & Prototyp“, „In kurzen Sprints“, „Monitoring“ übersetzen. Etwa: 1. Kennenlernen, 2. Wir schauen uns Ihre Abläufe an, 3. Test mit Ihren echten Fällen, 4. Einführung, 5. Wir bleiben Ihr Ansprechpartner.
- Preismodell inhaltlich richtig (einmalige Einrichtung plus Monatsbetrag), nur einfacher sagen. Nichts Kostenloses versprechen.

### Über uns (`About.astro`)
- Zitat „Kein KI-Hype ohne echten Nutzen …“ ist negativ und Fachsprache. Positiv sagen, wofür wir stehen.
- „Im Gegensatz zu reinen Hype-Agenturen, die nur Standard-Vorlagen zusammenklicken“ wirkt abwertend gegenüber anderen. Streichen.
- Dass wir **Studenten der Angewandten KI** sind und nebenbei als Machine-Learning-Engineers arbeiten, steht nicht da. Genau das ist „an der Quelle“. Arbeitgeber nicht namentlich nennen, keine internen Details.
- Beide Rollen sind identisch („Data Science, KI-Systeme & Automatisierung“). Unterscheiden oder in Alltagssprache sagen, wer was macht (nur mit Vincent und Jesse abgestimmt).
- Fotos: Seite nutzt `public/images/*.jpg`. Aktuelle Teamfotos liegen in `../assets/team/vincent.jpg` und `jesse.jpg` (Stand 14.12.2026), die Dateien unterscheiden sich. Prüfen, ob die neuen besser passen, und Nutzer fragen.
- Antwort auf „Was passiert nach dem Studium?“ ergänzen, sofern Vincent und Jesse eine haben.

### Kontakt (`Contact.astro`)
- „KONTAKT & POTENZIAL-CHECK“, „Fokusthema“, „Machine Learning“, „Datenanalyse & BI“ in Kundensprache.
- „Schriftliche Ersteinschätzung innerhalb von 24 Stunden“ nur stehen lassen, wenn Vincent und Jesse das zusagen.
- Keine Telefonnummer auf der Seite. Die Zielgruppe ruft gern an. Fragen, ob eine Nummer dazukommt.

### Häufige Fragen (`ChatWidget.astro`)
- Antworten voller Fachsprache („KI-E-Mail-Client“, „Shop-, ERP- oder CRM-Daten“, „Multi-Agenten“) und Abgrenzung gegen „Hype-Agenturen“.
- Fragen der Zielgruppe aufnehmen: Muss ich etwas installieren oder lernen? Was kostet das ungefähr? Was, wenn die KI Unsinn schreibt? Wo liegen meine Daten? Seid ihr nach dem Studium noch da?

### Footer und Meta (`Footer.astro`, `Layout.astro`)
- Slogan austauschen. Description „Boutique-Studio für KI-Automatisierung, Datenanalyse und Machine Learning“ in Kundensprache neu schreiben.

## Visuelle Richtung

Futuristisch bleibt. Die Effekte sollen aber erklären statt nur zu beeindrucken. Ideen (Auswahl, nicht alles bauen):

- **Vom Stern in den Betrieb:** Der Stern zerfällt, das Netz setzt sich zu einem Betrieb zusammen, dessen Knoten Dinge aus dem Alltag des Kunden tragen: Posteingang, Telefon, Google-Bewertungen, Kalender, Lager. Beschriftung groß und lesbar.
- **Zoom in den Posteingang:** Kamera fährt auf den Knoten „Posteingang“, Mails sortieren sich, eine Antwort entsteht und geht raus. Ein Satz dazu, der den Nutzen in Alltagssprache sagt (z. B. weniger Zeit im Postfach).
- **Zoom-out als Vorher/Nachher:** Rauszoomen von einem vollen Stapel (Montagmorgen) auf einen leeren Tisch. Zahlen nur als Beispiel gekennzeichnet.
- **Zoom auf zwei Knoten = zwei Menschen:** Am Übergang zu „Über uns“ werden zwei Knoten zu den Fotos von Vincent und Jesse. Das verbindet Technik und Gesicht.
- Bestehende Technik nutzen: Stationen und Übergänge nur in `TIMELINE` eintragen, Effekte im Übergang (siehe `docs/scroll-experience/05-plan-update-3.md`, dort sind `zoom-email` und `zoom-project` schon geplant, aber nicht gebaut).
- `prefers-reduced-motion` und den statischen Modus ohne WebGL weiter bedienen. Dort muss die Geschichte als Text plus Standbilder genauso verständlich sein.

## Entscheidungen für Vincent und Jesse

Nicht selbst entscheiden, im Bericht als offen nennen und mit dem Vorschlag weiterbauen:

1. Slogan (Vorschlag 1 als Platzhalter).
2. Du oder Sie (Vorschlag: Sie).
3. Telefonnummer auf der Seite ja/nein.
4. 24-Stunden-Versprechen halten oder streichen.
5. Neue Teamfotos aus `assets/team/`.
6. Antwort auf „nach dem Studium?“.
7. Wie viel Platz Prognosen und Dashboards neben den Assistenten noch bekommen.

## Regeln

- Keine Commits und keine Pushes ohne ausdrücklichen Wunsch. Keine Claude-Attribution.
- Keine Kundennamen auf der Seite und in diesem Repo. Branchen als Beispiele sind in Ordnung.
- Keine Fakten erfinden: keine Kundenprojekte, Ergebnisse, Bewertungen oder Zahlen, die echt wirken. Beispieldaten bleiben als solche gekennzeichnet. Hackathon und Prototypen sind keine Kundenprojekte.
- Farben und Schriften aus `global.css` (Paper `#F7F6F2`, Ink `#141414`, Signal `#C84B31`), keine neuen Akzente.
- Texte: Deutsch, kurz, ohne Floskeln, ohne KI-Tonfall (Skill `stop-slop` hilft). Jeder Satz muss für jemanden ohne Technikhintergrund verständlich sein.
- Anker `#leistungen`, `#ansatz`, `#ueber-uns`, `#kontakt` funktionieren weiter (bei Umbenennung alle Links anpassen). Formular, Calendly-Modal, FAQ und Rechtliches bleiben bedienbar und per Tastatur erreichbar.
- Nach jeder Änderung an `TIMELINE`: `node scripts/check-timeline.ts`. Am Ende `npm run build`.

## Vorgehen

1. Seite im Browser durchscrollen und diese Befunde bestätigen. Dev-Server per Bash im Repo starten (`npm run dev`), dann `preview_start` mit `vinje-homepage` aus `/Users/vincentgrueneklee/Documents/vinje/.claude/launch.json`.
2. Kurzen Plan vorlegen: neue Textfassung aller Abschnitte als Tabelle alt → neu, dazu die geplanten Scroll-Bilder. Freigabe des Nutzers abwarten.
3. Texte umsetzen (Hero, Leistungen, Ablauf, Über uns, Kontakt, FAQ, Footer, Meta).
4. Scroll-Erzählung umbauen (Beschriftung des Graphen, Zooms).
5. Prüfen: Desktop 1440, Tablet 768, Mobil 375, Reduced Motion, Tastatur. Screenshots ansehen. **Fünf-Sekunden-Test:** Nur das erste Bild ansehen und die drei Fragen oben beantworten. Geht das nicht, ist es nicht fertig.
6. Bericht: was geändert ist, was offen ist (Entscheidungen oben), was ungeprüft ist (Scroll-Gefühl auf echter Hardware).

## Fertig, wenn

- Das erste Bild die drei Fragen ohne Fachwort beantwortet.
- „Daten bleiben in der EU“ gut sichtbar ist.
- Kein Scroll-Abschnitt länger als eine Bildschirmhöhe ohne erklärenden Satz läuft.
- Es nur noch eine Hauptaktion mit einem Namen gibt.
- Build und Timeline-Test laufen.
