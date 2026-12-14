import { PROVIDERS, buildChatPrompt, loadSettings } from "./prompt.js";
import { t } from "./i18n.js";

// Content-Script für youtube.com: Button, Transkript holen, Zusammenfassung anzeigen.

const BTN_ID = "ytresume-btn";
const PANEL_ID = "ytresume-panel";

let port = null;
let panelVideoId = null;
let lang = "de"; // Sprache der Erweiterung, aus den Einstellungen

// ---------- Hilfsfunktionen ----------

function currentVideoId() {
  if (location.pathname !== "/watch") return null;
  return new URLSearchParams(location.search).get("v");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeout = 8000, interval = 200) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await sleep(interval);
  }
  return null;
}

function fmtTime(sec) {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

function parseTime(str) {
  return str.split(":").reduce((acc, p) => acc * 60 + Number(p), 0);
}

// Setzt bereits escapetes HTML ohne innerHTML (DOMParser).
function setHtml(el, html) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  el.replaceChildren(...doc.body.childNodes);
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// ---------- Player-Daten ----------

// Sucht ein JSON-Objekt ab `start` im HTML (mit Klammerzählung, Strings beachtet).
function extractJsonObject(src, start) {
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return src.slice(start, i + 1);
  }
  return null;
}

async function getPlayerResponse(videoId) {
  // 1. Direkt vom Player der Seite (funktioniert auch nach SPA-Navigation)
  try {
    const player = document.getElementById("movie_player");
    const pr = player?.wrappedJSObject?.getPlayerResponse?.();
    if (pr) {
      const obj = JSON.parse(window.wrappedJSObject.JSON.stringify(pr));
      if (obj?.videoDetails?.videoId === videoId) return obj;
    }
  } catch (e) {
    console.debug("[ytresume] getPlayerResponse:", e);
  }
  // 2. Watch-Seite neu laden und ytInitialPlayerResponse auslesen
  const html = await (await fetch(`/watch?v=${encodeURIComponent(videoId)}`, { credentials: "include" })).text();
  const marker = html.indexOf("ytInitialPlayerResponse = {");
  if (marker < 0) return null;
  const json = extractJsonObject(html, html.indexOf("{", marker));
  return json ? JSON.parse(json) : null;
}

function pickTrack(tracks) {
  const uiLang = (navigator.language || "en").slice(0, 2);
  const manual = tracks.filter((t) => t.kind !== "asr");
  const asr = tracks.filter((t) => t.kind === "asr");
  return (
    manual.find((t) => t.languageCode?.startsWith(uiLang)) ||
    manual.find((t) => t.languageCode?.startsWith("en")) ||
    manual[0] ||
    asr[0] ||
    tracks[0]
  );
}

function trackName(t) {
  return t.name?.simpleText || t.name?.runs?.map((r) => r.text).join("") || t.languageCode;
}

// Fasst Untertitel-Events zu Zeilen von ~30 Sekunden zusammen (spart Tokens).
function linesFromCues(cues) {
  const lines = [];
  let cur = null;
  for (const { start, text } of cues) {
    const t = text.replace(/\s+/g, " ").trim();
    if (!t) continue;
    if (!cur || start - cur.start >= 30) {
      cur = { start, parts: [] };
      lines.push(cur);
    }
    cur.parts.push(t);
  }
  return lines.map((l) => `[${fmtTime(l.start)}] ${l.parts.join(" ")}`).join("\n");
}

// ---------- Transkript: Variante A (timedtext-API) ----------

async function transcriptFromTimedText(pr) {
  const tracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  if (!tracks?.length) return null;
  const track = pickTrack(tracks);
  const url = new URL(track.baseUrl, location.origin);
  url.searchParams.set("fmt", "json3");
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) return null;
  const body = await res.text();
  if (!body.trim()) return null; // YouTube liefert ohne PO-Token manchmal leere Antworten
  const data = JSON.parse(body);
  const cues = (data.events || [])
    .filter((e) => e.segs)
    .map((e) => ({ start: (e.tStartMs || 0) / 1000, text: e.segs.map((s) => s.utf8 || "").join("") }));
  const transcript = linesFromCues(cues);
  return transcript ? { transcript, trackName: trackName(track) } : null;
}

// ---------- Transkript: Variante B (Transkript-Panel der Seite auslesen) ----------

const SEGMENT_SEL = "ytd-transcript-segment-renderer, transcript-segment-view-model";

function readSegments() {
  return [...document.querySelectorAll(SEGMENT_SEL)]
    .map((el) => {
      // Alte UI: .segment-timestamp/.segment-text; neue UI (2026): ytwTranscriptSegmentViewModel…
      const ts =
        el.querySelector(
          ".segment-timestamp, .ytwTranscriptSegmentViewModelTimestamp, [class*='Timestamp']:not([class*='A11y'])"
        )?.textContent.trim() || "";
      const textEl = el.querySelector(".segment-text, .ytAttributedStringHost, [role='text']");
      let text = (textEl?.textContent || el.textContent || "").trim();
      if (ts && text.startsWith(ts)) text = text.slice(ts.length).trim();
      return { start: /^\d+(:\d+)+$/.test(ts) ? parseTime(ts) : 0, text };
    })
    .filter((s) => s.text);
}

