# Texte für den Store-Eintrag (addons.mozilla.org)

## Name
YT Resume – Zusammenfassung mit Claude

## Zusammenfassung (max. 250 Zeichen)
Fügt auf YouTube einen Button hinzu, der die Untertitel eines Videos liest und mit Claude eine Zusammenfassung mit TL;DR, Kernpunkten und anklickbaren Zeitstempeln erstellt.

## Beschreibung
Keine Lust, ein 40-minütiges Video ganz anzuschauen? YT Resume fügt unter jedem YouTube-Video den Button „Zusammenfassen“ hinzu. Ein Klick liest die Untertitel des Videos und lässt Claude eine Zusammenfassung schreiben:

• TL;DR in zwei bis drei Sätzen
• Kernpunkte mit Zeitstempeln
• Fazit

Zwei Modi:
• Claude-Abo: Öffnet claude.ai in einem neuen Tab, der Prompt mit dem Transkript ist schon eingefügt. Du brauchst nur ein Claude-Konto.
• Claude API: Die Zusammenfassung erscheint direkt neben dem Video, und ein Klick auf einen Zeitstempel springt an die Stelle im Video. Dafür brauchst du einen eigenen API-Key von platform.claude.com (wird separat nach Verbrauch abgerechnet).

Die Sprache der Zusammenfassung ist einstellbar. Funktioniert bei allen Videos mit Untertiteln, auch automatisch erzeugten.

Die Erweiterung sammelt keine Daten. Untertitel und Videotitel werden nur auf Klick an Claude (Anthropic) gesendet. Details in der Datenschutzerklärung.

Diese Erweiterung ist ein unabhängiges Projekt und steht in keiner Verbindung zu YouTube, Google oder Anthropic.

## Kategorie
Sonstiges (alternativ: Datenschutz & Sicherheit passt nicht; „Werkzeuge für Websites“ / „Other“)

## Hinweise für die Prüfer (Notes to Reviewer)
The add-on is built with esbuild (bundled, not minified). background.js bundles the official Anthropic SDK (@anthropic-ai/sdk) from npm.
Build: Node.js 22, then `npm ci && npm run build`. Output: dist/firefox (identical to the uploaded package).
To test without an API key, use the default "Claude-Abo" mode: open any YouTube video with captions, click "✨ Zusammenfassen"; a claude.ai tab opens with the prompt inserted (a claude.ai account is needed to send it).
