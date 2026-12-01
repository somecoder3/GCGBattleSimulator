# Spieloberfläche (Partie gegen die KI)

Aufbau, Abläufe und Fallen des Spielfelds. Stand: Umbau nach ExBurst-Vorbild (20. Nov. 2026). Vorbild war eine
Partie auf `play.exburst.dev/gundam/play/ai`: beschriftete Zonen, Phasenleiste, Zielhinweise, Log nach Zügen mit
Filtern, Endbildschirm mit Match-Statistik. Grundsätze aus M3 gelten weiter: Die Oberfläche rendert nur
`viewFor(state, mensch)`, AP/HP kommen aus dem vollen Zustand (öffentlich), Rollback-Punkte sind nur Entscheidungen
des Menschen.

## Dateien

| Datei                                        | Inhalt                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| `src/app/components/game/PlayScreen.svelte`  | Startbildschirm „Du VS KI“, Fortsetzen, Partie laden, Würfeln um den Start      |
| `src/app/components/game/Board.svelte`       | Spielfeld, Mittelleiste, Hand, Pfeile, Seitenleiste (Detail + Log), Animationen |
| `src/app/components/game/BoardCard.svelte`   | Eine Karte auf dem Feld/in der Hand                                             |
| `src/app/components/game/CardInfo.svelte`    | Kartendetail (Zeitpunkt-Schlüsselwörter farbig, Link-Bedingungen)               |
| `src/app/components/game/GameEnd.svelte`     | Endbildschirm mit Statistik                                                     |
| `src/app/components/game/LogIcon.svelte`     | SVG-Symbol je Log-Ereignis                                                      |
| `src/app/components/game/KeywordIcon.svelte` | Keyword-/Link-Symbol, `KeywordBadge`, `KEYWORD_LABEL`                           |
| `src/app/assets/keywords/<key>.svg`          | Die Symbole als Dateien (Farbe im `color`-Attribut), auch für die Doku          |
| `docs/keyword-icons.html`                    | Übersicht der Symbol-Dateien, per Doppelklick                                   |
| `src/app/lib/gamelog.ts`                     | Log-Zeilen aus Engine-Events, `segments`, `LOG_FILTERS`                         |
| `src/app/lib/gamesummary.ts`                 | `summarize()` für den Endbildschirm                                             |
| `src/app/lib/actions.ts`                     | Optionen/Beschriftungen der Entscheidungen                                      |
| `src/app/components/sim/ReplayScreen.svelte` | Replay nutzt dasselbe Board (`replay`-Modus, `--chrome: 112px`)                 |

Tests: `tests/app/gamelog.test.ts` (Mulligan-Zeilen, `segments`), `tests/app/gamesummary.test.ts`
(KI-Partien mit Seeds 1–3: Sieger, Züge, Vorzeichen, Schilde, letzter Treffer).

## Spielfeld (`Board.svelte`)

- **Matten** (`{#snippet mat(p)}`): Grid je Seite. KI oben gespiegelt (`"sh res piles" / "sh bat piles"`),
  eigene Seite unten (`"sh bat piles" / "sh res piles"`). Die Seite am Zug bekommt `.active` (blau du, rot KI).
  - Schildzone (`data-shields`): Stapel, Zähler (`.low` bei ≤ 2), Base; bei Schildbruch Einschlag-Ring `.boom`
    (`booms`-Map aus `animate()`, Zahl im `{#key}` startet die Animation neu) und Wackeln (`shaking`).
  - Battle Area „x/6“, `data-drop="field"`, Units mit `data-card` (für Pfeile und Ziehen & Ablegen).
  - Ressourcen als echte Karten (`.res-card`, geruht grau, EX gold), „Lv N“ und „a/n aktiv“.
  - Stapel: Deckrücken und oberste Trash-Karte mit Zahl; Klick auf Trash öffnet ihn als Dialog über dem
    Spielfeld (`showTrash`, `.trash-layer`; Esc, ✕ oder Klick daneben schließt; Überfahren zeigt die Karte im Detail,
    Klick hält sie fest). Vorher stand der Trash im Detail und verschwand beim Überfahren einer seiner Karten (Nutzer).
