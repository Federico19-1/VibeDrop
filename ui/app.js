"use strict";

const YOUTUBE = /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?|shorts\/|live\/|clip\/)|youtu\.be\/)/i;
const ACTIVE = new Set(["downloading", "converting", "sending"]);

const LANGS = ["en", "it", "es"];
const THEMES = ["dark", "light", "system"];
const LANG_KEY = "lang";
const THEME_KEY = "theme";
const ZOOM_KEY = "zoom";
const WELCOME_KEY = "welcome_seen";
const MIN_ZOOM = 0.8;
const MAX_ZOOM = 1.5;
const ZOOM_STEP = 0.1;
const LOCALES = { it: "it-IT", en: "en-GB", es: "es-ES" };

/* The same page runs in the desktop window and in the Android app. */
const ANDROID = document.documentElement.dataset.platform === "android";

const STRINGS = window.UI_STRINGS || { en: {} };
const GUIDES = window.GUIDE_STEPS || { en: [] };

function readStorage(key) {
  try {
    return localStorage.getItem(key) || "";
  } catch (error) {
    return "";
  }
}

function downloadDetails(job) {
  const template = state.settings.download_details || "🎵 {title}\n⏱ Duration: {duration}\n📦 Size: {size}";
  return template
    .replaceAll("{title}", job.title || job.url || "")
    .replaceAll("{duration}", formatDuration(job.duration))
    .replaceAll("{size}", formatSize(job.size_mb));
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    /* a locked-down profile still gets the language for this session */
  }
}

function dismissStartupSplash() {
  const splash = document.getElementById("startup-splash");
  if (!splash) return;
  splash.classList.add("is-hidden");
  writeStorage(WELCOME_KEY, "1");
  window.setTimeout(() => splash.remove(), 260);
}

function setupStartupSplash() {
  const splash = document.getElementById("startup-splash");
  if (!splash || readStorage(WELCOME_KEY) === "1") {
    splash?.remove();
    return;
  }
  splash.addEventListener("click", dismissStartupSplash, { once: true });
  window.setTimeout(dismissStartupSplash, 1500);
}

function applyZoom(value) {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(value) || 1));
  document.documentElement.style.setProperty("--app-zoom", zoom);
  writeStorage(ZOOM_KEY, String(zoom));
  const zoomValue = document.getElementById("zoom-value");
  if (zoomValue) zoomValue.textContent = `${Math.round(zoom * 100)}%`;
  const zoomOut = document.getElementById("zoom-out");
  const zoomIn = document.getElementById("zoom-in");
  if (zoomOut) zoomOut.disabled = zoom <= MIN_ZOOM;
  if (zoomIn) zoomIn.disabled = zoom >= MAX_ZOOM;
}

function changeZoom(delta) {
  const current = Number(getComputedStyle(document.documentElement).getPropertyValue("--app-zoom")) || 1;
  applyZoom(Math.round((current + delta) * 10) / 10);
}

function setupTextareaResizing() {
  document.addEventListener("pointerdown", (event) => {
    const edge = event.target.closest(".textarea-resize__edge");
    if (!edge) return;
    const textarea = edge.parentElement?.querySelector("textarea");
    if (!textarea) return;
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = textarea.getBoundingClientRect().height;
    const onMove = (moveEvent) => {
      textarea.style.height = `${Math.max(62, startHeight + moveEvent.clientY - startY)}px`;
    };
    const onUp = () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp, { once: true });
  });
}

function setupTextContextMenu() {
  const menu = document.createElement("dialog");
  menu.className = "text-context-menu";
  menu.setAttribute("role", "menu");
  menu.innerHTML = `
    <button type="button" data-command="emoji" role="menuitem">Emoji <span>Win+. </span></button>
    <button type="button" data-command="undo" role="menuitem">Undo <span>Ctrl+Z</span></button>
    <button type="button" data-command="redo" role="menuitem">Redo <span>Ctrl+Shift+Z</span></button>
    <div class="text-context-menu__separator"></div>
    <button type="button" data-command="cut" role="menuitem">Cut <span>Ctrl+X</span></button>
    <button type="button" data-command="copy" role="menuitem">Copy <span>Ctrl+C</span></button>
    <button type="button" data-command="paste" role="menuitem">Paste <span>Ctrl+V</span></button>
    <button type="button" data-command="select-all" role="menuitem">Select all <span>Ctrl+A</span></button>
  `;
  document.body.append(menu);

  let activeField = null;
  let selectedTextValue = "";
  const isTextField = (target) => {
    if (target instanceof HTMLTextAreaElement || target.isContentEditable) return true;
    if (!(target instanceof HTMLInputElement)) return false;
    return !["button", "checkbox", "color", "file", "hidden", "radio", "range", "reset", "submit"].includes(
      target.type,
    );
  };
  const getTextField = (target) => {
    if (target instanceof Element) {
      const field = target.closest("input, textarea, [contenteditable='true']");
      return field && isTextField(field) ? field : null;
    }
    return null;
  };
  const hideMenu = () => {
    if (menu.open) menu.close();
  };

  const updateMenuState = () => {
    const hasSelection = Boolean(selectedTextValue);
    menu.querySelector('[data-command="undo"]').disabled = !activeField;
    menu.querySelector('[data-command="redo"]').disabled = !activeField;
    menu.querySelector('[data-command="cut"]').disabled =
      !activeField || !hasSelection;
    menu.querySelector('[data-command="copy"]').disabled = !hasSelection;
    menu.querySelector('[data-command="paste"]').disabled = !activeField;
  };

  document.addEventListener("contextmenu", (event) => {
    const field = getTextField(event.target);
    const pageSelection = window.getSelection()?.toString() || "";
    if (!field && !pageSelection) return;
    event.preventDefault();
    activeField = field;
    selectedTextValue = field ? selectedText(field) : pageSelection;
    updateMenuState();
    if (menu.open) menu.close();
    menu.style.position = "fixed";
    menu.showModal();
    menu.style.left = `${Math.max(8, Math.min(event.clientX, window.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(event.clientY, window.innerHeight - menu.offsetHeight - 8))}px`;
  });

  menu.addEventListener("click", async (event) => {
    if (event.target === menu) {
      hideMenu();
      return;
    }
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const command = button.dataset.command;
    if (command === "emoji") {
      toast("Use Win+. to open the Windows emoji picker.");
    } else if (command === "paste") {
      if (!activeField) return;
      try {
        const text = await readClipboard();
        if (!text) {
          toast(t("clipboard.empty"));
          hideMenu();
          return;
        }
        const start = activeField.selectionStart ?? activeField.value.length;
        const end = activeField.selectionEnd ?? start;
        activeField.setRangeText(text, start, end, "end");
        activeField.dispatchEvent(new Event("input", { bubbles: true }));
      } catch (error) {
        toast(error.message || t("clipboard.failed"));
      }
    } else if (command === "copy" || command === "cut") {
      const text = activeField ? selectedText(activeField) : selectedTextValue;
      if (text) {
        try {
          await copyText(text);
          if (command === "cut" && activeField) deleteSelectedText(activeField);
        } catch (error) {
          toast(error.message || t("clipboard.failed"));
        }
      }
    } else if (command === "select-all") {
      if (activeField) {
        activeField.focus();
        document.execCommand("selectAll");
      } else {
        const selection = window.getSelection();
        selection?.selectAllChildren(document.body);
        selectedTextValue = selection?.toString() || "";
      }
    } else {
      if (!activeField) return;
      document.execCommand(command === "select-all" ? "selectAll" : command);
    }
    hideMenu();
    activeField?.focus();
  });

  document.addEventListener("pointerdown", (event) => {
    if (menu.open && !menu.contains(event.target)) hideMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hideMenu();
  });
}

let currentLang = LANGS.includes(readStorage(LANG_KEY)) ? readStorage(LANG_KEY) : "en";

function t(key, values) {
  const table = STRINGS[currentLang] || STRINGS.en || {};
  let text = table[key];
  if (text == null) text = (STRINGS.en || {})[key];
  if (text == null) return key;
  if (!values) return text;
  return text.replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match,
  );
}

function guideSteps() {
  return GUIDES[currentLang] || GUIDES.en || [];
}

function linkCount(count) {
  return count === 1 ? t("link.one") : t("link.many", { count });
}

