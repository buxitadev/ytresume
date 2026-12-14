import { DEFAULTS } from "./prompt.js";

const ORIGINS = ["https://www.youtube.com/*", "https://api.anthropic.com/*", "https://claude.ai/*"];
const $ = (id) => document.getElementById(id);
const modeInputs = () => [...document.querySelectorAll("input[name=mode]")];

function updateVisibility() {
  const mode = modeInputs().find((i) => i.checked)?.value;
  $("apiFields").style.display = mode === "api" ? "" : "none";
}

async function load() {
  const s = { ...DEFAULTS, ...(await browser.storage.local.get(Object.keys(DEFAULTS))) };
  modeInputs().forEach((i) => { i.checked = i.value === s.mode; i.addEventListener("change", updateVisibility); });
  $("apiKey").value = s.apiKey;
  $("model").value = s.model;
  $("language").value = s.language;
  updateVisibility();
}

$("save").addEventListener("click", async () => {
  // Host-Berechtigungen sind in Firefox MV3 optional – beim Speichern (Klick) anfragen.
  const granted = await browser.permissions.request({ origins: ORIGINS });
  await browser.storage.local.set({
    mode: modeInputs().find((i) => i.checked)?.value || DEFAULTS.mode,
    apiKey: $("apiKey").value.trim(),
    model: $("model").value,
    language: $("language").value.trim() || DEFAULTS.language,
  });
  $("status").textContent = granted
    ? "Gespeichert ✓ – YouTube-Tabs neu laden."
    : "Gespeichert, aber ohne Zugriff auf youtube.com / claude.ai / api.anthropic.com funktioniert die Erweiterung nicht.";
});

load();
