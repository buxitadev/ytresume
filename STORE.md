# Texte für die Store-Einträge

# Firefox (addons.mozilla.org)

## Name
YT Resume - AI

## Zusammenfassung (max. 250 Zeichen)
Fügt auf YouTube einen Button hinzu, der die Untertitel eines Videos liest und mit Claude oder ChatGPT eine Zusammenfassung mit TL;DR, Kernpunkten und anklickbaren Zeitstempeln erstellt.

## Beschreibung
Keine Lust, ein 40-minütiges Video ganz anzuschauen? YT Resume fügt unter jedem YouTube-Video den Button „Zusammenfassen“ hinzu. Ein Klick liest die Untertitel des Videos und lässt Claude oder ChatGPT eine Zusammenfassung schreiben (Anbieter in den Einstellungen wählbar):

• TL;DR in zwei bis drei Sätzen
• Kernpunkte mit Zeitstempeln
• Fazit

Zwei Modi, für Claude und ChatGPT:
• Abo: Öffnet claude.ai bzw. chatgpt.com in einem neuen Tab und sendet den Prompt mit dem Transkript automatisch ab (abschaltbar). Du brauchst nur ein Konto beim Anbieter.
• API: Die Zusammenfassung erscheint direkt neben dem Video, und ein Klick auf einen Zeitstempel springt an die Stelle im Video. Dafür brauchst du einen eigenen API-Key von Anthropic oder OpenAI (wird separat nach Verbrauch abgerechnet).

Die Sprache der Zusammenfassung ist einstellbar. Funktioniert bei allen Videos mit Untertiteln, auch automatisch erzeugten.

Die Erweiterung sammelt keine Daten. Untertitel und Videotitel werden nur auf Klick an den gewählten Anbieter (Anthropic oder OpenAI) gesendet. Details in der Datenschutzerklärung.

Diese Erweiterung ist ein unabhängiges Projekt und steht in keiner Verbindung zu YouTube, Google, Anthropic oder OpenAI.

## Kategorie
Sonstiges (alternativ: Datenschutz & Sicherheit passt nicht; „Werkzeuge für Websites“ / „Other“)

## Hinweise für die Prüfer (Notes to Reviewer)
The add-on is built with esbuild (bundled, not minified). background.js bundles the official Anthropic SDK (@anthropic-ai/sdk) from npm.
Build: Node.js 22, then `npm ci && npm run build`. Output: dist/firefox (identical to the uploaded package).
To test without an API key, use the default "Claude-Abo" mode: open any YouTube video with captions, click "✨ Zusammenfassen"; a claude.ai tab opens with the prompt inserted (a claude.ai account is needed to send it).

---

# Chrome Web Store

Name, Beschreibung und Kategorie wie oben (Kategorie: „Tools“ bzw. „Produktivität“). Die Kurzbeschreibung kommt aus `manifest.json`.

## Grafiken
- Symbol 128×128: `dist/chromium/icon-128.png`
- Screenshot 1280×800: `store/screenshot-1280x800.png` (auch für Firefox verwendbar)
- Kleine Werbekachel 440×280: `store/promo-440x280.png`

## Datenschutz-Tab

**Alleiniger Zweck (Single purpose):**
Fasst YouTube-Videos zusammen: Liest auf Klick die Untertitel des geöffneten Videos und lässt Claude oder ChatGPT eine Zusammenfassung erstellen.

**Begründung der Berechtigungen:**
- `storage`: Speichert die Einstellungen (Modus, Modell, Sprache, optional API-Key) lokal.
- `clipboardWrite`: Kopiert im Modus „Claude-Abo“ den vorbereiteten Prompt als Rückfalllösung in die Zwischenablage, falls das automatische Einfügen auf claude.ai nicht klappt.
- Host `www.youtube.com`: Zeigt den Button und das Ergebnis auf der Videoseite an und liest die Untertitel des Videos.
- Host `claude.ai`: Fügt im Modus „Claude-Abo“ den Prompt ins Eingabefeld von claude.ai ein.
- Host `api.anthropic.com`: Sendet im API-Modus mit Claude das Transkript an die Claude API und empfängt die Zusammenfassung.
- Host `chatgpt.com`: Fügt im Abo-Modus mit ChatGPT den Prompt ins Eingabefeld von chatgpt.com ein.
- Host `api.openai.com`: Sendet im API-Modus mit ChatGPT das Transkript an die OpenAI API und empfängt die Zusammenfassung.

**Remote-Code:** Nein, es wird kein Code von aussen geladen oder ausgeführt.

**Datennutzung:** Nur „Website-Inhalte“ ankreuzen (Untertitel und Titel des Videos). Alle drei Bestätigungen ankreuzen: Die Daten werden nicht verkauft, nicht für fremde Zwecke verwendet und nicht zur Bonitätsprüfung genutzt.

**Datenschutzerklärung:** Hier ist eine öffentlich erreichbare URL nötig, z. B. `PRIVACY.md` auf deiner Website oder in einem öffentlichen Gist.
