import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { PROVIDERS, SYSTEM_PROMPT, buildUserMessage, loadSettings } from "./prompt.js";

// Fertige Zusammenfassungen dieser Browser-Sitzung (videoId|provider|model|language -> Text)
const cache = new Map();

const TRUNCATED = "\n\n*(Zusammenfassung wurde abgeschnitten.)*";

class UserFacingError extends Error {}

function describeError(err) {
  if (err instanceof UserFacingError) return err.message;

  // Claude API – spezifischste Fehler zuerst
  if (err instanceof Anthropic.AuthenticationError) return "Claude-API-Key ungültig. Bitte in den Einstellungen prüfen.";
  if (err instanceof Anthropic.PermissionDeniedError) return "Der Claude-API-Key hat keine Berechtigung für dieses Modell.";
  if (err instanceof Anthropic.RateLimitError) return "Claude: Rate-Limit erreicht. Bitte kurz warten und erneut versuchen.";
  if (err instanceof Anthropic.BadRequestError) {
    const msg = err.error?.error?.message ?? err.message;
    if (/credit balance/i.test(msg)) return "Kein Claude-API-Guthaben mehr. In der Claude Console unter Billing aufladen.";
    return `Ungültige Anfrage an Claude: ${msg}`;
  }
  if (err instanceof Anthropic.APIConnectionError) return "Keine Verbindung zur Claude API.";
  if (err instanceof Anthropic.APIError) return `Claude-API-Fehler (${err.status ?? "?"}): ${err.message}`;

  // OpenAI API – spezifischste Fehler zuerst
  if (err instanceof OpenAI.AuthenticationError) return "OpenAI-API-Key ungültig. Bitte in den Einstellungen prüfen.";
  if (err instanceof OpenAI.PermissionDeniedError) return "Der OpenAI-API-Key hat keine Berechtigung für dieses Modell.";
  if (err instanceof OpenAI.RateLimitError) {
    if (err.code === "insufficient_quota") return "Kein OpenAI-API-Guthaben mehr. Unter platform.openai.com → Billing aufladen.";
    return "OpenAI: Rate-Limit erreicht. Bitte kurz warten und erneut versuchen.";
  }
  if (err instanceof OpenAI.NotFoundError) return `OpenAI: Modell nicht gefunden oder nicht freigeschaltet (${err.message}).`;
  if (err instanceof OpenAI.BadRequestError) return `Ungültige Anfrage an OpenAI: ${err.message}`;
  if (err instanceof OpenAI.APIConnectionError) return "Keine Verbindung zur OpenAI API.";
  if (err instanceof OpenAI.APIError) return `OpenAI-API-Fehler (${err.status ?? "?"}): ${err.message}`;

  return err?.message ?? String(err);
}

// Streamt die Antwort von Claude; ruft onText für jedes Textstück auf und gibt den ganzen Text zurück.
async function streamClaude(settings, userMessage, signal, onText) {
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
    messages: [{ role: "user", content: userMessage }],
  };
  // Server-seitiger Fallback bei Ablehnungen durch Sicherheitsfilter (für Haiku 5.5 nicht verfügbar).
  if (!settings.model.startsWith("claude-haiku")) {
    params.betas = ["server-side-fallback-2026-07-01"];
    params.fallbacks = "default";
  }

  const stream = client.beta.messages.stream(params, { signal });
  let text = "";
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      text += event.delta.text;
      onText(event.delta.text);
    }
  }
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") throw new UserFacingError("Claude hat die Zusammenfassung dieses Videos abgelehnt.");
  if (final.stop_reason === "max_tokens") text += TRUNCATED;
  return text;
}

// Streamt die Antwort von ChatGPT über die Responses API.
async function streamOpenAI(settings, userMessage, signal, onText) {
  const client = new OpenAI({
    apiKey: settings.openaiKey,
    // Läuft im Hintergrund-Script der Erweiterung; der Key bleibt im lokalen Profil.
    dangerouslyAllowBrowser: true,
  });

  const stream = await client.responses.create(
    {
      model: settings.openaiModel,
      instructions: SYSTEM_PROMPT,
      input: userMessage,
      reasoning: { effort: "low" },
      store: false,
      stream: true,
    },
    { signal }
  );

  let text = "";
  for await (const event of stream) {
    switch (event.type) {
      case "response.output_text.delta":
        text += event.delta;
        onText(event.delta);
        break;
      case "response.refusal.delta":
        throw new UserFacingError("ChatGPT hat die Zusammenfassung dieses Videos abgelehnt.");
      case "response.incomplete":
        text += TRUNCATED;
        break;
      case "response.failed":
        throw new UserFacingError(`OpenAI: ${event.response?.error?.message ?? "Anfrage fehlgeschlagen."}`);
      case "error":
        throw new UserFacingError(`OpenAI: ${event.message ?? "Fehler beim Streamen."}`);
    }
  }
  return text;
}

async function summarize(port, msg, signal) {
  const settings = await loadSettings();
  const isOpenAI = settings.provider === "openai";
  const key = isOpenAI ? settings.openaiKey : settings.apiKey;
  const model = isOpenAI ? settings.openaiModel : settings.model;

  if (!key) {
    port.postMessage({
      type: "error",
      message: `Kein ${isOpenAI ? "OpenAI" : "Claude"}-API-Key gesetzt. Bitte in den Einstellungen der Erweiterung eintragen.`,
      openOptions: true,
    });
    return;
  }

  const cacheKey = `${msg.videoId}|${settings.provider}|${model}|${settings.language}`;
  if (!msg.force && cache.has(cacheKey)) {
    port.postMessage({ type: "done", text: cache.get(cacheKey), cached: true });
    return;
  }

  const userMessage = buildUserMessage({ ...msg, language: settings.language });
  const onText = (t) => port.postMessage({ type: "delta", text: t });
  const text = isOpenAI
    ? await streamOpenAI(settings, userMessage, signal, onText)
    : await streamClaude(settings, userMessage, signal, onText);

  cache.set(cacheKey, text);
  port.postMessage({ type: "done", text });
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
  if (msg?.type === "openChat") {
    const provider = PROVIDERS[msg.provider] ?? PROVIDERS.claude;
    browser.tabs.create({ url: provider.chatUrl });
  }
});

browser.action.onClicked.addListener(() => browser.runtime.openOptionsPage());
