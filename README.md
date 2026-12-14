# YT Resume

Firefox-Erweiterung: Auf YouTube-Videos erscheint ein Button **✨ Zusammenfassen**. Er liest die Untertitel und zeigt eine Zusammenfassung von Claude in der rechten Spalte an. Die Zeitstempel darin kann man anklicken, dann springt das Video an diese Stelle.

## Build & Start

Voraussetzung: Node.js 22.

```bash
npm install
npm run build      # erzeugt dist/firefox und dist/chromium
npm start          # startet Firefox mit der Erweiterung (web-ext run)
npm run package    # erzeugt artifacts/ytresume-firefox-*.xpi und artifacts/ytresume-chromium-*.zip
```

**Firefox:** `about:debugging#/runtime/this-firefox` → „Temporäres Add-on laden…“ → die `.xpi`-Datei oder `dist/firefox/manifest.json` wählen.

**Edge / Vivaldi / Chrome / Brave:** Die Erweiterungsseite öffnen (`edge://extensions`, `vivaldi:extensions` oder `chrome://extensions`), den Entwicklermodus einschalten, auf „Entpackte Erweiterung laden“ klicken und den Ordner `dist/chromium` wählen (oder den entpackten Inhalt der Chromium-`.zip`).

## Einrichtung

1. Auf das Erweiterungssymbol klicken: Die Einstellungen öffnen sich.
2. Modus wählen:
   - **Claude-Abo** (Standard): Der Button öffnet claude.ai in einem neuen Tab und fügt Anweisungen und Transkript ins Eingabefeld ein. Mit Enter absenden. Es läuft über dein Abo, ein API-Key ist nicht nötig.
   - **Claude API**: Die Zusammenfassung erscheint direkt auf YouTube. Dafür braucht es einen API-Key (platform.claude.com → API Keys), der separat abgerechnet wird. Standardmodell ist Sonnet 5.5.
3. Auf **Speichern** klicken und den Zugriff auf youtube.com, claude.ai und api.anthropic.com erlauben. Danach offene YouTube-Tabs neu laden.

## Funktionsweise

- `src/content.js`: Fügt den Button ein. Holt die Untertitelspur aus den Player-Daten (bevorzugt manuelle Untertitel in der Browsersprache, sonst automatische). Liefert YouTube keine Daten, wird das Transkript-Panel der Seite geöffnet und ausgelesen.
- `src/claude-ai.js`: Fügt im Abo-Modus den vorbereiteten Prompt auf claude.ai ins Eingabefeld ein.
- `src/prompt.js`: Prompt-Texte und Standardeinstellungen.
- `src/background.js`: Ruft die Claude API über `@anthropic-ai/sdk` auf und streamt die Antwort zurück. Fertige Zusammenfassungen bleiben zwischengespeichert, solange Firefox läuft.
- `src/options.js` + `static/options.html`: Einstellungen (API-Key, Modell, Sprache).

## Neue Version veröffentlichen

Bei jedem Tag `v*` baut GitHub Actions (`.github/workflows/release.yml`) die Erweiterung, reicht die Firefox-Version bei addons.mozilla.org ein und legt die Dateien als GitHub-Release ab.

```bash
npm run bump -- 0.2.1
git commit -am "Version 0.2.1" && git tag v0.2.1 && git push && git push --tags
```

Einmalig nötig: die AMO-Zugangsschlüssel (addons.mozilla.org → Developer Hub → Tools → Manage API Keys) als Repository-Secrets `AMO_JWT_ISSUER` und `AMO_JWT_SECRET` hinterlegen.