const el = {
  textarea: document.getElementById("urls"),
  add: document.getElementById("add"),
  urlCount: document.getElementById("url-count"),
  jobs: document.getElementById("jobs"),
  empty: document.getElementById("empty"),
  queueCount: document.getElementById("queue-count"),
  clear: document.getElementById("clear"),
  runtime: document.getElementById("runtime"),
  runtimeText: document.getElementById("runtime-text"),
  zoomOut: document.getElementById("zoom-out"),
  zoomIn: document.getElementById("zoom-in"),
  zoomValue: document.getElementById("zoom-value"),
  footPath: document.getElementById("output-path"),
  footSave: document.getElementById("foot-save"),
  paste: document.getElementById("paste"),
  saveLocal: document.getElementById("set-save-local"),
  chooseOutput: document.getElementById("choose-output"),
  resetOutput: document.getElementById("reset-output"),
  cookiesHint: document.getElementById("cookies-hint"),
  chooseCookies: document.getElementById("choose-cookies"),
  removeCookies: document.getElementById("remove-cookies"),
  toast: document.getElementById("toast"),
  settings: document.getElementById("settings"),
  form: document.getElementById("settings-form"),
  openSettings: document.getElementById("open-settings"),
  closeSettings: document.getElementById("close-settings"),
  cancelSettings: document.getElementById("cancel-settings"),
  token: document.getElementById("set-token"),
  chat: document.getElementById("set-chat"),
  bitrate: document.getElementById("set-bitrate"),
  output: document.getElementById("set-output"),
  downloadDetails: document.getElementById("set-download-details"),
  toggleToken: document.getElementById("toggle-token"),
  testTelegram: document.getElementById("test-telegram"),
  telegramStatus: document.getElementById("telegram-status"),
  findChat: document.getElementById("find-chat"),
  chatOptions: document.getElementById("chat-options"),
  languages: Array.from(document.querySelectorAll('input[name="set-language"]')),
  themes: Array.from(document.querySelectorAll('input[name="set-theme"]')),

  notesList: document.getElementById("notes-list"),
  notesEmpty: document.getElementById("notes-empty"),
  notesCount: document.getElementById("notes-count"),
  notesClear: document.getElementById("notes-clear"),
  noteForm: document.getElementById("note-form"),
  noteTitle: document.getElementById("note-title"),
  noteText: document.getElementById("note-text"),
  noteAdd: document.getElementById("note-add"),

  notice: document.getElementById("ytdlp-notice"),
  noticeText: document.getElementById("ytdlp-notice-text"),
  noticeDismiss: document.getElementById("ytdlp-dismiss"),
  ytdlpUpdate: document.getElementById("ytdlp-update"),
  ytdlpVersion: document.getElementById("ytdlp-version"),
  ytdlpOrigin: document.getElementById("ytdlp-origin"),
  ytdlpCheck: document.getElementById("ytdlp-check"),
  ytdlpStatus: document.getElementById("ytdlp-status"),

  appNotice: document.getElementById("app-notice"),
  appNoticeText: document.getElementById("app-notice-text"),
  appDismiss: document.getElementById("app-dismiss"),
  appOpen: document.getElementById("app-open"),
  appVersion: document.getElementById("app-version"),
  appLatest: document.getElementById("app-latest"),
  appCheck: document.getElementById("app-check"),
  appStatus: document.getElementById("app-status"),

  browser: document.getElementById("browser"),
  openBrowser: document.getElementById("open-browser"),
  browserClose: document.getElementById("browser-close"),
  browserTitle: document.getElementById("browser-title"),
  browserWhere: document.getElementById("browser-where"),
  browserStart: document.getElementById("browser-start"),
  browserResults: document.getElementById("browser-results"),
  browserLoading: document.getElementById("browser-loading"),
  browserError: document.getElementById("browser-error"),
  browserBack: document.getElementById("browser-back"),
  browserForward: document.getElementById("browser-forward"),
  browserHome: document.getElementById("browser-home"),
  browserQueue: document.getElementById("browser-queue"),
  browserQueueCount: document.getElementById("browser-queue-count"),
  browseModes: Array.from(document.querySelectorAll('input[name="browse-mode"]')),
  dialGrid: document.getElementById("dial-grid"),
  dialRecent: document.getElementById("dial-recent"),
  dialRecentList: document.getElementById("dial-recent-list"),
  dialForget: document.getElementById("dial-forget"),
  resultsTitle: document.getElementById("results-title"),
  resultsSub: document.getElementById("results-sub"),
  resultsList: document.getElementById("results-list"),
  resultsAll: document.getElementById("results-all"),
  resultsPin: document.getElementById("results-pin"),
  omniInput: document.getElementById("omni-input"),
  omniGlyph: document.getElementById("omni-glyph"),
  omniClear: document.getElementById("omni-clear"),
  omniGo: document.getElementById("omni-go"),
  omniPaste: document.getElementById("omni-paste"),
  omniPasteText: document.getElementById("omni-paste-text"),
  omniSuggest: document.getElementById("omni-suggest"),
  omniSuggestList: document.getElementById("omni-suggest-list"),
  peek: document.getElementById("browser-peek"),
  peekFrame: document.getElementById("peek-frame"),
  peekTitle: document.getElementById("peek-title"),
  peekMeta: document.getElementById("peek-meta"),
  peekGet: document.getElementById("peek-get"),
  peekCopy: document.getElementById("peek-copy"),
  peekOpen: document.getElementById("peek-open"),
  peekClose: document.getElementById("peek-close"),
  tileEditor: document.getElementById("tile-editor"),
  tileEditorTitle: document.getElementById("tile-editor-title"),
  tileForm: document.getElementById("tile-form"),
  tileLabel: document.getElementById("tile-label"),
  tileTarget: document.getElementById("tile-target"),
  tileCancel: document.getElementById("tile-cancel"),

  guide: document.getElementById("guide"),
  guideRail: document.getElementById("guide-rail"),
  guideStep: document.getElementById("guide-step"),
  guideTitle: document.getElementById("guide-title"),
  guideBody: document.getElementById("guide-body"),
  guideClose: document.getElementById("guide-close"),
  guideSkip: document.getElementById("guide-skip"),
  guideBack: document.getElementById("guide-back"),
  guideNext: document.getElementById("guide-next"),
  openGuide: document.getElementById("open-guide"),
};

const state = {
  settings: {},
  jobs: [],
  notes: [],
  ytdlp: { version: "", latest: "", outdated: false, source: "", checked_at: 0, error: "" },
  app: { version: "", latest: "", outdated: false, checked_at: 0, error: "", page: "" },
  rows: new Map(),
  notesSignature: "",
  toastTimer: 0,
  notesClearTimer: 0,
  guideIndex: 0,
  guideProgress: 0,
  guideAsked: false,
  settingsLoaded: false,
  prefsLoaded: false,
  refreshing: false,
  runtime: { ok: true, message: "" },
  cookies: false,
};

/* ── plumbing ─────────────────────────────────────────────────────────── */

async function api(path, body) {
  const options = body === undefined
    ? {}
    : {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      };
  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || t("error.http", { status: response.status }));
  return data;
}

function toast(message) {
  el.toast.textContent = message;
  if (ANDROID) raiseToast();
  el.toast.classList.add("is-on");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.toast.classList.remove("is-on"), 4200);
}

function normalizeUrl(raw) {
  const text = (raw || "").trim();
  return /^https?:\/\//i.test(text) ? text : `https://${text.replace(/^\/+/, "")}`;
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (value) => String(value).padStart(2, "0");
  return hours ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
}

function formatSize(mb) {
  if (!mb) return "";
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

function shortenPath(path) {
  if (!path) return t("folder");
  return path.length > 54 ? `…${path.slice(-52)}` : path;
}

/* ── language and theme ───────────────────────────────────────────────── */

function applyTheme(raw) {
  const theme = THEMES.includes(raw) ? raw : "dark";
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = theme === "system" ? "light dark" : theme;
  writeStorage(THEME_KEY, theme);
  if (ANDROID) tellPhoneTheme();
  for (const input of el.themes) input.checked = input.value === theme;
}

function activeTheme() {
  return document.documentElement.dataset.theme || "dark";
}

function applyLanguage(raw, { persist = true } = {}) {
  currentLang = LANGS.includes(raw) ? raw : "en";
  state.language = currentLang;
  document.documentElement.lang = currentLang;
  if (persist) writeStorage(LANG_KEY, currentLang);

  for (const node of document.querySelectorAll("[data-i18n]")) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of document.querySelectorAll("[data-i18n-placeholder]")) {
    node.placeholder = t(node.dataset.i18nPlaceholder);
  }
  for (const node of document.querySelectorAll("[data-i18n-aria-label]")) {
    node.setAttribute("aria-label", t(node.dataset.i18nAriaLabel));
  }

  for (const input of el.languages) input.checked = input.value === currentLang;
  el.toggleToken.textContent =
    el.token.type === "password" ? t("settings.show") : t("settings.hide");
  if (!el.findChat.disabled) el.findChat.textContent = t("settings.chat.find");
  if (!el.ytdlpCheck.disabled) el.ytdlpCheck.textContent = t("settings.ytdlp.check");
  if (!el.appCheck.disabled) el.appCheck.textContent = t("settings.app.check");
  if (!el.ytdlpUpdate.disabled) el.ytdlpUpdate.textContent = t("notice.update");

  buildGuideRail();
  showStep(state.guideIndex);

  if (state.jobs.length || state.rows.size) {
    el.jobs.replaceChildren();
    state.rows.clear();
    renderJobs(state.jobs);
  }
  state.notesSignature = "";
  renderNotes(state.notes);
  renderYtdlp(state.ytdlp);
  renderApp(state.app);
  if (el.browser.open) paintBrowser();
  setRuntime(state.runtime.ok, state.runtime.message);
  setFootPath(state.settings.output_dir);
  if (ANDROID) renderPhone();
  if (!el.chatOptions.hidden) {
    el.chatOptions.hidden = true;
    el.chatOptions.replaceChildren();
  }
  updateComposer();
}

async function savePreference(patch) {
  try {
    const data = await api("/api/settings", patch);
    state.settings = data.settings;
  } catch (error) {
    toast(error.message);
  }
}

/* ── clipboard ────────────────────────────────────────────────────────── */

async function readClipboard() {
  /* The local server reads the real OS clipboard and is the reliable path on
     Windows (and in WebView2, where the browser API is often blocked). The
     browser API stays as a fallback for systems the server cannot read. */
  let serverText = "";
  let serverError = null;
  try {
    const data = await api("/api/clipboard/read", {});
    serverText = data.text || "";
  } catch (error) {
    serverError = error;
  }
  if (serverText && serverText.trim()) return serverText;

  try {
    if (navigator.clipboard && window.isSecureContext) {
      const browserText = await navigator.clipboard.readText();
      if (browserText && browserText.trim()) return browserText;
    }
  } catch (error) {
    /* no browser clipboard either: fall through to the error below */
  }

  if (serverError) throw serverError;
  return serverText;
}

async function pasteInto(input, button) {
  button.disabled = true;
  try {
    const text = String(await readClipboard()).trim();
    if (!text) {
      toast(t("clipboard.empty"));
      return;
    }
    input.value = text.split(/\r?\n/)[0].trim();
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
    input.select();
    toast(t("clipboard.pasted"));
  } catch (error) {
    toast(error.message || t("clipboard.failed"));
  } finally {
    button.disabled = false;
  }
}

async function copyText(text) {
  try {
    await api("/api/clipboard/write", { text });
  } catch (error) {
    if (!navigator.clipboard || !window.isSecureContext) throw error;
    await navigator.clipboard.writeText(text);
  }
  toast(t("clipboard.copied"));
}

function selectedText(field) {
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    return field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0);
  }
  const selection = window.getSelection();
  return selection ? selection.toString() : "";
}

function deleteSelectedText(field) {
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    const start = field.selectionStart ?? 0;
    const end = field.selectionEnd ?? start;
    field.setRangeText("", start, end, "start");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  } else {
    document.execCommand("delete");
  }
}

document.addEventListener("copy", (event) => {
  const field = event.target instanceof Element
    ? event.target.closest("input, textarea, [contenteditable='true']")
    : null;
  const text = field ? selectedText(field) : window.getSelection()?.toString() || "";
  if (!text) return;
  event.preventDefault();
  void copyText(text).catch((error) => toast(error.message || t("clipboard.failed")));
});

document.addEventListener("cut", (event) => {
  const field = event.target instanceof Element
    ? event.target.closest("input, textarea, [contenteditable='true']")
    : null;
  const text = field ? selectedText(field) : "";
  if (!text) return;
  event.preventDefault();
  void copyText(text)
    .then(() => deleteSelectedText(field))
    .catch((error) => toast(error.message || t("clipboard.failed")));
});

/* ── composer ─────────────────────────────────────────────────────────── */