async function transcriptFromPanel() {
  let segs = readSegments();
  let opened = false;
  if (!segs.length) {
    const btn =
      document.querySelector("ytd-video-description-transcript-section-renderer button") ||
      document.querySelector("button[aria-label*='ranscript' i], button[aria-label*='Transkript' i]");
    if (!btn) return null;
    btn.click();
    opened = true;
    await waitFor(() => document.querySelectorAll(SEGMENT_SEL).length, 10000);
    await sleep(500); // Segmente fertig rendern lassen
    segs = readSegments();
  }
  if (opened) {
    document
      .querySelector("ytd-engagement-panel-section-list-renderer[target-id*='transcript'] #visibility-button button")
      ?.click();
  }
  const transcript = linesFromCues(segs);
  return transcript ? { transcript, trackName: "Transkript-Panel" } : null;
}

async function getTranscript(videoId) {
  const pr = await getPlayerResponse(videoId);
  try {
    const r = await transcriptFromTimedText(pr);
    if (r) return { ...r, pr };
  } catch (e) {
    console.debug("[ytresume] timedtext fehlgeschlagen:", e);
  }
  const r = await transcriptFromPanel();
  return r ? { ...r, pr } : null;
}

// ---------- Darstellung ----------

function inlineMd(s) {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[(\d{1,2}(?::\d{2}){1,2})\]/g, '<a href="#" class="ytresume-ts" data-t="$1">$1</a>');
}

function renderMarkdown(md) {
  const out = [];
  let inList = false;
  for (const raw of md.split("\n")) {
    const line = raw.trimEnd();
    const li = line.match(/^\s*[-*]\s+(.*)$/);
    if (li) {
      if (!inList) { out.push("<ul>"); inList = true; }
      out.push(`<li>${inlineMd(li[1])}</li>`);
      continue;
    }
    if (inList) { out.push("</ul>"); inList = false; }
    const h = line.match(/^#{1,6}\s+(.*)$/);
    if (h) out.push(`<h3>${inlineMd(h[1])}</h3>`);
    else if (line.trim()) out.push(`<p>${inlineMd(line)}</p>`);
  }
  if (inList) out.push("</ul>");
  return out.join("");
}

function ensurePanel() {
  let panel = document.getElementById(PANEL_ID);
  if (panel) return panel;

  panel = document.createElement("div");
  panel.id = PANEL_ID;
  setHtml(panel, `
    <div class="ytresume-head">
      <span class="ytresume-title">${escapeHtml(t(lang, "panelTitle"))}</span>
      <span class="ytresume-actions">
        <button class="ytresume-icon" data-act="copy" title="${escapeHtml(t(lang, "copy"))}">⧉</button>
        <button class="ytresume-icon" data-act="retry" title="${escapeHtml(t(lang, "retry"))}">↻</button>
        <button class="ytresume-icon" data-act="close" title="${escapeHtml(t(lang, "close"))}">✕</button>
      </span>
    </div>
    <div class="ytresume-status"></div>
    <div class="ytresume-body"></div>`);

  panel.addEventListener("click", (e) => {
    const ts = e.target.closest(".ytresume-ts");
    if (ts) {
      e.preventDefault();
      const video = document.querySelector("video");
      if (video) { video.currentTime = parseTime(ts.dataset.t); video.play(); }
      return;
    }
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "close") { stopStream(); panel.remove(); panelVideoId = null; }
    if (act === "retry") startSummary(true);
    if (act === "copy") navigator.clipboard.writeText(panel.dataset.raw || "");
    if (e.target.closest("[data-act='options']")) browser.runtime.sendMessage({ type: "openOptions" });
  });

  const secondary = document.querySelector("#secondary-inner") || document.querySelector("#secondary");
  if (secondary && secondary.offsetParent !== null) {
    secondary.prepend(panel);
  } else {
    panel.classList.add("ytresume-floating");
    document.body.append(panel);
  }
  return panel;
}

function setStatus(panel, html) {
  setHtml(panel.querySelector(".ytresume-status"), html);
}

function stopStream() {
  if (port) { port.disconnect(); port = null; }
}

// ---------- Ablauf ----------

