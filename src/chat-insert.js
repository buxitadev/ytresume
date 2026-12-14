// Content-Script für claude.ai und chatgpt.com: fügt den vorbereiteten Prompt in das Eingabefeld ein.

const MAX_AGE_MS = 2 * 60 * 1000;

async function waitFor(fn, timeout = 15000, interval = 250) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, interval));
  }
  return null;
}

const EDITOR_SELECTORS = [
  // ChatGPT: angemeldet ProseMirror-Editor (#prompt-textarea), abgemeldet ein einfaches Textfeld
  "#prompt-textarea[contenteditable='true']",
  "textarea#prompt-textarea",
  "textarea#mobile-composer-prompt",
  // claude.ai und andere ProseMirror-Editoren
  "div.ProseMirror[contenteditable='true']",
  "[contenteditable='true'][role='textbox']",
  "fieldset [contenteditable='true']",
  "form textarea",
];

const isVisible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";

// Erstes sichtbares Eingabefeld (die Seiten haben teils versteckte Zweitfelder)
function findEditor() {
  for (const sel of EDITOR_SELECTORS) {
    const el = [...document.querySelectorAll(sel)].find(isVisible);
    if (el) return el;
  }
  return null;
}

function currentText(editor) {
  return editor instanceof HTMLTextAreaElement ? editor.value : editor.innerText;
}

function insertIntoTextarea(textarea, text) {
  textarea.focus();
  // 1. Wie getippt: löst die Eingabe-Ereignisse aus, auf die die Seite (React) hört
  if (document.execCommand("insertText", false, text) && textarea.value.includes(text.slice(0, 50))) return true;
  // 2. Fallback: Wert direkt setzen und ein input-Ereignis melden
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
  setter.call(textarea, text);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  return textarea.value.length > 0;
}

function insertIntoContentEditable(editor, text) {
  editor.focus();
  // Cursor ans Ende setzen
  const sel = window.getSelection();
  sel.selectAllChildren(editor);
  sel.collapseToEnd();
  // 1. Wie getippt (ProseMirror übernimmt das als normale Eingabe)
  document.execCommand("insertText", false, text);
  if (hasPrompt(editor, text)) return true;
  // 2. Als Einfügen-Ereignis (manche Seiten machen aus langem Text einen Anhang)
  try {
    const dt = new DataTransfer();
    dt.setData("text/plain", text);
    const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    editor.dispatchEvent(ev);
    if (ev.defaultPrevented) return "attachment"; // Seite hat das Einfügen selbst übernommen
  } catch (e) {
    console.debug("[ytresume] paste fehlgeschlagen:", e);
  }
  return hasPrompt(editor, text);
}

// Steht der Anfang des Prompts im Eingabefeld?
function hasPrompt(editor, text) {
  const probe = text.slice(0, 40).replace(/\s+/g, " ");
  return currentText(editor).replace(/\s+/g, " ").includes(probe);
}

// Senden-Knopf von ChatGPT bzw. claude.ai (deutsch und englisch)
const SEND_SELECTORS = [
  "button[data-testid='send-button']",
  "#composer-submit-button",
  "button[aria-label='Send message' i]",
  "button[aria-label='Nachricht senden' i]",
  "button[aria-label*='Send prompt' i]",
  "button[aria-label*='Prompt senden' i]",
];

function findSendButton(editor) {
  for (const sel of SEND_SELECTORS) {
    const b = [...document.querySelectorAll(sel)].find(isVisible);
    if (b) return b;
  }
  return editor.closest("form")?.querySelector("button[type='submit']") ?? null;
}

// Wartet, bis der Senden-Knopf aktiv ist (lange Texte werden ggf. erst als Anhang verarbeitet), und klickt ihn.
async function send(editor) {
  const button = await waitFor(() => {
    const b = findSendButton(editor);
    return b && !b.disabled && b.getAttribute("aria-disabled") !== "true" ? b : null;
  }, 30000);
  if (button) {
    button.click();
    return "Knopf";
  }
  // Fallback: Enter im Eingabefeld
  editor.focus();
  for (const type of ["keydown", "keypress", "keyup"]) {
    editor.dispatchEvent(new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
  }
  return "Enter";
}

function insertText(editor, text) {
  return editor instanceof HTMLTextAreaElement
    ? insertIntoTextarea(editor, text)
    : insertIntoContentEditable(editor, text);
}

async function run() {
  const { pendingPrompt } = await browser.storage.local.get("pendingPrompt");
  if (!pendingPrompt || Date.now() - pendingPrompt.ts > MAX_AGE_MS) return;
  // Nur auf der Seite einfügen, für die der Prompt gedacht ist
  if (pendingPrompt.host && !location.hostname.endsWith(pendingPrompt.host)) return;
  await browser.storage.local.remove("pendingPrompt");
  const { text } = pendingPrompt;

  // Die Seite baut das Eingabefeld nach dem Laden teils neu auf (Text geht verloren):
  // einfügen, kurz warten, prüfen – bis zu 5 Versuche.
  for (let attempt = 1; attempt <= 5; attempt++) {
    const editor = await waitFor(findEditor, 30000);
    if (!editor) {
      console.warn("[ytresume] Eingabefeld nicht gefunden – der Prompt liegt in der Zwischenablage.");
      return;
    }
    await new Promise((r) => setTimeout(r, attempt === 1 ? 1000 : 1500));
    const target = findEditor() ?? editor;
    const result = hasPrompt(target, text) ? true : insertText(target, text);
    await new Promise((r) => setTimeout(r, 1500));

    const current = findEditor() ?? target;
    const inserted = hasPrompt(current, text);
    const asAttachment = result === "attachment";
    console.info(`[ytresume] Versuch ${attempt}: ${inserted ? "Prompt im Eingabefeld" : "noch nicht im Eingabefeld"} (${current?.tagName ?? "kein Feld"}).`);
    if (inserted || asAttachment) {
      console.info(`[ytresume] Abgesendet per ${await send(current)}.`);
      return;
    }
  }
  console.warn("[ytresume] Prompt konnte nicht eingefügt werden – er liegt in der Zwischenablage.");
}

run().catch((e) => console.error("[ytresume]", e));