function links() {
  const seen = new Set();
  for (const piece of el.textarea.value.split(/[\s,;]+/)) {
    const url = piece.trim();
    if (url) seen.add(url);
  }
  return [...seen];
}

function validLinks() {
  return links().filter((url) => YOUTUBE.test(normalizeUrl(url)));
}

function updateComposer() {
  const valid = validLinks();
  el.urlCount.textContent = linkCount(valid.length);
  el.add.disabled = valid.length === 0;
}

async function submit() {
  const urls = links();
  if (!urls.length) {
    el.textarea.focus();
    toast(t("toast.link.empty"));
    return;
  }

  el.add.disabled = true;
  try {
    const result = await api("/api/jobs", { urls });
    if (result.added) {
      el.textarea.value = "";
      const ignored = result.rejected.length;
      toast(
        ignored
          ? t("toast.ignored", { added: result.added, ignored })
          : t("toast.queued", { count: result.added }),
      );
    } else {
      toast(t("toast.invalid"));
    }
    updateComposer();
    await refresh();
  } catch (error) {
    toast(error.message);
    el.add.disabled = false;
  }
}

/* ── queue rendering ──────────────────────────────────────────────────── */

function stateLabel(job) {
  const percent = job.progress == null ? null : Math.round(job.progress);
  switch (job.status) {
    case "queued": return t("job.queued");
    case "downloading":
      return percent == null ? t("job.downloading") : t("job.downloading.pct", { percent });
    case "converting": return t("job.converting");
    case "sending": return t("job.sending");
    case "done": return t("job.done");
    case "error": return t("job.error");
    default: return job.status;
  }
}

function makeRow(id) {
  const row = document.createElement("li");
  row.className = "job";
  row.dataset.id = id;
  row.innerHTML = `
    <span class="job__mark" aria-hidden="true"></span>
    <div class="job__main">
      <p class="job__title"></p>
      <p class="job__meta"></p>
      <p class="job__details" hidden></p>
      <p class="job__note" hidden></p>
    </div>
    <div class="job__actions"></div>
    <span class="job__bar" aria-hidden="true"><i></i></span>`;
  return row;
}

function setMark(row, job) {
  const kind = ACTIVE.has(job.status)
    ? "busy"
    : job.status === "done"
      ? "done"
      : job.status === "error"
        ? "error"
        : "queued";

  const mark = row.querySelector(".job__mark");
  if (mark.dataset.kind === kind) return;
  mark.dataset.kind = kind;
  mark.replaceChildren();

  if (kind === "busy") {
    const bars = document.createElement("span");
    bars.className = "bars";
    for (let index = 0; index < 3; index += 1) bars.append(document.createElement("i"));
    mark.append(bars);
    return;
  }

  const dot = document.createElement("i");
  dot.className = kind === "done" ? "dotdone" : kind === "error" ? "doterr" : "dotdot";
  mark.append(dot);
}

function setMeta(row, job) {
  const bits = [{ text: stateLabel(job) }];
  if (job.duration) bits.push({ text: formatDuration(job.duration), mono: true });
  if (job.size_mb) bits.push({ text: formatSize(job.size_mb), mono: true });
  if (job.telegram === "sent") bits.push({ text: t("job.sent") });
  if (job.telegram === "too_big") bits.push({ text: t("job.too_big") });
  if (job.telegram === "failed") bits.push({ text: t("job.telegram_failed") });

  const key = bits.map((bit) => bit.text).join("|");
  const meta = row.querySelector(".job__meta");
  if (meta.dataset.key === key) return;
  meta.dataset.key = key;

  meta.replaceChildren();
  bits.forEach((bit, index) => {
    if (index) {
      const separator = document.createElement("span");
      separator.className = "job__sep";
      separator.textContent = "·";
      meta.append(separator);
    }
    const span = document.createElement("span");
    span.textContent = bit.text;
    if (bit.mono) span.className = "job__num";
    meta.append(span);
  });
}

function setActions(row, job) {
  const key = `${job.status}|${job.file}|${job.telegram}`;
  if (row.dataset.actions === key) return;
  row.dataset.actions = key;

  const box = row.querySelector(".job__actions");
  box.replaceChildren();

  if (job.status === "error") {
    box.append(actionButton(t("job.retry"), () => post("/api/jobs/retry", { id: job.id })));
    return;
  }
  /* On the phone a song may have gone to Telegram only: no file to open, still a row. */
  if (job.status === "done" && !job.file && ANDROID) {
    box.append(actionButton(t("job.delete"), () => post("/api/jobs/delete", { id: job.id })));
  }
  if (job.status === "done" && job.file) {
    box.append(actionButton(t("job.open"), () => post("/api/jobs/reveal", { id: job.id })));
    box.append(actionButton(t("job.play"), () => post("/api/jobs/play", { id: job.id })));
    if (job.telegram !== "sent") {
      box.append(actionButton(t("job.send_again"), () => post("/api/jobs/send-again", { id: job.id })));
    }
    box.append(actionButton(t("job.delete"), () => post("/api/jobs/delete", { id: job.id })));
  }
}

function actionButton(label, handler) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btnlink";
  button.textContent = label;
  button.addEventListener("click", handler);
  return button;
}

async function post(path, body) {
  try {
    const data = await api(path, body);
    if (data.jobs) renderJobs(data.jobs);
    await refresh();
    return data;
  } catch (error) {
    toast(error.message);
    return null;
  }
}

function patchRow(row, job) {
  row.dataset.status = job.status;

  const title = row.querySelector(".job__title");
  const label = job.title || job.url;
  if (title.textContent !== label) {
    title.textContent = label;
    title.title = label;
  }

  setMark(row, job);
  setMeta(row, job);
  setActions(row, job);

  const details = row.querySelector(".job__details");
  const detailsText = job.status === "done" ? downloadDetails(job) : "";
  details.textContent = detailsText;
  details.hidden = !detailsText;

  const note = row.querySelector(".job__note");
  const text = job.status === "error" ? job.error : job.note;
  note.textContent = text || "";
  note.hidden = !text;

  const percent = job.status === "done" ? 100 : (job.progress ?? 0);
  row.style.setProperty("--p", String(percent / 100));
}

function renderJobs(jobs) {
  const seen = new Set();

  for (const job of jobs) {
    seen.add(job.id);
    let row = state.rows.get(job.id);
    if (!row) {
      row = makeRow(job.id);
      state.rows.set(job.id, row);
      el.jobs.append(row);
      row.classList.add("is-new");
      row.addEventListener("animationend", () => row.classList.remove("is-new"), { once: true });
    }
    patchRow(row, job);
  }

  for (const [id, row] of state.rows) {
    if (!seen.has(id)) {
      row.remove();
      state.rows.delete(id);
    }
  }

  el.empty.hidden = jobs.length > 0;
  el.queueCount.textContent = String(jobs.length);
  el.clear.disabled = !jobs.some((job) => job.status === "done" || job.status === "error");
}

/* ── destination folder (footer) ───────────────────────────────────────── */

/* The underline is the input's bottom border, so the input must be exactly as
   wide as its text (capped by the footer slot). CSS `field-sizing: content`
   does it natively; this measures the text where that is not supported. */
const FIELD_SIZING = Boolean(window.CSS?.supports?.("field-sizing", "content"));
let footMeasureContext = null;

function fitFootPath() {
  if (FIELD_SIZING) return;
  footMeasureContext ||= document.createElement("canvas").getContext("2d");
  const style = getComputedStyle(el.footPath);
  footMeasureContext.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const text = el.footPath.value || " ";
  el.footPath.style.width = `${Math.ceil(footMeasureContext.measureText(text).width) + 2}px`;
}

/* The poll runs every 1.2 s: it must never overwrite what the user is typing. */
function setFootPath(path, { force = false } = {}) {
  const value = ANDROID && state.settings.save_local === false
    ? t("foot.telegram_only")
    : path || "";
  if (force || document.activeElement !== el.footPath) {
    if (el.footPath.value !== value) el.footPath.value = value;
  }
  el.footPath.title = t("foot.open", { path: value });
  fitFootPath();
}

/* ── notes ────────────────────────────────────────────────────────────── */

function noteDate(seconds) {
  if (!seconds) return "";
  return new Intl.DateTimeFormat(LOCALES[currentLang] || "it-IT", {
    day: "numeric",
    month: "short",
  }).format(new Date(seconds * 1000));
}

function renderNotes(notes) {
  const list = Array.isArray(notes) ? notes : [];
  const signature = list.map((note) => `${note.id}|${note.created}|${note.text}`).join("\u0000");
  if (signature === state.notesSignature) return;
  state.notesSignature = signature;

  el.notesList.replaceChildren();
  for (const note of list) {
    const item = document.createElement("li");
    item.className = "note";
    item.dataset.id = note.id;

    const content = document.createElement("div");
    content.className = "note__content";
    const title = document.createElement("p");
    title.className = "note__title";
    title.textContent = note.title || note.text;
    content.append(title);
    if (note.body) {
      const body = document.createElement("p");
      body.className = "note__text";
      body.textContent = note.body;
      content.append(body);
    }

    const date = document.createElement("span");
    date.className = "note__date";
    date.textContent = noteDate(note.created);

    const actions = document.createElement("div");
    actions.className = "note__actions";
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "btnlink";
    copy.textContent = t("notes.copy");
    copy.setAttribute("aria-label", t("notes.copy.aria", { text: note.title.slice(0, 80) }));
    copy.addEventListener("click", () => copyText(note.text));
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "btnlink";
    edit.textContent = t("notes.edit");
    edit.addEventListener("click", () => startNoteEdit(item, note));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btnlink";
    remove.textContent = t("notes.delete");
    remove.setAttribute("aria-label", t("notes.delete.aria", { text: note.title.slice(0, 80) }));
    remove.addEventListener("click", () => deleteNote(note.id));
    actions.append(copy, edit, remove);

    item.append(content, date, actions);
    el.notesList.append(item);
  }

  el.notesEmpty.hidden = list.length > 0;
  el.notesCount.textContent = String(list.length);
  el.notesClear.disabled = list.length === 0;
  if (!list.length) resetNotesClear();
}

