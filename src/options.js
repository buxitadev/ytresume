import { DEFAULTS, PROVIDERS, loadSettings } from "./prompt.js";
import { t } from "./i18n.js";

const ORIGINS = [
  "https://www.youtube.com/*",
  "https://api.anthropic.com/*",
  "https://claude.ai/*",
  "https://api.openai.com/*",
  "https://chatgpt.com/*",
];
// Sprache der Zusammenfassung, die zur jeweiligen Sprache der Erweiterung passt
const SUMMARY_LANGUAGE_FOR_UI = { de: "Deutsch", en: "English" };

const $ = (id) => document.getElementById(id);
const radios = (name) => [...document.querySelectorAll(`input[name=${name}]`)];
const checked = (name) => radios(name).find((i) => i.checked)?.value;
const uiLang = () => $("uiLanguage").value;

// Sprache der Zusammenfassung: Auswahlliste, bei „Andere …“ freies Textfeld
function summaryLanguage() {
  const v = $("languageSelect").value;
  return v === "__other" ? $("language").value.trim() : v;
}

function setSummaryLanguage(value) {
  const known = [...$("languageSelect").options].some((o) => o.value === value);
  $("languageSelect").value = known ? value : "__other";
  $("language").hidden = known;
  $("language").value = known ? "" : value;
}

function render() {
  const lang = uiLang();
  const provider = checked("provider") || DEFAULTS.provider;
  const mode = checked("mode") || DEFAULTS.mode;

  document.documentElement.lang = lang;
  document.title = `YT Resume - AI – ${t(lang, "settingsTitle")}`;
  document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(lang, el.dataset.i18n)));
  $("modeChatDesc").textContent = t(lang, "modeChatDesc", { host: PROVIDERS[provider].chatHost });
  document.querySelectorAll("option[data-tag]").forEach((o) => {
    o.textContent = `${o.dataset.label} (${t(lang, o.dataset.tag)})`;
  });
  $("language").placeholder = t(lang, "otherLanguagePlaceholder");
  document.querySelectorAll(".fields[data-provider]").forEach((el) => {
    el.hidden = !(mode === "api" && el.dataset.provider === provider);
  });
}

async function load() {
  const s = await loadSettings();
  for (const name of ["provider", "mode"]) {
    radios(name).forEach((i) => {
      i.checked = i.value === s[name];
      i.addEventListener("change", render);
    });
  }
  $("apiKey").value = s.apiKey;
  $("model").value = s.model;
  $("openaiKey").value = s.openaiKey;
  $("openaiModel").value = s.openaiModel;
  $("uiLanguage").value = s.uiLanguage;
  setSummaryLanguage(s.language);
  $("languageSelect").addEventListener("change", () => {
    const other = $("languageSelect").value === "__other";
    $("language").hidden = !other;
    if (other) { $("language").value = ""; $("language").focus(); }
  });

  $("uiLanguage").addEventListener("change", (e) => {
    // Hat man die Sprache der Zusammenfassung nicht selbst geändert, wechselt sie mit.
    const previous = e.target.value === "de" ? "en" : "de";
    if (summaryLanguage() === SUMMARY_LANGUAGE_FOR_UI[previous]) {
      setSummaryLanguage(SUMMARY_LANGUAGE_FOR_UI[e.target.value]);
    }
    render();
  });
  render();
}

$("save").addEventListener("click", async () => {
  const lang = uiLang();
  // Host-Berechtigungen sind in Firefox MV3 optional – beim Speichern (Klick) anfragen.
  const granted = await browser.permissions.request({ origins: ORIGINS });
  await browser.storage.local.set({
    provider: checked("provider") || DEFAULTS.provider,
    mode: checked("mode") || DEFAULTS.mode,
    apiKey: $("apiKey").value.trim(),
    model: $("model").value,
    openaiKey: $("openaiKey").value.trim(),
    openaiModel: $("openaiModel").value,
    uiLanguage: lang,
    language: summaryLanguage() || SUMMARY_LANGUAGE_FOR_UI[lang],
  });
  $("status").textContent = t(lang, granted ? "saved" : "savedNoPermission");
  $("status").classList.toggle("warn", !granted);
});

load();
