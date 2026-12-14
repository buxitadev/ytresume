import Anthropic from "@anthropic-ai/sdk";
import { DEFAULTS, SYSTEM_PROMPT, buildUserMessage } from "./prompt.js";

// Fertige Zusammenfassungen dieser Browser-Sitzung (videoId|model|language -> Text)
const cache = new Map();

async function getSettings() {
  return { ...DEFAULTS, ...(await browser.storage.local.get(Object.keys(DEFAULTS))) };
}

function describeError(err) {
  // Spezifischste Fehler zuerst
  if (err instanceof Anthropic.AuthenticationError) {
    return "API-Key ungültig. Bitte in den Einstellungen der Erweiterung prüfen.";
  }
  if (err instanceof Anthropic.PermissionDeniedError) {
    return "Der API-Key hat keine Berechtigung für dieses Modell.";
  }
  if (err instanceof Anthropic.RateLimitError) {
    return "Rate-Limit erreicht. Bitte kurz warten und erneut versuchen.";
  }
  if (err instanceof Anthropic.BadRequestError) {
    const msg = err.error?.error?.message ?? err.message;
    if (/credit balance/i.test(msg)) {
      return "Kein API-Guthaben mehr. Guthaben in der Claude Console unter Billing aufladen.";
    }
    return `Ungültige Anfrage: ${msg}`;
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return "Keine Verbindung zur Claude API.";
  }
  if (err instanceof Anthropic.APIError) {
    return `API-Fehler (${err.status ?? "?"}): ${err.message}`;
  }
  return err?.message ?? String(err);
}

async function summarize(port, msg, signal) {
  const settings = await getSettings();
  if (!settings.apiKey) {
    port.postMessage({
      type: "error",
      message: "Kein API-Key gesetzt. Öffne die Einstellungen der Erweiterung (Rechtsklick auf das Symbol → Erweiterung verwalten → Einstellungen).",
      openOptions: true,
    });
    return;
  }

  const cacheKey = `${msg.videoId}|${settings.model}|${settings.language}`;
  if (!msg.force && cache.has(cacheKey)) {
    port.postMessage({ type: "done", text: cache.get(cacheKey), cached: true });
    return;
  }

  const client = new Anthropic({
    apiKey: settings.apiKey,
    // Läuft im Hintergrund-Script der Erweiterung; der Key bleibt im lokalen Profil.
    dangerouslyAllowBrowser: true,
  });

  const params = {
    model: settings.model,
    max_tokens: 64000,
    output_config: { effort: "medium" },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: buildUserMessage({ ...msg, language: settings.language }),
      },
    ],
  };

  // Server-seitiger Fallback bei Ablehnungen durch Sicherheitsfilter
  // (für Haiku 5.5 nicht verfügbar).
  if (!settings.model.startsWith("claude-haiku")) {
    params.betas = ["server-side-fallback-2026-07-01"];
    params.fallbacks = "default";
  }

  const stream = client.beta.messages.stream(params, { signal });

  let text = "";
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      text += event.delta.text;
      port.postMessage({ type: "delta", text: event.delta.text });
    }
  }

  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") {
    port.postMessage({
      type: "error",
      message: "Claude hat die Zusammenfassung dieses Videos abgelehnt.",
    });
    return;
  }
  if (final.stop_reason === "max_tokens") {
    text += "\n\n*(Zusammenfassung wurde abgeschnitten.)*";
  }

  cache.set(cacheKey, text);
  port.postMessage({ type: "done", text, usage: final.usage });
}

browser.runtime.onConnect.addListener((port) => {
  if (port.name !== "ytresume") return;
  const controller = new AbortController();
  port.onDisconnect.addListener(() => controller.abort());

  port.onMessage.addListener(async (msg) => {
    if (msg.type !== "summarize") return;
    try {
      await summarize(port, msg, controller.signal);
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error("[ytresume]", err);
      port.postMessage({ type: "error", message: describeError(err) });
    }
  });
});

browser.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "openOptions") browser.runtime.openOptionsPage();
  if (msg?.type === "openClaude") browser.tabs.create({ url: "https://claude.ai/new" });
});

browser.action.onClicked.addListener(() => browser.runtime.openOptionsPage());
