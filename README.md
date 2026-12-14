# YT Resume

Firefox-Erweiterung: Auf YouTube-Videos erscheint ein Button **✨ Zusammenfassen**. Er liest die Untertitel und lässt sie von Claude oder ChatGPT zusammenfassen (in den Einstellungen wählbar). Die Zeitstempel darin kann man anklicken, dann springt das Video an diese Stelle.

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
   - **Anbieter:** Claude (Standard) oder ChatGPT.
   - **Abo** (Standard): Der Button öffnet claude.ai bzw. chatgpt.com in einem neuen Tab, fügt Anweisungen und Transkript ins Eingabefeld ein und sendet sie automatisch ab (in den Einstellungen abschaltbar). Es läuft über dein Abo, ein API-Key ist nicht nötig.
   - **API**: Die Zusammenfassung erscheint direkt auf YouTube. Dafür braucht es einen API-Key (Claude: platform.claude.com → API Keys, Standardmodell Sonnet 5.5; OpenAI: platform.openai.com → API keys, Standardmodell GPT-6.2 Sol), der separat abgerechnet wird.
3. Auf **Speichern** klicken und den Zugriff auf die angefragten Websites erlauben. Danach offene YouTube-Tabs neu laden.

## Funktionsweise

- `src/content.js`: Fügt den Button ein. Holt die Untertitelspur aus den Player-Daten (bevorzugt manuelle Untertitel in der Browsersprache, sonst automatische). Liefert YouTube keine Daten, wird das Transkript-Panel der Seite geöffnet und ausgelesen.
- `src/chat-insert.js`: Fügt im Abo-Modus den vorbereiteten Prompt auf claude.ai bzw. chatgpt.com ins Eingabefeld ein.
- `src/prompt.js`: Prompt-Texte und Standardeinstellungen.
- `src/background.js`: Ruft die Claude API (`@anthropic-ai/sdk`) bzw. die OpenAI Responses API (`openai`) auf und streamt die Antwort zurück. Fertige Zusammenfassungen bleiben zwischengespeichert, solange Firefox läuft.
- `src/options.js` + `static/options.html`: Einstellungen (API-Key, Modell, Sprache).

## Neue Version veröffentlichen

Bei jedem Tag `v*` baut GitHub Actions (`.github/workflows/release.yml`) die Erweiterung, reicht sie bei addons.mozilla.org und im Chrome Web Store ein und legt die Dateien als GitHub-Release ab. Ein Store, dessen Secrets fehlen, wird übersprungen.

```bash
npm run bump -- 0.2.1
git commit -am "Version 0.2.1" && git tag v0.2.1 && git push && git push --tags
```

Einmalig nötige Repository-Secrets:

| Store | Secrets | Woher |
|---|---|---|
| Firefox | `AMO_JWT_ISSUER`, `AMO_JWT_SECRET` | addons.mozilla.org → Developer Hub → Tools → Manage API Keys |
| Chrome | `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, `CWS_REFRESH_TOKEN` | Google Cloud OAuth-Client, Anleitung: https://github.com/fregante/chrome-webstore-upload-keys |
| Chrome | `CWS_PUBLISHER_ID`, `CWS_EXTENSION_ID` | Chrome Web Store Developer Dashboard (Konto bzw. Erweiterung) |

Die erste Version in beiden Stores von Hand einreichen (Store-Eintrag, Screenshots, Datenschutz). Texte dafür stehen in `STORE.md`.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
