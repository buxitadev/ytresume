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

function findEditor() {
  return (
    // ChatGPT (2026: einfaches Textfeld; früher ProseMirror-Editor mit id prompt-textarea)
    document.querySelector("textarea#mobile-composer-prompt") ||
    document.querySelector("#prompt-textarea[contenteditable='true'], textarea#prompt-textarea") ||
    // claude.ai und andere ProseMirror-Editoren
    document.querySelector("div.ProseMirror[contenteditable='true']") ||
    document.querySelector("[contenteditable='true'][role='textbox']") ||
    document.querySelector("fieldset [contenteditable='true']") ||
    document.querySelector("form textarea")
  );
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
  // 1. Als Einfügen-Ereignis (langen Text übernehmen claude.ai/chatgpt.com als Anhang)
  try {
    const dt = new DataTransfer();
    dt.setData("text/plain", text);
    const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    editor.dispatchEvent(ev);
    if (ev.defaultPrevented) return true;
  } catch (e) {
    console.debug("[ytresume] paste fehlgeschlagen:", e);
  }
  // 2. Fallback: als getippter Text
  return document.execCommand("insertText", false, text);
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

  const editor = await waitFor(findEditor);
  if (!editor) {
    console.warn("[ytresume] Eingabefeld nicht gefunden – Prompt liegt in der Zwischenablage.");
    return;
  }
  await new Promise((r) => setTimeout(r, 500)); // Editor fertig initialisieren lassen
  const ok = insertText(editor, pendingPrompt.text);
  console.info(`[ytresume] Prompt ${ok ? "eingefügt" : "konnte nicht eingefügt werden"} (${currentText(editor).length} Zeichen im Eingabefeld).`);
}

run();