- **Namensschild der KI**: Schwierigkeit aus `DIFFICULTIES`, Handkarten als kleine Rücken.
- **Mittelleiste** (drei Spalten): Zug + Phasenleiste `PHASES` (Start/Draw/Resource/Main/End, `phaseIndex`) +
  Unterschritt; Aufforderung/Kampfinfo/Optionen ohne Karte; Knöpfe. `@container (max-width: 860px)`: zweizeilig.
  Wahl von Karten durch einen Effekt (`choiceInfo` in `actions.ts`, aus `Frame.choosing`): Text sagt Anzahl und
  Ort („2 Karten aus deinem Trash wählen. Ohne Wahl entfällt der Effekt.“); ohne gewählte Karte heißt „Fertig“
  „Nicht nutzen“ und liegt nicht auf der Leertaste (Nutzer, 21. Nov.: Master Gundam, „Fertig“ wählte nichts).
  **Sammeln und Bestätigen** (Nutzer, 21. Nov.): Bei jeder Kartenwahl eines Effekts (`choiceInfo` liefert Anzahl,
  `exact` aus `Frame.choosing`) sammelt ein Tipp die Karte (`staged`, nochmal: abwählen; bei einer Karte ersetzt
  der Tipp), Ziehen ist dabei aus. „Bestätigen (n/m)“ ist erst aktiv, wenn die Anzahl passt (genau m, bei
  „up to“ 1…m), und führt dann die Wahl Karte für Karte aus (`confirmStaged`, danach „done“, falls die Engine
  noch fragt). Vorher wirkte schon der erste Tipp, und bei genau zwei Kandidaten wählte die Engine die zweite
  selbst. „ⓘ Karte ansehen“ öffnet am Handy die Schublade mit der zuletzt getippten Karte (`stagedLook`, `pinned`).
- **Hand** als Fächer (`--k`/`--ak`), Überfahren hebt die Karte.
- **Aktionsmenü** schwebt an der gewählten Karte (`menuAt`, berechnet in `placeArrows`): Hand darüber, Feld
  daneben (damit Ziele sichtbar bleiben). Die gewählte Handkarte bleibt angehoben (`.hand-card.raised`), sonst sank sie
  beim Wechsel der Maus ins Menü und das Menü rutschte mit (Nutzer, 20. Nov.).
  Seit 21. Nov. (Nutzer, am Handy): Das Menü erscheint bei **jeder** gewählten Karte, auch ohne Aktion („Gerade
  keine Aktion möglich“, „ⓘ Details“ öffnet am Handy die Schublade; `infoOnly`, bleibt bei KI-Schritten gewählt).
  `menuAt` ist die linke obere Ecke, aus der gemessenen Menügröße (`menuEl`) berechnet und auf Spielfeld **und**
  Fenster begrenzt (vorher ragte es am Rand hinaus). „▾“ klappt es zu einem kleinen Reiter ein (`menuMin`), damit
  darunter liegende Ziele per Tipp erreichbar sind; neue Auswahl klappt es wieder auf.
- **Alle Kopien wählbar** (21. Nov.): Die Engine bietet je Kartennummer auf der Hand nur eine Kopie an;
  `withCopies()` erweitert die Optionen auf alle Kopien, `Engine.isCopyOfOption` nimmt sie an und spielt genau die
  angetippte Kopie (Test `tests/engine/copies.test.ts`).
- **Autopilot** (21. Nov., Nutzerwunsch): Knopf „🤖 Autopilot“ in der Zugleiste schaltet eine KI ein, die deine Seite
  spielt (`helper` = `makePolicy(autopilotAi, …)` mit deinem Deck und dem Feld, `session.choiceFor`), bis du
  wieder ausschaltest; am Spielende geht er aus. Solange er an ist, gibt es keine Eingaben (`decision` ist null),
  Karten unter dem Deck schließt er nach kurzer Zeit selbst. KI („Autopilot“: Leicht…Sehr schwer) und „Tempo“
  stehen in der Seitenleiste (am Handy in „☰ Log & Details“) und bleiben gespeichert
  (`localStorage` `gcg-battle-simulator.board.speed`/`.autopilot`). Seine Züge sind normale eigene
  Entscheidungen, „Rückgängig“ springt also auch hinter sie zurück.
- **Pause bei aufgedeckten Schilden** (21. Nov., Nutzer): Solange zerstörte Schilde in der Mitte gezeigt werden
  (`revealed`, 2,8 s oder Klick), macht niemand weiter: weder KI noch Autopilot noch automatisches Passen.
