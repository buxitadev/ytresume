# Datenschutzerklärung – YT Resume - AI

Stand: 15. Dezember 2026

YT Resume - AI fasst YouTube-Videos mit Claude (Anthropic) oder ChatGPT (OpenAI) zusammen; den Anbieter wählst du in den Einstellungen. Der Entwickler der Erweiterung erhält keine Daten. Die Erweiterung enthält keine Analyse- oder Tracking-Funktionen und keine Werbung.

## Welche Daten verarbeitet werden

Wenn du auf **Zusammenfassen** klickst, liest die Erweiterung auf der geöffneten YouTube-Seite Folgendes aus:
- Untertitel bzw. Transkript des Videos
- Videotitel, Kanalname und Video-URL

Ohne Klick wird nichts gelesen oder gesendet.

## Wohin die Daten gehen

Die Daten gehen nur an den Anbieter, den du gewählt hast:

- **Abo-Modus:** Die Daten werden in einem neuen Tab auf claude.ai bzw. chatgpt.com ins Eingabefeld eingefügt und zusätzlich in die Zwischenablage kopiert. An Anthropic bzw. OpenAI gehen sie erst, wenn du die Nachricht dort selbst absendest. Es gelten die Datenschutzbestimmungen des Anbieters.
- **API-Modus:** Die Daten werden direkt an die Claude API (api.anthropic.com) bzw. die OpenAI API (api.openai.com) gesendet, um die Zusammenfassung zu erzeugen. Bei OpenAI wird die Anfrage mit `store: false` gesendet, also nicht zur späteren Ansicht gespeichert. Es gelten die Bestimmungen des Anbieters für seine API.

Datenschutzbestimmungen von Anthropic: https://www.anthropic.com/legal/privacy
Datenschutzbestimmungen von OpenAI: https://openai.com/policies/privacy-policy

## Was lokal gespeichert wird

- Deine Einstellungen (Anbieter, Modus, Modell, Sprache) und gegebenenfalls deine API-Keys. Sie liegen im lokalen Speicher der Erweiterung in deinem Browserprofil und werden mit niemandem geteilt. Der Claude-API-Key wird ausschliesslich an api.anthropic.com gesendet, der OpenAI-API-Key ausschliesslich an api.openai.com.
- Fertige Zusammenfassungen werden nur im Arbeitsspeicher gehalten und beim Beenden des Browsers verworfen.
- Im Abo-Modus wird der vorbereitete Prompt kurz lokal zwischengespeichert, bis er auf claude.ai bzw. chatgpt.com eingefügt ist (höchstens 2 Minuten).

Wenn du die Erweiterung entfernst, löscht der Browser alle gespeicherten Daten der Erweiterung.

## Kontakt

Fragen zum Datenschutz: jan.buchster(at)gmail.com

Quellcode: https://github.com/buxitadev/ytresume