function startNoteEdit(item, note) {
  const content = item.querySelector(".note__content");
  content.replaceChildren();
  const title = document.createElement("input");
  title.className = "note__edit-title";
  title.value = note.title || note.text;
  title.maxLength = 240;
  const body = document.createElement("textarea");
  body.className = "note__edit-body";
  body.rows = 3;
  body.value = note.body || "";
  const actions = document.createElement("div");
  actions.className = "note__edit-actions";
  const save = document.createElement("button");
  save.type = "button";
  save.className = "btnlink";
  save.textContent = t("notes.save");
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "btnlink";
  cancel.textContent = t("notes.cancel");
  cancel.addEventListener("click", () => renderNotes(state.notes));
  save.addEventListener("click", async () => {
    save.disabled = true;
    try {
      const data = await api("/api/notes/update", {
        id: note.id,
        title: title.value,
        body: body.value,
      });
      state.notes = data.notes;
      renderNotes(data.notes);
      toast(t("settings.saved"));
    } catch (error) {
      toast(error.message);
      save.disabled = false;
    }
  });
  actions.append(save, cancel);
  content.append(title, body, actions);
  title.focus();
}

async function addNote(event) {
  if (event) event.preventDefault();
  const title = el.noteTitle.value;
  const body = el.noteText.value;
  if (!title.trim()) {
    el.noteTitle.focus();
    return;
  }

  el.noteAdd.disabled = true;
  try {
    const data = await api("/api/notes", { title, body });
    el.noteTitle.value = "";
    el.noteText.value = "";
    renderNotes(data.notes);
    toast(
      data.added > 1
        ? t("toast.notes.added", { count: data.added })
        : t("toast.note.added"),
    );
    el.noteText.focus();
  } catch (error) {
    toast(error.message);
  } finally {
    el.noteAdd.disabled = false;
  }
}

async function deleteNote(id) {
  try {
    const data = await api("/api/notes/delete", { id });
    renderNotes(data.notes);
  } catch (error) {
    toast(error.message);
  }
}

function resetNotesClear() {
  clearTimeout(state.notesClearTimer);
  state.notesClearTimer = 0;
  el.notesClear.textContent = t("notes.clear");
  delete el.notesClear.dataset.armed;
}

async function clearNotes() {
  if (!el.notesClear.dataset.armed) {
    el.notesClear.dataset.armed = "1";
    el.notesClear.textContent = t("notes.clear.confirm");
    state.notesClearTimer = setTimeout(resetNotesClear, 3600);
    return;
  }

  resetNotesClear();
  try {
    const data = await api("/api/notes/clear", {});
    renderNotes(data.notes);
    toast(t("toast.notes.cleared"));
  } catch (error) {
    toast(error.message);
  }
}

/* ── yt-dlp ───────────────────────────────────────────────────────────── */

const DISMISS_KEY = "ytdlp-dismissed";
let dismissedUpdate = localStorage.getItem(DISMISS_KEY) || "";

function renderYtdlp(info) {
  if (!info) return;
  state.ytdlp = info;

  el.ytdlpVersion.textContent = info.version || t("ytdlp.missing");
  el.ytdlpOrigin.textContent =
    info.source === "staged" ? t("ytdlp.source.staged") :
    info.source === "bundled" ? t("ytdlp.source.bundled") :
    info.source === "installed" ? t("ytdlp.source.installed") : "";
  el.ytdlpOrigin.title = info.location || "";

  const show = Boolean(info.outdated) && dismissedUpdate !== info.latest;
  el.notice.hidden = !show;
  if (show) {
    el.noticeText.textContent = t("notice.text", {
      current: info.version || "?",
      latest: info.latest,
    });
  }

  if (info.error) {
    el.ytdlpStatus.textContent = info.error;
    el.ytdlpStatus.dataset.error = "1";
  } else if (info.checked_at) {
    el.ytdlpStatus.textContent = info.outdated
      ? t("ytdlp.status.available", { version: info.latest })
      : t("ytdlp.status.current");
    el.ytdlpStatus.dataset.error = "0";
  }
}

async function updateYtdlp() {
  el.ytdlpUpdate.disabled = true;
  el.ytdlpUpdate.textContent = t("ytdlp.updating");
  try {
    const data = await api("/api/ytdlp/update", {});
    dismissedUpdate = "";
    localStorage.removeItem(DISMISS_KEY);
    renderYtdlp(data.ytdlp);
    if (data.ytdlp.changed) {
      toast(
        data.ytdlp.applied
          ? t("ytdlp.toast.updated", { version: data.ytdlp.version })
          : t("ytdlp.toast.staged", { version: data.ytdlp.version }),
      );
    } else {
      toast(t("ytdlp.toast.already", { version: data.ytdlp.version }));
    }
    await refresh();
  } catch (error) {
    toast(error.message);
  } finally {
    el.ytdlpUpdate.disabled = false;
    el.ytdlpUpdate.textContent = t("notice.update");
  }
}

async function checkYtdlp() {
  el.ytdlpCheck.disabled = true;
  el.ytdlpCheck.textContent = t("ytdlp.checking");
  el.ytdlpStatus.textContent = "";
  try {
    const data = await api("/api/ytdlp/check", {});
    renderYtdlp(data.ytdlp);
    toast(data.ytdlp.outdated
      ? t("ytdlp.toast.available", { version: data.ytdlp.latest })
      : t("ytdlp.toast.current", { version: data.ytdlp.version }));
  } catch (error) {
    el.ytdlpStatus.dataset.error = "1";
    el.ytdlpStatus.textContent = error.message;
  } finally {
    el.ytdlpCheck.disabled = false;
    el.ytdlpCheck.textContent = t("settings.ytdlp.check");
  }
}

/* ── VibeDrop's own version ───────────────────────────────────────────── */

const APP_DISMISS_KEY = "app-dismissed";
let dismissedRelease = readStorage(APP_DISMISS_KEY);

function renderApp(info) {
  if (!info) return;
  state.app = info;

  el.appVersion.textContent = info.version || "?";
  el.appLatest.textContent = info.outdated ? t("app.latest", { version: info.latest }) : "";

  const show = Boolean(info.outdated) && dismissedRelease !== info.latest;
  el.appNotice.hidden = !show;
  if (show) {
    el.appNoticeText.textContent = t("app.notice.text", {
      current: info.version || "?",
      latest: info.latest,
    });
  }

  if (info.error) {
    el.appStatus.textContent = info.error;
    el.appStatus.dataset.error = "1";
  } else if (info.checked_at) {
    el.appStatus.textContent = info.outdated
      ? t("app.status.available", { version: info.latest })
      : t("app.status.current");
    el.appStatus.dataset.error = "0";
  }
}

/* The app cannot replace itself: it is one .exe on Windows and a signed APK on
   the phone. All it can do is take the user to the page where both are kept. */
async function openExternal(url) {
  if (!url) return;
  if (ANDROID && window.VibeDropPhone?.openLink) {
    window.VibeDropPhone.openLink(url);
    return;
  }
  try {
    await api("/api/link/open", { url });
  } catch (error) {
    toast(error.message);
  }
}

async function checkApp() {
  el.appCheck.disabled = true;
  el.appCheck.textContent = t("app.checking");
  el.appStatus.textContent = "";
  try {
    const data = await api("/api/app/check", {});
    dismissedRelease = "";
    writeStorage(APP_DISMISS_KEY, "");
    renderApp(data.app);
    toast(data.app.outdated
      ? t("app.toast.available", { version: data.app.latest })
      : t("app.toast.current", { version: data.app.version }));
  } catch (error) {
    el.appStatus.dataset.error = "1";
    el.appStatus.textContent = error.message;
  } finally {
    el.appCheck.disabled = false;
    el.appCheck.textContent = t("settings.app.check");
  }
}

/* ── the built-in browser ─────────────────────────────────────────────── */

/* One page that behaves like a small browser pointed at YouTube. The furniture
   is Opera's: shortcut tiles on the start page, an address bar that searches as
   well as it opens, a paste-and-go button that shows up only while the clipboard
   holds a link, and a counter beside the bar that leads back to the queue. */