- **KI-Angriffe werden angekündigt** (21. Nov.): Statt `stepAI` fragt die KI-Schleife erst `session.aiChoice(ai)`;
  bei `attack` zeigt `announced` 1,1 s Pfeil, Angreifer-Markierung und „⚔ … greift … an“, erst dann läuft der Angriff
  (vorher lief ein ganzer Kampf in einem Schritt, wenn der Mensch nicht reagieren konnte).
- **Pfeile** (SVG-Overlay, `arrowPath` = quadratische Kurve): orange für den laufenden Kampf (`view.battle`),
  gelb beim Zielen (gewählte Karte → überfahrene Karte, `drag.over` oder Schilde über `aimPlayer`). Neu berechnet
  bei Änderung von View/Auswahl, nach 360 ms (Animationen) und per ResizeObserver.
- **Starthand** (`decision.kind === "mulligan"`): groß in der Mitte mit Austeil-Animation und Knöpfen. Antippen
  einer Karte hält sie im Detail fest und öffnet am Handy die Schublade (Nutzer, 21. Nov.).
- **Größen**: `--fit: calc((100dvh - var(--chrome, 62px) - 330px) / 5.45)` begrenzt die Kartenbreite aus der Höhe,
  `--chrome` = Höhe von Kopfzeile (+ Replay-Leiste). ≤ 1000 px eine Spalte, ≤ 700 px Handy-Layout (Matte
  `"res res piles" / "sh bat bat"`, Seitenleiste als Schublade „☰ Log & Details“).

## Commands im Spotlight, Zerstörung, Trash (Nutzerwunsch 23. Nov.)

- **Spotlight** (`spot`, `followCommand`, `placeSpot` in `Board.svelte`): Ein gespielter Command (Ereignis `play`)
  steht groß in der Mitte der Seite seines Spielers zwischen Hand und Battle Area (KI: zwischen ihrer Hand oben
  und ihrer Battle Area, immer ganz im Spielfeld), solange er wirkt. Ist er fertig (`toTrash` mit `resolved`),
  zeigen lila Pfeile (`kind: "effect"`) auf die Karten, die er auf dem Feld verändert hat (Schaden, Zerstörung,
  Resten, AP/HP, auf die Hand/ins Deck). Dafür bleibt das Spielfeld kurz auf dem Stand **vor** dem Schritt
  (`holding`, KI 1,3 s, Mensch 0,8 s); KI, Autopilot und Eingaben warten so lange. Danach wirkt der Schritt und der
  Command fliegt zum Trash (`data-trash`) bzw. zur Unit, mit der er sich paart (Cyclone Punch). Ohne Ziel auf dem
  Feld steht er kurz da und fliegt dann. `processed` merkt sich die gezeigten Schritte; beim ersten Aufbau (auch
  jedem Replay-Schritt) und nach Rücksprüngen wird nichts abgespielt.
- **Zerstörung** (`blasts`): An der Stelle jeder zerstörten Karte ein kurzer Blitz mit Ring und Funken (gelesen
  aus dem DOM, bevor das Feld sich ändert), zusätzlich zum Ausblenden.
- **Trash:** Die Engine legt neue Karten vorn in die Liste (`moveTo`, Position `top`), die erste ist die neueste.
  Der Stapel zeigt `trash[0]` (vorher die älteste Karte; Test `tests/engine/trashorder.test.ts`). Der Dialog
  bleibt umgedreht: älteste links, neueste rechts (Nutzer, wie man liest).

## Bedienung, Keywords, Links (Nutzerwunsch 20. Nov.)

- **Klick auf eine Karte spielt nie von selbst** (`immediate()` in `Board.svelte`): Einsetzen, Paaren, Commands
  und Activate öffnen immer das Aktionsmenü. Sofort wirken nur Antworten auf eine Frage (`target`, `discard`,
  `block`). Vorher spielte ein Klick eine Unit mit nur einer Option direkt aus, obwohl der Nutzer die Karte nur
  ansehen wollte.
- **Sicherheitsabfrage EX Resource** (Nutzerwunsch 23. Nov.): Verbraucht eine Aktion EX Resources, weil die
  aktiven normalen Ressourcen nicht reichen (`forcedEx()`, aus `engine.spendsEx`/`resourceCost`), fragt `act()`
  erst nach („EX Resource verwenden?“ mit Kosten und Level vorher/nachher, `exConfirm`). Enter bezahlt, Esc oder
  Klick daneben bricht ab; das Kartenmenü schließt sich. Die bewusst gewählte Option „… (mit EX Resource)“ fragt
  nicht. Autopilot und KI laufen nicht über `act()` und fragen nie.
