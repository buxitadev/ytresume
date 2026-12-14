import { DEFAULTS, PROVIDERS, loadSettings } from "./prompt.js";

const ORIGINS = [
  "https://www.youtube.com/*",
  "https://api.anthropic.com/*",
  "https://claude.ai/*",
  "https://api.openai.com/*",
  "https://chatgpt.com/*",
];
const $ = (id) => document.getElementById(id);
const radios = (name) => [...document.querySelectorAll(`input[name=${name}]`)];
const checked = (name) => radios(name).find((i) => i.checked)?.value;

function updateVisibility() {
  const provider = checked("provider") || DEFAULTS.provider;
  const mode = checked("mode");
  document.querySelectorAll(".providerName").forEach((el) => (el.textContent = PROVIDERS[provider].name));
  document.querySelectorAll(".chatHost").forEach((el) => (el.textContent = PROVIDERS[provider].chatHost));
  document.querySelectorAll(".apiFields[data-provider]").forEach((el) => {
    el.style.display = mode === "api" && el.dataset.provider === provider ? "" : "none";
  });
  $("chatFields").style.display = mode === "chat" ? "" : "none";
}

async function load() {
  const s = await loadSettings();
  for (const name of ["provider", "mode"]) {
    radios(name).forEach((i) => {
      i.checked = i.value === s[name];
      i.addEventListener("change", updateVisibility);
    });
  }
  $("autoSend").checked = s.autoSend;
  $("apiKey").value = s.apiKey;
  $("model").value = s.model;
  $("openaiKey").value = s.openaiKey;
  $("openaiModel").value = s.openaiModel;
  $("language").value = s.language;
  updateVisibility();
}

$("save").addEventListener("click", async () => {
  // Host-Berechtigungen sind in Firefox MV3 optional – beim Speichern (Klick) anfragen.
  const granted = await browser.permissions.request({ origins: ORIGINS });
  await browser.storage.local.set({
    provider: checked("provider") || DEFAULTS.provider,
    mode: checked("mode") || DEFAULTS.mode,
    autoSend: $("autoSend").checked,
    apiKey: $("apiKey").value.trim(),
    model: $("model").value,
    openaiKey: $("openaiKey").value.trim(),
    openaiModel: $("openaiModel").value,
    language: $("language").value.trim() || DEFAULTS.language,
  });
  $("status").textContent = granted
    ? "Gespeichert ✓ – YouTube-Tabs neu laden."
    : "Gespeichert, aber ohne die angefragten Website-Zugriffe funktioniert die Erweiterung nicht.";
});

load();