const svgIcon = (body, stroke = 1.4) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" ` +
  `stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const GLYPHS = {
  youtube: svgIcon('<rect x="2" y="5" width="20" height="14" rx="4"/><path d="M10.4 9.2 15 12l-4.6 2.8Z" fill="currentColor" stroke="none"/>'),
  music: svgIcon('<circle cx="6.5" cy="17.5" r="3"/><circle cx="17.5" cy="15.5" r="3"/><path d="M9.5 17.5V6.2l11-2.2v11.5"/>'),
  charts: svgIcon('<path d="M4 20V11M9.3 20V5M14.7 20v-6.5M20 20V8.5"/>', 1.7),
  search: svgIcon('<circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.4 15.4 20.5 20.5"/>'),
  link: svgIcon('<path d="M10 13.6a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.3 1.3"/><path d="M14 10.4a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.3-1.3"/>'),
  plus: svgIcon('<path d="M12 5.5v13M5.5 12h13"/>', 1.6),
  get: svgIcon('<path d="M12 4.5v11M7.6 11.4 12 15.8l4.4-4.4M5 19.5h14"/>', 1.6),
  copy: svgIcon('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15.5 6.2A2.2 2.2 0 0 0 13.3 4H6.2A2.2 2.2 0 0 0 4 6.2v7.1a2.2 2.2 0 0 0 2.2 2.2"/>'),
  play: svgIcon('<circle cx="12" cy="12" r="9"/><path d="M10.2 8.6 15.4 12l-5.2 3.4Z" fill="currentColor" stroke="none"/>'),
  history: svgIcon('<circle cx="12" cy="12" r="8"/><path d="M12 7.6V12l3 1.8"/>'),
};

const browser = {
  mode: "video",
  trail: [],
  at: -1,
  shortcuts: [],
  recent: [],
  queued: new Set(),
  peeking: null,
  suggestTimer: 0,
  suggestWords: [],
  suggestAt: -1,
  clipLink: "",
  clipTimer: 0,
  request: 0,
  editing: null,
  drag: null,
};

/* ── the shelf of shortcuts ───────────────────────────────────────────── */

function browserStore(store) {
  if (!store) return;
  browser.shortcuts = Array.isArray(store.shortcuts) ? store.shortcuts : [];
  browser.recent = Array.isArray(store.recent) ? store.recent : [];
  if (!el.browser.open) return;
  renderDial();
  renderRecent();
}

function tileGlyph(tile) {
  return GLYPHS[tile.glyph] || (tile.url ? GLYPHS.link : GLYPHS.search);
}

function renderDial() {
  const grid = el.dialGrid;
  grid.replaceChildren();

  for (const tile of browser.shortcuts) {
    const cell = document.createElement("li");
    cell.className = "dial__cell";
    cell.dataset.id = tile.id;
    cell.draggable = true;

    const open = document.createElement("button");
    open.type = "button";
    open.className = "dial__tile";
    open.innerHTML = `<span class="dial__face">${tileGlyph(tile)}</span>`;
    const name = document.createElement("span");
    name.className = "dial__name";
    name.textContent = tile.label;
    open.append(name);
    open.addEventListener("click", () => openTile(tile));

    const more = document.createElement("button");
    more.type = "button";
    more.className = "dial__more";
    more.textContent = "⋯";
    more.setAttribute("aria-label", t("browse.tile.menu", { name: tile.label }));
    more.addEventListener("click", (event) => {
      event.stopPropagation();
      openTileMenu(tile, more);
    });

    cell.append(open, more);
    cell.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      openTileMenu(tile, more);
    });
    grid.append(cell);
  }

  const add = document.createElement("li");
  add.className = "dial__cell";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "dial__tile dial__add";
  button.innerHTML = `<span class="dial__face">${GLYPHS.plus}</span>`;
  const label = document.createElement("span");
  label.className = "dial__name";
  label.textContent = t("browse.tile.add.short");
  button.append(label);
  button.addEventListener("click", () => openTileEditor(null));
  add.append(button);
  grid.append(add);
}

function renderRecent() {
  const list = el.dialRecentList;
  list.replaceChildren();
  el.dialRecent.hidden = browser.recent.length === 0;

  for (const row of browser.recent) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.innerHTML = row.kind === "url" ? GLYPHS.link : GLYPHS.history;
    const text = document.createElement("span");
    text.textContent = row.text;
    button.append(text);
    button.addEventListener("click", () => {
      setMode(row.mode || browser.mode);
      el.omniInput.value = row.text;
      updateOmni();
      if (row.kind === "url") void openUrl(row.text);
      else void runQuery(row.text);
    });
    item.append(button);
    list.append(item);
  }
}

/* ── the pages the browser can show ───────────────────────────────────── */

function openBrowser() {
  if (el.browser.open) return;
  el.browser.showModal();
  if (browser.at < 0) showView({ kind: "start" });
  else paintBrowser();
  watchClipboard(true);
  syncQueueCount();
  window.setTimeout(() => el.omniInput.focus(), 60);
}

function closeBrowser() {
  hideSuggest();
  peekClose();
  closeTileEditor();
  watchClipboard(false);
  if (el.browser.open) el.browser.close();
}

function showView(view, { push = true } = {}) {
  if (push) {
    browser.trail = browser.trail.slice(0, browser.at + 1);
    browser.trail.push(view);
    if (browser.trail.length > 24) browser.trail.shift();
    browser.at = browser.trail.length - 1;
  }
  paintBrowser();
}

function currentView() {
  return browser.trail[browser.at] || { kind: "start" };
}

function paintBrowser() {
  const view = currentView();
  const start = view.kind === "start";

  el.browserStart.hidden = !start;
  el.browserResults.hidden = start;
  el.browserError.hidden = true;
  el.browserLoading.hidden = true;

  el.browserBack.disabled = browser.at <= 0;
  el.browserForward.disabled = browser.at >= browser.trail.length - 1;

  el.browserTitle.textContent = t("browse.title");
  if (start) {
    el.browserWhere.textContent = t("browse.start.tag");
    el.omniInput.value = "";
    renderDial();
    renderRecent();
  } else {
    el.browserWhere.textContent = view.page?.title || "";
    el.omniInput.value = view.typed || "";
    renderHits(view.page);
  }
  updateOmni();
}

function renderHits(page) {
  if (!page) return;
  const items = page.items || [];
  el.resultsTitle.textContent = page.title || "";
  el.resultsSub.textContent = [
    page.kind === "search" ? t("browse.sub.search")
      : page.kind === "list" ? t("browse.sub.list")
      : page.kind === "video" ? t("browse.sub.one") : "",
    page.channel || "",
    t("browse.sub.count", { count: items.length }),
  ].filter(Boolean).join(" · ");

  el.resultsAll.hidden = items.length < 2;
  el.resultsPin.hidden = page.kind === "video";

  el.resultsList.replaceChildren();
  for (const item of items) el.resultsList.append(makeHit(item));
}

function makeHit(item) {
  const row = document.createElement("li");
  row.className = "hit";
  row.dataset.url = item.url;
  if (browser.queued.has(item.url)) row.classList.add("is-queued");

  const thumb = document.createElement("button");
  thumb.type = "button";
  thumb.className = "hit__thumb";
  thumb.setAttribute("aria-label", t("browse.peek", { title: item.title }));
  if (item.thumb) {
    const picture = document.createElement("img");
    picture.loading = "lazy";
    picture.decoding = "async";
    picture.alt = "";
    picture.src = item.thumb;
    picture.addEventListener("error", () => picture.remove(), { once: true });
    thumb.append(picture);
  }
  const play = document.createElement("span");
  play.className = "hit__play";
  play.innerHTML = GLYPHS.play;
  thumb.append(play);
  if (item.duration_text) {
    const time = document.createElement("span");
    time.className = "hit__time";
    time.textContent = item.duration_text;
    thumb.append(time);
  }
  thumb.addEventListener("click", () => peekOpen(item));

  const main = document.createElement("div");
  main.className = "hit__main";
  const title = document.createElement("p");
  title.className = "hit__title";
  const open = document.createElement("button");
  open.type = "button";
  open.className = "hit__open";
  open.textContent = item.title;
  open.addEventListener("click", () => peekOpen(item));
  title.append(open);

  const meta = document.createElement("p");
  meta.className = "hit__meta";
  const pieces = [
    item.channel,
    item.views,
    item.published,
    item.live && !item.duration_text ? t("browse.live") : "",
  ].filter(Boolean);
  pieces.forEach((piece, index) => {
    if (index) {
      const separator = document.createElement("span");
      separator.className = "hit__sep";
      separator.textContent = "·";
      meta.append(separator);
    }
    const span = document.createElement("span");
    span.textContent = piece;
    meta.append(span);
  });
  main.append(title, meta);

  const actions = document.createElement("div");
  actions.className = "hit__actions";
  const get = document.createElement("button");
  get.type = "button";
  get.className = "hit__get";
  get.innerHTML = GLYPHS.get;
  get.setAttribute("aria-label", t("browse.download.one", { title: item.title }));
  if (browser.queued.has(item.url)) get.dataset.done = "1";
  get.addEventListener("click", () => queueLinks([item.url], row, get));

  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "hit__copy";
  copy.innerHTML = GLYPHS.copy;
  copy.setAttribute("aria-label", t("browse.copy"));
  copy.addEventListener("click", () => {
    void copyText(item.url).catch((error) => toast(error.message || t("clipboard.failed")));
  });
  actions.append(get, copy);

  row.append(thumb, main, actions);
  return row;
}

/* ── asking YouTube ──────────────────────────────────────────────────── */

function browserBusy(on) {
  el.browserLoading.hidden = !on;
  if (!on) return;
  el.browserStart.hidden = true;
  el.browserResults.hidden = true;
  el.browserError.hidden = true;
}

function browserFailed(message) {
  el.browserLoading.hidden = true;
  el.browserError.hidden = false;
  el.browserError.textContent = message;
  const start = currentView().kind === "start";
  el.browserStart.hidden = !start;
  el.browserResults.hidden = start || !currentView().page;
}

async function runQuery(text, { push = true } = {}) {
  const typed = String(text || "").trim();
  if (!typed) return;
  hideSuggest();
  const ticket = ++browser.request;
  browserBusy(true);
  try {
    const data = await api("/api/browse/search", { query: typed, mode: browser.mode });
    if (ticket !== browser.request) return;
    browser.shortcuts = data.browser?.shortcuts || browser.shortcuts;
    browser.recent = data.browser?.recent || browser.recent;
    showView({ kind: "page", page: data.page, typed, mode: browser.mode }, { push });
  } catch (error) {
    if (ticket !== browser.request) return;
    browserFailed(error.message || t("browse.failed"));
  }
}

async function openUrl(url, { push = true } = {}) {
  const ticket = ++browser.request;
  browserBusy(true);
  try {
    const data = await api("/api/browse/open", { url });
    if (ticket !== browser.request) return;
    showView({ kind: "page", page: data.page, typed: url, mode: browser.mode }, { push });
  } catch (error) {
    if (ticket !== browser.request) return;
    browserFailed(error.message || t("browse.failed"));
  }
}

function openTile(tile) {
  if (tile.url) {
    void openUrl(tile.url);
    return;
  }
  setMode(tile.mode || "video");
  if (tile.query) {
    el.omniInput.value = tile.query;
    updateOmni();
    void runQuery(tile.query);
    return;
  }
  /* A tile that only names a place — YouTube, YouTube Music — does what a
     browser's shortcut to a search engine does: it waits for words. */
  showView({ kind: "start" });
  el.omniInput.focus();
}

function setMode(mode) {
  browser.mode = mode === "music" ? "music" : "video";
  for (const input of el.browseModes) input.checked = input.value === browser.mode;
}

/* ── the queue, from here ────────────────────────────────────────────── */

async function queueLinks(urls, row, button) {
  if (button) button.disabled = true;
  try {
    const data = await api("/api/jobs", { urls });
    state.jobs = data.jobs || [];
    renderJobs(state.jobs);
    for (const url of urls) browser.queued.add(url);
    if (row) row.classList.add("is-queued");
    for (const other of el.resultsList.querySelectorAll(".hit")) {
      if (!browser.queued.has(other.dataset.url)) continue;
      other.classList.add("is-queued");
      const mark = other.querySelector(".hit__get");
      if (mark) mark.dataset.done = "1";
    }
    syncQueueCount();
    toast(data.added ? t("toast.queued", { count: data.added }) : t("toast.invalid"));
  } catch (error) {
    toast(error.message);
  } finally {
    if (button) button.disabled = false;
  }
}

function queueAll() {
  const urls = (currentView().page?.items || []).map((item) => item.url).filter(Boolean);
  if (urls.length) void queueLinks(urls, null, el.resultsAll);
}

function syncQueueCount() {
  const waiting = state.jobs.filter(
    (job) => ACTIVE.has(job.status) || job.status === "queued",
  ).length;
  el.browserQueueCount.textContent = String(waiting);
  el.browserQueue.dataset.busy = waiting ? "1" : "0";
}

/* ── the song, played where it was found ─────────────────────────────── */

function peekOpen(item) {
  browser.peeking = item;
  el.peekTitle.textContent = item.title;
  el.peekMeta.textContent = [item.channel, item.duration_text, item.views]
    .filter(Boolean).join(" · ");
  const frame = document.createElement("iframe");
  frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.id)}?rel=0&modestbranding=1`;
  frame.title = item.title;
  frame.allow = "encrypted-media; picture-in-picture; fullscreen";
  frame.allowFullscreen = true;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  el.peekFrame.replaceChildren(frame);
  el.peek.hidden = false;
}