- **Festhalten**: Klick auf eine Karte ohne Optionen hält sie im Detail (`pinned`, Leiste „📌 Festgehalten“ mit
  „Lösen“, erneuter Klick oder Esc löst). `detailId = hovered ?? selected ?? pinned`. Wie ExBursts Pin im Inspector.
- **Keyword-Symbole** (`keywordBadges()`): nur Units in der Battle Area, aus `engine.keywords()` (gedruckt, Pilot/
  Link, Dauereffekte, vorübergehende Modifier). Spalte am linken Kartenrand, außerhalb der Drehung (bleibt bei
  geruhten Units aufrecht). Weiß umrandet = nicht gedruckt (`granted`), gold leuchtend = von einem Modifier
  mit Ende (`temporary`, „during this turn/battle“). Tooltip mit Name und Menge. Symbole: Blocker Schild,
  First Strike Blitz, High-Maneuver Doppelpfeil, Suppression Fächer mit zwei Strahlen (lila), Breach Pfeil durch eine Wand, Repair Plus, Support Pfeil hoch (AP-Orange).
- **Link**: Ketten-Symbol oben rechts an gelinkten Units (ersetzt das frühere „LINK“). `linkHints` (wie ExBurst):
  Überfahren/Wählen eines eigenen Piloten (auch Command mit 【Pilot】, `pairable`) markiert Units auf der Hand und
  Units ohne Piloten im Feld, mit denen er linken würde; eine Unit markiert passende Piloten auf der Hand
  (`satisfiesLink`). Markierung: goldener Rahmen + **große Kette** (`.link-big`, halbe Kartenbreite, links in der
  Karte, damit sie im Fächer sichtbar bleibt; vorher kleines Eck-Symbol, das am Handy verdeckt war oder durch die
  Nachbarkarte schien, Nutzer 21. Nov.).

## Seitenleiste

- **Detail** zeigt mit Vorrang `peek` (Name im Log überfahren), sonst die überfahrene/gewählte/festgehaltene
  Karte oder eine kurze Hilfe. **Feste Höhe** (`clamp(180px, 42vh, 440px)`, Handy `34dvh`): Bei `auto`-Höhe wuchs das
  Detail beim Überfahren eines Log-Namens, schob das Log nach unten, der Zeiger verließ den Namen, das Detail
  schrumpfte – das Log sprang/flackerte (vom Nutzer gefunden, 20. Nov.). Nie wieder inhaltsabhängig machen.
- **Log**: Reiter `LOG_FILTERS` (Alle/Kämpfe/Effekte), Symbole `LogIcon`, klebende Zugüberschriften (blau du, rot
  KI), Kartennamen als `.ref`-Knöpfe aus `segments(line)`, ↶ springt zurück (`rollbackIndex`).

## Log (`gamelog.ts`)

- `LogLine` trägt `event` (Event-Art, fürs Symbol und den Filter) und `cards` (sichtbare Karten der Zeile;
  `name()` sammelt sie, `add()` hängt die im Text vorkommenden an). Verdeckte Karten heißen „eine Karte“ und sind
  kein Verweis. Ein Verweis bleibt überfahrbar, auch wenn die Karte inzwischen verdeckt ist.
- Mulligan: Die Engine legt die Ziehungen der neuen Hand **vor** das `mulligan`-Event. Darum werden in einem Schritt
  mit `mulligan` alle Ziehungen bis zum ersten `turnStart` ausgelassen (eine Zeile „… zieht eine neue Starthand“);
  das Ziehen im ersten Zug bleibt.

## Endbildschirm (`GameEnd.svelte`, `gamesummary.ts`)

- `summarize(engine, steps, human)` liefert Sieger, Züge, `points` je Zug (Vorteil = v1-Bewertung `Evaluator` /
  3,3 ≈ Schild-Werte, auf ±12 begrenzt, Spielende ±12; Schilde, Base), `sides` (Schilde zerstört, Schaden an
  Spieler/Units, Units zerstört, Karten gespielt), MVP (meiste Wirkung), letzter Treffer, Schlüsselmomente
  (Schildbrüche je Zug mit Angreifern, Base zerstört). Zuordnung über `attack`/`block`, zurückgesetzt bei
  `battleEnd`/`endAction`.
