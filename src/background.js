import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { PROVIDERS, SYSTEM_PROMPT, buildUserMessage, loadSettings } from "./prompt.js";
import { t } from "./i18n.js";

// Fertige Zusammenfassungen dieser Browser-Sitzung (videoId|provider|model|language -> Text)
const cache = new Map();

class UserFacingError extends Error {}

function describeError(err, lang) {
  if (err instanceof UserFacingError) return err.message;

  // Claude API – spezifischste Fehler zuerst
  const claude = { provider: "Claude" };
  if (err instanceof Anthropic.AuthenticationError) return t(lang, "badKey", claude);
  if (err instanceof Anthropic.PermissionDeniedError) return t(lang, "noPermission", claude);
  if (err instanceof Anthropic.RateLimitError) return t(lang, "rateLimit", claude);
  if (err instanceof Anthropic.NotFoundError) return t(lang, "modelNotFound", claude);
  if (err instanceof Anthropic.BadRequestError) {
    const message = err.error?.error?.message ?? err.message;
    if (/credit balance/i.test(message)) return t(lang, "noCreditClaude");
    return t(lang, "badRequest", { ...claude, message });
  }
  if (err instanceof Anthropic.APIConnectionError) return t(lang, "noConnection", claude);
  if (err instanceof Anthropic.APIError) return t(lang, "apiError", { ...claude, status: err.status ?? "?", message: err.message });

  // OpenAI API – spezifischste Fehler zuerst
  const openai = { provider: "OpenAI" };
  if (err instanceof OpenAI.AuthenticationError) return t(lang, "badKey", openai);
  if (err instanceof OpenAI.PermissionDeniedError) return t(lang, "noPermission", openai);
  if (err instanceof OpenAI.RateLimitError) {
    return err.code === "insufficient_quota" ? t(lang, "noCreditOpenAI") : t(lang, "rateLimit", openai);
  }
  if (err instanceof OpenAI.NotFoundError) return t(lang, "modelNotFound", openai);
  if (err instanceof OpenAI.BadRequestError) return t(lang, "badRequest", { ...openai, message: err.message });
  if (err instanceof OpenAI.APIConnectionError) return t(lang, "noConnection", openai);
  if (err instanceof OpenAI.APIError) return t(lang, "apiError", { ...openai, status: err.status ?? "?", message: err.message });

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
  if (final.stop_reason === "refusal") throw new UserFacingError(t(settings.uiLanguage, "refused", { provider: "Claude" }));
  if (final.stop_reason === "max_tokens") text += `\n\n*${t(settings.uiLanguage, "truncated")}*`;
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
        throw new UserFacingError(t(settings.uiLanguage, "refused", { provider: "ChatGPT" }));
      case "response.incomplete":
        text += `\n\n*${t(settings.uiLanguage, "truncated")}*`;
        break;
      case "response.failed":
        throw new UserFacingError(t(settings.uiLanguage, "requestFailed", { provider: "OpenAI", message: event.response?.error?.message ?? "" }));
      case "error":
        throw new UserFacingError(t(settings.uiLanguage, "requestFailed", { provider: "OpenAI", message: event.message ?? "" }));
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
      message: t(settings.uiLanguage, "noKey", { provider: isOpenAI ? "OpenAI" : "Claude" }),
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
      const { uiLanguage } = await loadSettings();
      port.postMessage({ type: "error", message: describeError(err, uiLanguage) });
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