function peekClose() {
  el.peek.hidden = true;
  el.peekFrame.replaceChildren();
  browser.peeking = null;
}

/* ── the address bar ─────────────────────────────────────────────────── */

const LINKISH = /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\//i;

function isLink(text) {
  const value = String(text || "").trim();
  return Boolean(value) && !/\s/.test(value) && LINKISH.test(value);
}

function updateOmni() {
  const typed = el.omniInput.value.trim();
  const link = isLink(typed);

  el.omniClear.hidden = !typed;
  el.omniGo.hidden = !typed;
  /* Opera's paste-and-go: there only while the bar is empty and the clipboard
     has somewhere to go. The desktop reads the clipboard quietly, so it can
     even show which link it found; on a phone every peek raises a system
     warning, so there the button simply offers to try. */
  const offer = !typed && (ANDROID || Boolean(browser.clipLink));
  el.omniPaste.hidden = !offer;
  if (offer) {
    el.omniPasteText.textContent = ANDROID || !browser.clipLink
      ? t("browse.paste_go")
      : t("browse.paste_go.link", {
          link: browser.clipLink.replace(/^https?:\/\/(?:www\.)?/, "").slice(0, 44),
        });
  }
  el.omniGlyph.innerHTML = link ? GLYPHS.link : GLYPHS.search;
}

function submitOmni() {
  const typed = el.omniInput.value.trim();
  if (!typed) return;
  hideSuggest();
  if (isLink(typed)) void openUrl(typed);
  else void runQuery(typed);
}

async function pasteAndGo() {
  let link = browser.clipLink;
  if (!link) {
    try {
      const text = String(await readClipboard()).trim().split(/\s+/)[0];
      if (!isLink(text)) {
        toast(t("browse.clipboard.nolink"));
        return;
      }
      link = text;
    } catch (error) {
      toast(error.message || t("clipboard.failed"));
      return;
    }
  }
  el.omniInput.value = link;
  updateOmni();
  void openUrl(link);
}

/* A quiet look at the clipboard, so the button can appear by itself. Desktop
   only: Android shows the user a warning for every single read. */
function watchClipboard(on) {
  clearInterval(browser.clipTimer);
  browser.clipTimer = 0;
  if (!on || ANDROID) return;
  const peek = async () => {
    try {
      const data = await api("/api/clipboard/read", {});
      const text = String(data.text || "").trim().split(/\s+/)[0];
      const link = isLink(text) ? text : "";
      if (link === browser.clipLink) return;
      browser.clipLink = link;
      updateOmni();
    } catch (error) {
      /* no clipboard to read: the button simply never appears */
    }
  };
  void peek();
  browser.clipTimer = setInterval(() => {
    if (el.browser.open && !document.hidden) void peek();
  }, 2000);
}

/* ── what YouTube would have suggested ───────────────────────────────── */

function suggestSoon() {
  clearTimeout(browser.suggestTimer);
  const typed = el.omniInput.value.trim();
  if (typed.length < 2 || isLink(typed)) {
    hideSuggest();
    return;
  }
  browser.suggestTimer = window.setTimeout(async () => {
    try {
      const data = await api("/api/browse/suggest", { query: typed });
      if (el.omniInput.value.trim() !== typed) return;
      renderSuggest(typed, data.words || []);
    } catch (error) {
      hideSuggest();
    }
  }, 170);
}

function renderSuggest(typed, words) {
  browser.suggestWords = words;
  browser.suggestAt = -1;
  el.omniSuggestList.replaceChildren();
  if (!words.length) {
    hideSuggest();
    return;
  }
  words.forEach((word, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.index = String(index);
    button.innerHTML = GLYPHS.search;
    const text = document.createElement("span");
    const shared = word.toLowerCase().startsWith(typed.toLowerCase()) ? typed.length : 0;
    if (shared) {
      text.append(word.slice(0, shared));
      const rest = document.createElement("em");
      rest.textContent = word.slice(shared);
      text.append(rest);
    } else {
      text.textContent = word;
    }
    button.append(text);
    button.addEventListener("click", () => {
      el.omniInput.value = word;
      updateOmni();
      void runQuery(word);
    });
    item.append(button);
    el.omniSuggestList.append(item);
  });
  el.omniSuggest.hidden = false;
}

function hideSuggest() {
  clearTimeout(browser.suggestTimer);
  el.omniSuggest.hidden = true;
  el.omniSuggestList.replaceChildren();
  browser.suggestWords = [];
  browser.suggestAt = -1;
}

function moveSuggest(step) {
  const words = browser.suggestWords;
  if (!words.length) return false;
  browser.suggestAt = (browser.suggestAt + step + words.length + 1) % (words.length + 1);
  const buttons = Array.from(el.omniSuggestList.querySelectorAll("button"));
  for (const button of buttons) delete button.dataset.on;
  const picked = buttons[browser.suggestAt];
  if (picked) {
    picked.dataset.on = "1";
    picked.scrollIntoView({ block: "nearest" });
  }
  return true;
}

/* ── pinning, renaming, reordering ───────────────────────────────────── */

function openTileEditor(tile) {
  browser.editing = tile;
  el.tileEditorTitle.textContent = t(tile ? "browse.tile.edit" : "browse.tile.add");
  el.tileLabel.value = tile?.label || "";
  el.tileTarget.value = tile?.url || tile?.query || "";
  el.tileEditor.hidden = false;
  window.setTimeout(() => el.tileLabel.focus(), 40);
}

function closeTileEditor() {
  el.tileEditor.hidden = true;
  browser.editing = null;
}

async function saveTile(event) {
  event?.preventDefault();
  const label = el.tileLabel.value.trim();
  const target = el.tileTarget.value.trim();
  const editing = browser.editing;
  const body = isLink(target)
    ? { label, url: target, query: "", mode: browser.mode }
    : { label, query: target, url: "", mode: browser.mode };
  try {
    const data = editing
      ? await api("/api/browse/shortcuts/update", { id: editing.id, ...body })
      : await api("/api/browse/shortcuts/add", body);
    browserStore(data.browser);
    closeTileEditor();
    toast(t(editing ? "browse.tile.saved" : "browse.tile.added"));
  } catch (error) {
    toast(error.message);
  }
}

async function pinCurrent() {
  const view = currentView();
  if (view.kind !== "page") return;
  const body = view.page.kind === "search"
    ? { label: view.typed, query: view.typed, mode: view.mode }
    : { label: view.page.title, url: view.typed };
  try {
    const data = await api("/api/browse/shortcuts/add", body);
    browserStore(data.browser);
    toast(t("browse.tile.added"));
  } catch (error) {
    toast(error.message);
  }
}

let tileMenu = null;

function openTileMenu(tile, anchor) {
  if (!tileMenu) {
    tileMenu = document.createElement("dialog");
    tileMenu.className = "tile-menu";
    tileMenu.setAttribute("role", "menu");
    document.body.append(tileMenu);
    tileMenu.addEventListener("click", (event) => {
      if (event.target === tileMenu) tileMenu.close();
    });
  }
  tileMenu.replaceChildren();

  const index = browser.shortcuts.findIndex((row) => row.id === tile.id);
  const entries = [
    ["browse.tile.open", () => openTile(tile), false],
    ["browse.tile.edit", () => openTileEditor(tile), false],
    ["browse.tile.left", () => moveTile(tile.id, -1), index <= 0],
    ["browse.tile.right", () => moveTile(tile.id, 1), index >= browser.shortcuts.length - 1],
    ["browse.tile.remove", () => removeTile(tile.id), false],
  ];
  for (const [key, action, off] of entries) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "menuitem");
    button.textContent = t(key);
    button.disabled = Boolean(off);
    button.addEventListener("click", () => {
      tileMenu.close();
      action();
    });
    tileMenu.append(button);
  }

  tileMenu.showModal();
  const box = anchor.getBoundingClientRect();
  const menu = tileMenu.getBoundingClientRect();
  tileMenu.style.left =
    `${Math.min(Math.max(8, box.left), window.innerWidth - menu.width - 8)}px`;
  tileMenu.style.top = box.bottom + menu.height + 8 > window.innerHeight
    ? `${Math.max(8, box.top - menu.height - 4)}px`
    : `${box.bottom + 4}px`;
}

async function moveTile(id, step) {
  const ids = browser.shortcuts.map((tile) => tile.id);
  const from = ids.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= ids.length) return;
  ids.splice(to, 0, ids.splice(from, 1)[0]);
  await orderTiles(ids);
}

async function orderTiles(ids) {
  try {
    const data = await api("/api/browse/shortcuts/order", { ids });
    browserStore(data.browser);
  } catch (error) {
    toast(error.message);
  }
}

async function removeTile(id) {
  try {
    const data = await api("/api/browse/shortcuts/delete", { id });
    browserStore(data.browser);
    toast(t("browse.tile.removed"));
  } catch (error) {
    toast(error.message);
  }
}

async function forgetRecent() {
  try {
    const data = await api("/api/browse/recent/clear", {});
    browserStore(data.browser);
  } catch (error) {
    toast(error.message);
  }
}

/* Dragging a tile onto another puts it there, the way a speed dial does. */
function setupDial() {
  const clear = () => {
    browser.drag = null;
    for (const cell of el.dialGrid.children) cell.classList.remove("is-over", "is-dragging");
  };
  el.dialGrid.addEventListener("dragstart", (event) => {
    const cell = event.target.closest(".dial__cell");
    if (!cell?.dataset.id) return;
    browser.drag = cell.dataset.id;
    cell.classList.add("is-dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", cell.dataset.id);
  });
  el.dialGrid.addEventListener("dragover", (event) => {
    const cell = event.target.closest(".dial__cell");
    if (!browser.drag || !cell?.dataset.id) return;
    event.preventDefault();
    for (const other of el.dialGrid.children) other.classList.remove("is-over");
    if (cell.dataset.id !== browser.drag) cell.classList.add("is-over");
  });
  el.dialGrid.addEventListener("drop", (event) => {
    event.preventDefault();
    const cell = event.target.closest(".dial__cell");
    const moving = browser.drag;
    clear();
    if (!moving || !cell?.dataset.id || cell.dataset.id === moving) return;
    const ids = browser.shortcuts.map((tile) => tile.id);
    ids.splice(ids.indexOf(moving), 1);
    ids.splice(ids.indexOf(cell.dataset.id), 0, moving);
    void orderTiles(ids);
  });
  el.dialGrid.addEventListener("dragend", clear);
}