- Anzeige: Sieg/Niederlage, Kacheln „du:KI“, Vorteils-Balken (blau oben/rot unten), Schildlinien, letzte sechs
  Momente. „Spielfeld ansehen“ blendet aus (`endHidden`), Knopf „Statistik der Partie“ holt ihn zurück. Im Replay
  „Verlauf kopieren“, „Match exportieren (.json)“ und „Replay schließen“, dazu der Spiel-Hash.

## Replay (`ReplayScreen.svelte`) und Export

- Leiste: Schritte, Tempo (0,5×–8×, Verzögerung pro Entscheidung) und „Hand des Gegners“ (Board-Prop
  `revealHands`: Handkarten von Sitz 2 offen in der Namensleiste, `def()` liest sie aus dem vollen Zustand,
  Überfahren zeigt das Detail); beides in `localStorage` `gcg-battle-simulator.replay`.
- Spiel-Hash (`src/sim/gamehash.ts`): 10 Zeichen aus allem, was das Spiel bestimmt (Decks, KIs, Seed, Modus,
  Regeln, Gewichte, Mulligans, Zuglimit, Index), nicht aus Spielzahl, Namen, Anteilen. Die Suche im
  Simulator („Replay suchen“) prüft den Lauf auf dem Bildschirm und dann den Hash-Index des Labors
  (`game_hashes`, `docs/LAB.md`).
  Spieleliste hat eine Spalte „Hash“.
- Replays werden mit der heutigen Engine und KI neu gespielt. Weicht Sieger oder Zugzahl vom gespeicherten Lauf
  ab, zeigt die Leiste eine Warnung.
- Export (`matchExport` in `src/app/lib/gameexport.ts`): die gespeicherte Partie (`SavedSession`, im Spiel-Reiter
  ladbar, `npm run play -- show`) plus `match`: Decks mit Kartennamen und KI je Sitz, Ergebnis, Verlauf als
  Zeilen, bei Simulationsspielen Hash, Spielnummer und der ganze Job. Gilt auch für „Partie speichern“ im Spiel.

## Startbildschirm (`PlayScreen.svelte`)

Deck-Panels mit Aushängeschild (höchste Unit, `faceCard()`), Farben, Meta-Anteil; Schwierigkeit als Kacheln
(`LEVEL_TEXT`), Startwahl als Umschalter, Seed unter „Erweitert“, Fortsetzen zeigt Decks und Entscheidungszahl.

## Deckauswahl (`DeckPicker.svelte`, `deckgroups.ts`, Nutzerwunsch 27. Nov.)

Ein Dialog für Spiel und Deck-Reiter statt Dropdowns. Gruppen (`groupDecks`) in fester Reihenfolge: Eigene
Decks, je anderem Nutzer „Decks von …“, Labor-Decks, Meta (nach Anteil), Starter, Testdecks; eigene und fremde
nach Namen. Gruppen auf- und zuklappbar, Suche über Name/Id/Besitzer/Farbe (öffnet alle Treffergruppen), Zeile
mit Bildausschnitt der höchsten Unit (`faceCard`), Farben, Meta-Anteil; das gewählte Deck mit ✓ in der Mitte
der Liste, eine zugeklappte Gruppe mit dem gewählten Deck trägt einen Punkt. Am Handy ganzer Bildschirm, die
Liste bekommt den Fokus (keine Tastatur), am Desktop die Suche.

- Spiel: Klick auf ein Deck-Panel öffnet den Dialog. Eigenes Deck: Gruppe „Eigene Decks“ offen (ohne eigene
  Decks die Gruppe des gewählten), gemerkt in `localStorage` (`…play-deck`), sonst erstes eigenes. KI-Deck:
  zufällig (`randomDeck`: erst Gruppe, dann Deck darin, nur spielbare Decks `playable`), neu bei jeder neuen
  Partie, 🎲 am Panel und „Zufällig“ im Dialog; im Dialog nur die Gruppe des gewählten Decks offen. Nicht
  spielbare Decks (unvollständig, ≠ 50 Karten) sind ausgegraut mit Grund.
- Deck-Reiter: Startseite mit drei Kacheln (Neues Deck, Deck öffnen, Deck importieren). Öffnen zeigt alle
  Gruppen; fremde Decks (andere Nutzer, Meta, Starter, Test, Labor) schreibgeschützt mit „Kopieren und
  bearbeiten“, bei Meta Auswahl Konsens/Turnierliste (Spielen nimmt die gezeigte Liste, `M03T5`). „← Decks“
  fragt bei ungespeicherten Änderungen (Speichern/Verwerfen/Abbrechen), Löschen fragt immer. Import als eigene
  Seite mit „Aus Zwischenablage einfügen“. Kartensuche mit −/Anzahl/+ je Karte (− nur ab 1, + bis 4), Karten im
  Deck blau umrandet; das Kartendetail hat dieselben Knöpfe (`onremove`).