async function startSummary(force = false) {
  const videoId = currentVideoId();
  if (!videoId) return;
  stopStream();

  const panel = ensurePanel();
  panelVideoId = videoId;
  panel.dataset.raw = "";
  const body = panel.querySelector(".ytresume-body");
  body.replaceChildren();
  setStatus(panel, `<span class="ytresume-spinner"></span> ${escapeHtml(t(lang, "readingCaptions"))}`);

  let data;
  try {
    data = await getTranscript(videoId);
  } catch (e) {
    console.error("[ytresume]", e);
  }
  if (panelVideoId !== videoId) return; // inzwischen weiter navigiert
  if (!data) {
    setStatus(panel, escapeHtml(t(lang, "noCaptions")));
    return;
  }

  const vd = data.pr?.videoDetails || {};
  const title = vd.title || document.querySelector("ytd-watch-metadata h1")?.textContent.trim() || "";
  const channel = vd.author || document.querySelector("ytd-watch-metadata #channel-name a")?.textContent.trim() || "";
  const words = data.transcript.split(/\s+/).length;

  const settings = await loadSettings();
  lang = settings.uiLanguage;
  const providerName = PROVIDERS[settings.provider].name;
  panel.querySelector(".ytresume-title").textContent = t(lang, "panelTitleWith", { provider: providerName });
  if (settings.mode === "chat") {
    await openInChat(panel, settings.provider, {
      title, channel,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      trackName: data.trackName,
      transcript: data.transcript,
      language: settings.language,
    }, words);
    return;
  }

  setStatus(panel, `<span class="ytresume-spinner"></span> ${escapeHtml(t(lang, "summarizing", { provider: providerName, words: words.toLocaleString() }))}`);

  let text = "";
  let scheduled = false;
  const render = () => {
    scheduled = false;
    setHtml(body, renderMarkdown(text));
    panel.dataset.raw = text;
  };

  port = browser.runtime.connect({ name: "ytresume" });
  const myPort = port;
  port.onMessage.addListener((msg) => {
    if (myPort !== port) return;
    if (msg.type === "delta") {
      text += msg.text;
      if (!scheduled) { scheduled = true; requestAnimationFrame(render); }
    } else if (msg.type === "done") {
      text = msg.text;
      render();
      setStatus(panel, msg.cached ? escapeHtml(t(lang, "fromCache")) : "");
      stopStream();
    } else if (msg.type === "error") {
      setStatus(
        panel,
        `<span class="ytresume-error">${escapeHtml(msg.message)}</span>` +
          (msg.openOptions ? ` <button class="ytresume-link" data-act="options">${escapeHtml(t(lang, "openSettings"))}</button>` : "")
      );
      stopStream();
    }
  });
  port.postMessage({
    type: "summarize",
    force,
    videoId,
    title,
    channel,
    trackName: data.trackName,
    transcript: data.transcript,
  });
}

// Abo-Modus: Prompt vorbereiten und claude.ai bzw. chatgpt.com in neuem Tab öffnen.
async function openInChat(panel, provider, data, words) {
  const { chatHost } = PROVIDERS[provider];
  const text = buildChatPrompt(data);
  await browser.storage.local.set({ pendingPrompt: { text, host: chatHost, ts: Date.now() } });
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch (e) {
    console.debug("[ytresume] Zwischenablage:", e);
  }
  browser.runtime.sendMessage({ type: "openChat", provider });
  setStatus(
    panel,
    escapeHtml(
      t(lang, "openedChat", { host: chatHost, words: words.toLocaleString() }) +
        (copied ? " " + t(lang, "clipboardHint") : "")
    )
  );
}

function makeButton() {
  const btn = document.createElement("button");
  btn.id = BTN_ID;
  btn.type = "button";
  btn.textContent = t(lang, "button");
  btn.title = t(lang, "buttonTitle");
  btn.addEventListener("click", () => startSummary(false));
  return btn;
}

function injectButton() {
  const videoId = currentVideoId();
  const existing = document.getElementById(BTN_ID);

  if (!videoId) {
    existing?.remove();
    return;
  }
  // Panel eines anderen Videos entfernen
  if (panelVideoId && panelVideoId !== videoId) {
    stopStream();
    document.getElementById(PANEL_ID)?.remove();
    panelVideoId = null;
  }

  const anchor = document.querySelector("ytd-watch-metadata #top-row #owner");
  const upToDate = existing?.textContent === t(lang, "button");
  if (existing && upToDate && existing.isConnected && (!anchor || anchor.contains(existing))) return;
  existing?.remove();

  const btn = makeButton();
  if (anchor) {
    anchor.append(btn);
  } else {
    btn.classList.add("ytresume-floating-btn");
    document.body.append(btn);
  }
}

// YouTube ist eine SPA: bei Navigation und periodisch prüfen, ob der Button da ist.
document.addEventListener("yt-navigate-finish", () => setTimeout(injectButton, 300));
setInterval(injectButton, 1500);
injectButton();

// Sprache der Erweiterung laden und bei Änderungen in den Einstellungen übernehmen
loadSettings().then((s) => { lang = s.uiLanguage; injectButton(); });
browser.storage.onChanged.addListener((changes) => {
  if (changes.uiLanguage) { lang = changes.uiLanguage.newValue ?? "de"; injectButton(); }
});