/* ── wiring ──────────────────────────────────────────────────────────── */

function setupBrowser() {
  el.openBrowser.addEventListener("click", openBrowser);
  el.browserClose.addEventListener("click", closeBrowser);
  el.browser.addEventListener("close", () => watchClipboard(false));
  el.browser.addEventListener("cancel", (event) => {
    /* Escape steps back through the browser before it leaves it. */
    if (!el.peek.hidden) {
      event.preventDefault();
      peekClose();
    } else if (!el.tileEditor.hidden) {
      event.preventDefault();
      closeTileEditor();
    } else if (!el.omniSuggest.hidden) {
      event.preventDefault();
      hideSuggest();
    } else if (browser.at > 0) {
      event.preventDefault();
      browser.at -= 1;
      paintBrowser();
    }
  });

  el.browserBack.addEventListener("click", () => {
    if (browser.at <= 0) return;
    browser.at -= 1;
    paintBrowser();
  });
  el.browserForward.addEventListener("click", () => {
    if (browser.at >= browser.trail.length - 1) return;
    browser.at += 1;
    paintBrowser();
  });
  el.browserHome.addEventListener("click", () => {
    showView({ kind: "start" });
    el.omniInput.focus();
  });
  el.browserQueue.addEventListener("click", closeBrowser);

  for (const input of el.browseModes) {
    input.addEventListener("change", () => {
      if (!input.checked) return;
      browser.mode = input.value;
      const typed = el.omniInput.value.trim();
      if (typed && !isLink(typed)) void runQuery(typed);
    });
  }

  el.omniInput.addEventListener("input", () => {
    updateOmni();
    suggestSoon();
  });
  el.omniInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      const words = browser.suggestWords;
      if (browser.suggestAt >= 0 && browser.suggestAt < words.length) {
        el.omniInput.value = words[browser.suggestAt];
        updateOmni();
      }
      submitOmni();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (moveSuggest(event.key === "ArrowDown" ? 1 : -1)) event.preventDefault();
    } else if (event.key === "Escape" && !el.omniSuggest.hidden) {
      event.stopPropagation();
      hideSuggest();
    }
  });
  el.omniGo.addEventListener("click", submitOmni);
  el.omniPaste.addEventListener("click", pasteAndGo);
  el.omniClear.addEventListener("click", () => {
    el.omniInput.value = "";
    hideSuggest();
    updateOmni();
    el.omniInput.focus();
  });
  el.browser.addEventListener("pointerdown", (event) => {
    if (!el.omniSuggest.hidden && !event.target.closest(".omni")) hideSuggest();
  });

  el.resultsAll.addEventListener("click", queueAll);
  el.resultsPin.addEventListener("click", pinCurrent);
  el.dialForget.addEventListener("click", forgetRecent);

  el.peekClose.addEventListener("click", peekClose);
  el.peek.addEventListener("click", (event) => {
    if (event.target === el.peek) peekClose();
  });
  el.peekGet.addEventListener("click", () => {
    if (browser.peeking) void queueLinks([browser.peeking.url], null, el.peekGet);
  });
  el.peekCopy.addEventListener("click", () => {
    if (browser.peeking) {
      void copyText(browser.peeking.url).catch((error) => toast(error.message));
    }
  });
  el.peekOpen.addEventListener("click", () => {
    if (browser.peeking) void openExternal(browser.peeking.url);
  });

  el.tileForm.addEventListener("submit", saveTile);
  el.tileCancel.addEventListener("click", closeTileEditor);
  el.tileEditor.addEventListener("click", (event) => {
    if (event.target === el.tileEditor) closeTileEditor();
  });

  setupDial();
}

/* ── the walkthrough ──────────────────────────────────────────────────── */

function guideBlock(block) {
  if (block.type === "welcome") {
    const node = document.createElement("div");
    node.className = "welcome-panel";
    node.innerHTML = `
      <span class="welcome-panel__mark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
      <strong class="welcome-panel__name"></strong>
    `;
    node.querySelector(".welcome-panel__name").textContent = block.name;
    return node;
  }
  if (block.type === "p") {
    const node = document.createElement("p");
    node.textContent = block.text;
    return node;
  }
  if (block.type === "h") {
    const node = document.createElement("p");
    node.className = "guide__h";
    node.textContent = block.text;
    return node;
  }
  if (block.type === "note") {
    const node = document.createElement("p");
    node.className = "guide__note";
    node.textContent = block.text;
    return node;
  }
  if (block.type === "code") {
    const node = document.createElement("pre");
    node.className = "guide__code";
    node.textContent = block.text;
    return node;
  }
  if (block.type === "steps") {
    const list = document.createElement("ol");
    list.className = "guide-list";
    for (const text of block.items) {
      const item = document.createElement("li");
      item.textContent = text;
      list.append(item);
    }
    return list;
  }
  return document.createTextNode("");
}

function buildGuideRail() {
  el.guideRail.replaceChildren();
  guideSteps().forEach((step, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";

    const number = document.createElement("span");
    number.className = "guide__num";
    number.textContent = String(index);

    const label = document.createElement("span");
    label.textContent = step.label;

    button.append(number, label);
    button.addEventListener("click", () => showStep(index));
    item.append(button);
    el.guideRail.append(item);
  });
}

function showStep(index) {
  const steps = guideSteps();
  const total = steps.length;
  state.guideIndex = Math.max(0, Math.min(total - 1, index));
  state.guideProgress = state.guideIndex;
  const step = steps[state.guideIndex];
  if (!step) return;

  el.guideStep.textContent = t("guide.step", {
    current: state.guideIndex,
    total,
  });
  el.guideTitle.textContent = step.title;
  el.guideBody.replaceChildren(...step.blocks.map(guideBlock));
  el.guideBody.scrollTop = 0;

  [...el.guideRail.querySelectorAll("button")].forEach((button, position) => {
    if (position === state.guideIndex) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
    if (position < state.guideProgress) button.dataset.complete = "1";
    else delete button.dataset.complete;
  });

  el.guideBack.disabled = false;
  el.guideNext.textContent =
    state.guideIndex === total - 1 ? t("guide.done") : t("guide.next");

  if (el.guide.open) el.guideTitle.focus({ preventScroll: true });
}

function openGuide(start = 0) {
  buildGuideRail();
  showStep(start);
  if (!el.guide.open) el.guide.showModal();
  el.guideTitle.focus({ preventScroll: true });
}

function closeGuide() {
  state.guideIndex = 0;
  state.guideProgress = 0;
  if (el.guide.open) el.guide.close();
  buildGuideRail();
}

async function markGuideSeen() {
  if (state.settings.seen_guide) return;
  state.settings.seen_guide = true;
  try {
    await api("/api/settings", { seen_guide: true });
  } catch (error) {
    // Not worth a toast: the guide will simply open again next time.
  }
}

/* ── server state ─────────────────────────────────────────────────────── */

function setRuntime(ok, message) {
  state.runtime = { ok, message: message || "" };
  const text = message || (ok ? t("runtime.ok") : t("runtime.missing"));
  if (el.runtimeText.textContent !== text) el.runtimeText.textContent = text;
  el.runtime.dataset.ok = ok ? "1" : "0";
  el.runtime.title = ok
    ? t("runtime.ok.title")
    : message || t("runtime.missing.title");
}

async function refresh() {
  if (state.refreshing) return;
  state.refreshing = true;
  try {
    const data = await api("/api/state");
    state.settings = data.settings;
    state.jobs = data.jobs || [];
    state.notes = data.notes || [];
    state.cookies = Boolean(data.cookies);
    state.settingsLoaded = true;

    if (!state.prefsLoaded) {
      applyLanguage(state.settings.language || "it");
      applyTheme(state.settings.theme || "dark");
      state.prefsLoaded = true;
    }

    setRuntime(data.ffmpeg);
    renderJobs(state.jobs);
    renderNotes(state.notes);
    renderYtdlp(data.ytdlp);
    renderApp(data.app);
    browserStore(data.browser);
    syncQueueCount();
    setFootPath(data.settings.output_dir);
    if (ANDROID) renderPhone();
  } catch (error) {
    setRuntime(false, t("runtime.offline"));
  } finally {
    state.refreshing = false;
  }
}

/* ── settings ─────────────────────────────────────────────────────────── */

function openSettings() {
  const settings = state.settings || {};
  el.token.value = settings.token || "";
  el.chat.value = settings.chat_id || "";
  el.bitrate.value = settings.bitrate || "192";
  el.output.value = settings.output_dir || "";
  el.downloadDetails.value = settings.download_details || "";
  el.saveLocal.checked = settings.save_local !== false;
  el.telegramStatus.textContent = "";
  el.telegramStatus.dataset.error = "0";
  el.chatOptions.hidden = true;
  el.chatOptions.replaceChildren();
  el.findChat.disabled = false;
  el.findChat.textContent = t("settings.chat.find");
  el.ytdlpStatus.textContent = "";
  el.toggleToken.textContent =
    el.token.type === "password" ? t("settings.show") : t("settings.hide");
  for (const input of el.languages) input.checked = input.value === currentLang;
  for (const input of el.themes) input.checked = input.value === activeTheme();
  renderYtdlp(state.ytdlp);
  el.settings.showModal();
}

async function saveSettings(event) {
  event.preventDefault();
  const submitButton = el.form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    const data = await api("/api/settings", {
      token: el.token.value.trim(),
      chat_id: el.chat.value.trim(),
      bitrate: el.bitrate.value,
      ...(ANDROID
        ? { save_local: el.saveLocal.checked }
        : { output_dir: el.output.value.trim() }),
      download_details: el.downloadDetails.value,
      language: currentLang,
      theme: activeTheme(),
      seen_guide: Boolean(state.settings.seen_guide),
    });
    state.settings = data.settings;
    applyLanguage(data.settings.language || currentLang);
    applyTheme(data.settings.theme || activeTheme());
    el.settings.close();
    toast(t("settings.saved"));
    await refresh();
  } catch (error) {
    toast(error.message);
  } finally {
    submitButton.disabled = false;
  }
}

async function testTelegram() {
  el.telegramStatus.dataset.error = "0";
  el.telegramStatus.textContent = t("settings.testing");
  el.testTelegram.disabled = true;
  try {
    const data = await api("/api/telegram/test", {
      token: el.token.value.trim(),
      chat_id: el.chat.value.trim(),
    });
    el.telegramStatus.textContent = t("settings.connected", { bot: data.bot });
  } catch (error) {
    el.telegramStatus.dataset.error = "1";
    el.telegramStatus.textContent = error.message;
  } finally {
    el.testTelegram.disabled = false;
  }
}