- Modale Dialoge nutzen `use:modal` (`src/app/lib/modal.ts`): Seite darunter scrollt nicht (`html.modal-open`)
  und steht nach dem Schließen exakt wie vorher. Kartendetail am Handy oben ausgerichtet, scrollt in sich,
  Schließen-Knopf fest oben rechts.

## Direktlinks zu Decks (`decklink.ts`, Nutzerwunsch 1. Dez.)

„Teilen“ im Deck-Reiter: am Handy der Teilen-Dialog, sonst Link in die Zwischenablage. Der Link führt immer zur
veröffentlichten App: `…/#deck?id=u-abc&n=Name&c=4GD05-066.1GD06-002-ALT1`.

- Die Liste (mit Varianten) steht im Link, er geht also ohne Anmeldung; alles hinter `#`, kein Server sieht es.
- `id` nur bei eigenen Decks ohne ungespeicherte Änderungen, Decks anderer Nutzer, Starter- und Testdecks (Meta-Ids
  wechseln). Hat die App das Deck, öffnet sie es selbst (aktueller Stand, Hinweis bei Abweichung), auch wenn es erst
  mit dem Abgleich kommt (`upgradeLink`); sonst schreibgeschützt „per Link geteilt“ mit Kopieren und Spielen
  (`pickDeck`, Id `link:…`).
- Der Link bleibt in der Adresse, solange sein Deck offen ist (Neuladen geht), danach `#decks`. Bei ungespeicherten
  Änderungen wird vorher gefragt. Links sind fremde Daten: `parseDeckHash` prüft Format und Grenzen.
- Manifest `launch_handler: navigate-existing`: die installierte App nimmt den Link im offenen Fenster. Ob ein Link
  in der App oder im Browser aufgeht, entscheidet das System (iPhone: immer im Browser). Keine Deck-Vorschau im
  Messenger, weil alles hinter `#` steht.

## Collections (Karten-Reiter, Nutzerwunsch 29. Nov.)

Umschalter „Alle Karten | Collections“ in `CardBrowser.svelte` (nicht im Labor). Dateien in
`src/app/components/collections/`, Zustand `src/app/lib/collections.svelte.ts` (`collections`, Runes), Speicher
`collectiondb.ts` (eigene IndexedDB, damit alte Tabs kein Versions-Upgrade blockieren), Listen `collectionlist.ts`,
Daten und Zusammenführen `src/data/collections.ts`, Abgleich in `docs/SYNC.md`.

- Übersicht: eigene und „Collections von …“ mit Farbe, Anzahl, Auge (beobachten). Neu/Bearbeiten: Name, Farbe, Privat.
- Geöffnet: alle Drucke (auch Token, Ressourcen), −/Anzahl/+ direkt an der Karte, sofort gespeichert; „Alle |
  Enthaltene | Fehlende“ (wird beim Zählen nicht neu berechnet, damit nichts unter dem Finger wegspringt). Der
  Variantenfilter gehört zur Collection („Alles zurücksetzen“ lässt ihn stehen); bei fremden startet er mit dem des
  Besitzers, Änderungen merkt sich nur das Gerät. Import (hinzufügen/ersetzen) und „Liste kopieren“ (auch ExBurst CSV).
- Symbole (`WatchBadges`): je beobachteter Collection ein Schildchen in ihrer Farbe in der Kartenübersicht,
  Kartensuche und Deckliste, dazu Zeilen im Kartendetail (eigene dort änderbar). Ohne Varianten „2(3)“ = 2 Standard,
  3 mit Varianten (Klammer nur, wenn verschieden); mit Varianten zählt jeder Druck für sich.
- Karten ohne ALT0 (R-001, EXB-001, EXR-001): Der erste Druck steht für die Standardkarte (`shownPrint`).

## Geprüft

1440×900, 1024×640 (Feld passt, „Main Phase beenden“ klickbar), 375×812 (kein waagerechtes Scrollen), Replay.
WebGPU o. Ä. war nicht nötig (CSS/SVG reichen). Prüfen im Browser per `javascript_tool` (Positionen messen) ist
zuverlässiger als verkleinerte Screenshots.
