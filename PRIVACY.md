# Datenschutzerklärung – YT Resume

Stand: 14. Dezember 2026

YT Resume fasst YouTube-Videos mit Claude (Anthropic) zusammen. Der Entwickler der Erweiterung erhält keine Daten. Die Erweiterung enthält keine Analyse- oder Tracking-Funktionen und keine Werbung.

## Welche Daten verarbeitet werden

Wenn du auf **Zusammenfassen** klickst, liest die Erweiterung auf der geöffneten YouTube-Seite Folgendes aus:
- Untertitel bzw. Transkript des Videos
- Videotitel, Kanalname und Video-URL

Ohne Klick wird nichts gelesen oder gesendet.

## Wohin die Daten gehen

- **Modus „Claude-Abo“:** Die Daten werden in einem neuen Tab auf claude.ai ins Eingabefeld eingefügt und zusätzlich in die Zwischenablage kopiert. An Anthropic gehen sie erst, wenn du die Nachricht dort selbst absendest. Es gelten die Datenschutzbestimmungen von Anthropic für claude.ai.
- **Modus „Claude API“:** Die Daten werden direkt an die Claude API von Anthropic (api.anthropic.com) gesendet, um die Zusammenfassung zu erzeugen. Es gelten die Bestimmungen von Anthropic für die API.

Datenschutzbestimmungen von Anthropic: https://www.anthropic.com/legal/privacy

## Was lokal gespeichert wird

- Deine Einstellungen (Modus, Modell, Sprache) und gegebenenfalls dein Claude-API-Key. Sie liegen im lokalen Speicher der Erweiterung in deinem Browserprofil und werden mit niemandem geteilt. Der API-Key wird ausschliesslich an api.anthropic.com gesendet.
- Fertige Zusammenfassungen werden nur im Arbeitsspeicher gehalten und beim Beenden des Browsers verworfen.
- Im Modus „Claude-Abo“ wird der vorbereitete Prompt kurz lokal zwischengespeichert, bis er auf claude.ai eingefügt ist (höchstens 2 Minuten).

Wenn du die Erweiterung entfernst, löscht der Browser alle gespeicherten Daten der Erweiterung.

## Kontakt

Fragen zum Datenschutz: jan.buchster(at)gmail.com

Quellcode: https://github.com/buxitadev/ytresume