function renderChatOptions(chats) {
  el.chatOptions.replaceChildren();

  const label = document.createElement("p");
  label.className = "chat-options__label";
  label.textContent =
    chats.length > 1 ? t("settings.chat.choose") : t("settings.chat.one");
  el.chatOptions.append(label);

  for (const chat of chats.slice(0, 6)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chat-option";

    const name = document.createElement("span");
    name.className = "chat-option__name";
    name.textContent = chat.name;

    const id = document.createElement("span");
    id.className = "chat-option__id";
    id.textContent = chat.id;

    button.append(name, id);
    button.addEventListener("click", () => {
      el.chat.value = chat.id;
      el.chatOptions.hidden = true;
      el.chatOptions.replaceChildren();
      toast(t("settings.chat.chosen", { name: chat.name }));
    });
    el.chatOptions.append(button);
  }

  el.chatOptions.hidden = false;
}

async function findChat() {
  const token = el.token.value.trim();
  if (!token) {
    toast(t("toast.token.first"));
    el.token.focus();
    return;
  }

  el.findChat.disabled = true;
  el.findChat.textContent = t("settings.chat.searching");
  el.chatOptions.hidden = true;
  el.chatOptions.replaceChildren();

  try {
    const data = await api("/api/telegram/chats", { token });
    const chats = data.chats || [];
    if (chats.length === 1) {
      el.chat.value = chats[0].id;
      toast(t("settings.chat.found", { name: chats[0].name }));
    } else {
      renderChatOptions(chats);
    }
  } catch (error) {
    toast(error.message);
  } finally {
    el.findChat.disabled = false;
    el.findChat.textContent = t("settings.chat.find");
  }
}

/* ── the Android app ──────────────────────────────────────────────────── */

/* An open sheet covers everything else on the page: a popover goes above it. */
function raiseToast() {
  if (!el.toast.showPopover) return;
  if (el.toast.matches(":popover-open")) el.toast.hidePopover();
  el.toast.showPopover();
}

function tellPhoneTheme() {
  const theme = activeTheme();
  const light = theme === "light" ||
    (theme === "system" && window.matchMedia("(prefers-color-scheme: light)").matches);
  /* the bars around the page must dim with it when a sheet opens */
  window.VibeDropPhone?.theme(light, el.settings.open || el.guide.open || el.browser.open);
}

/* Everything that depends on where songs end up. */
function renderPhone() {
  const keep = state.settings.save_local !== false;
  el.footSave.checked = keep;
  el.empty.textContent = t(keep ? "queue.empty" : "queue.empty.telegram");
  el.cookiesHint.textContent = t(state.cookies ? "settings.cookies.on" : "settings.cookies.off");
  el.removeCookies.hidden = !state.cookies;
  el.resetOutput.hidden = !state.settings.output_uri;
  if (el.settings.open) el.output.value = state.settings.output_dir || "";
}

async function setSaveLocal(keep) {
  try {
    const data = await api("/api/settings", { save_local: keep });
    state.settings = data.settings;
    toast(t(keep ? "save_local.on" : "save_local.off"));
  } catch (error) {
    toast(error.message);
  }
  renderPhone();
  setFootPath(state.settings.output_dir, { force: true });
}

async function pasteLinks() {
  try {
    const text = String(await readClipboard()).trim();
    if (!text) {
      toast(t("clipboard.empty"));
      return;
    }
    const before = el.textarea.value.trimEnd();
    el.textarea.value = before ? `${before}\n${text}` : text;
    updateComposer();
  } catch (error) {
    toast(error.message || t("clipboard.failed"));
  }
}

function setupAndroid() {
  el.toast.popover = "manual";
  el.footPath.readOnly = true;
  el.output.readOnly = true;
  document.getElementById("zoom-slot").append(document.querySelector(".zoom-controls"));

  el.paste.addEventListener("click", pasteLinks);
  el.footSave.addEventListener("change", () => setSaveLocal(el.footSave.checked));
  el.footPath.addEventListener("click", () => {
    if (state.settings.save_local === false) openSettings();
    else post("/api/folder/choose", {});
  });
  el.chooseOutput.addEventListener("click", () => post("/api/folder/choose", {}));
  el.resetOutput.addEventListener("click", () => post("/api/folder/reset", {}));
  el.chooseCookies.addEventListener("click", () => post("/api/cookies/choose", {}));
  el.removeCookies.addEventListener("click", async () => {
    if (await post("/api/cookies/remove", {})) toast(t("settings.cookies.removed"));
  });

  const dimming = new MutationObserver(tellPhoneTheme);
  for (const sheet of [el.settings, el.guide, el.browser]) {
    dimming.observe(sheet, { attributes: true, attributeFilter: ["open"] });
  }

  /* Called by MainActivity.kt. */
  window.vibedropTheme = tellPhoneTheme;
  window.vibedropMessage = toast;
  window.vibedropBack = () => {
    if (!el.peek.hidden) peekClose();
    else if (!el.tileEditor.hidden) closeTileEditor();
    else if (!el.omniSuggest.hidden) hideSuggest();
    else if (el.browser.open && browser.at > 0) {
      browser.at -= 1;
      paintBrowser();
    } else if (el.browser.open) closeBrowser();
    else if (el.guide.open) closeGuide();
    else if (el.settings.open) el.settings.close();
    else return false;
    return true;
  };
}

/* ── init ─────────────────────────────────────────────────────────────── */

el.textarea.addEventListener("input", updateComposer);
el.add.addEventListener("click", submit);
el.textarea.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    submit();
  }
});

el.clear.addEventListener("click", async () => {
  const data = await post("/api/jobs/clear", {});
  if (data) {
    toast(
      data.removed
        ? t("toast.rows.removed", { count: data.removed })
        : t("toast.nothing.removed"),
    );
  }
});

el.footPath.addEventListener("input", fitFootPath);
el.footPath.addEventListener("keydown", (event) => {
  if (event.key === "Enter") el.footPath.blur();
  if (event.key === "Escape") {
    el.footPath.value = state.settings.output_dir || "";
    fitFootPath();
    el.footPath.blur();
  }
});

el.footPath.addEventListener("click", async () => {
  if (!ANDROID) el.footPath.select();
});

el.footPath.addEventListener("change", async () => {
  const outputDir = el.footPath.value.trim();
  if (!outputDir) return;
  const data = await api("/api/settings", { output_dir: outputDir }).catch((error) => {
    toast(error.message);
    return null;
  });
  if (data?.settings) {
    state.settings = data.settings;
    setFootPath(data.settings.output_dir, { force: true });
  }
});

el.openSettings.addEventListener("click", openSettings);
el.closeSettings.addEventListener("click", () => el.settings.close());
el.cancelSettings.addEventListener("click", () => el.settings.close());
el.form.addEventListener("submit", saveSettings);
el.testTelegram.addEventListener("click", testTelegram);
el.findChat.addEventListener("click", findChat);
el.toggleToken.addEventListener("click", () => {
  const hidden = el.token.type === "password";
  el.token.type = hidden ? "text" : "password";
  el.toggleToken.textContent = hidden ? t("settings.hide") : t("settings.show");
});

for (const input of el.languages) {
  input.addEventListener("change", () => {
    if (!input.checked) return;
    applyLanguage(input.value);
    savePreference({ language: input.value });
  });
}

for (const input of el.themes) {
  input.addEventListener("change", () => {
    if (!input.checked) return;
    applyTheme(input.value);
    savePreference({ theme: input.value });
  });
}

el.noteForm.addEventListener("submit", addNote);
el.noteText.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    addNote();
  }
});
el.noteTitle.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    addNote();
  }
});
el.notesClear.addEventListener("click", clearNotes);

el.noticeDismiss.addEventListener("click", () => {
  dismissedUpdate = state.ytdlp.latest || "";
  localStorage.setItem(DISMISS_KEY, dismissedUpdate);
  el.notice.hidden = true;
});
el.ytdlpUpdate.addEventListener("click", updateYtdlp);
el.ytdlpCheck.addEventListener("click", checkYtdlp);

el.appDismiss.addEventListener("click", () => {
  dismissedRelease = state.app.latest || "";
  writeStorage(APP_DISMISS_KEY, dismissedRelease);
  el.appNotice.hidden = true;
});
el.appOpen.addEventListener("click", () => openExternal(state.app.url || state.app.page));
el.appCheck.addEventListener("click", checkApp);

el.openGuide.addEventListener("click", () => openGuide(0));
el.guideClose.addEventListener("click", closeGuide);
el.guideSkip.addEventListener("click", closeGuide);
el.guideBack.addEventListener("click", () => {
  if (state.guideIndex === 0) closeGuide();
  else showStep(state.guideIndex - 1);
});
el.guideNext.addEventListener("click", () => {
  if (state.guideIndex >= guideSteps().length - 1) closeGuide();
  else showStep(state.guideIndex + 1);
});
el.guide.addEventListener("close", markGuideSeen);
el.guide.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight") {
    event.preventDefault();
    showStep(state.guideIndex + 1);
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    showStep(state.guideIndex - 1);
  }
});
el.guide.addEventListener("click", (event) => {
  if (event.target === el.guide) closeGuide();
});

setupBrowser();
if (ANDROID) setupAndroid();
applyTheme(readStorage(THEME_KEY) || "dark");
applyLanguage(currentLang);
applyZoom(readStorage(ZOOM_KEY) || 1);
/* Android has its own menu for selected text. */
if (!ANDROID) setupTextContextMenu();
setupTextareaResizing();
setupStartupSplash();
updateComposer();
refresh();
setInterval(() => {
  if (!document.hidden) refresh();
}, 1200);

document.addEventListener("keydown", (event) => {
  if (!event.ctrlKey && !event.metaKey) return;
  if (event.key === "+" || event.key === "=") {
    event.preventDefault();
    changeZoom(ZOOM_STEP);
  } else if (event.key === "-" || event.key === "_") {
    event.preventDefault();
    changeZoom(-ZOOM_STEP);
  } else if (event.key === "0") {
    event.preventDefault();
    applyZoom(1);
  }
});

el.zoomOut.addEventListener("click", () => changeZoom(-ZOOM_STEP));
el.zoomIn.addEventListener("click", () => changeZoom(ZOOM_STEP));
el.zoomValue.addEventListener("click", () => applyZoom(1));

document.addEventListener("wheel", (event) => {
  if (!event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  changeZoom(event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP);
}, { passive: false });
