// Bacon Translate — Telegram bot as a Cloudflare Worker.
//
// Translation uses the same engine as the Bacon Translate web app:
// Google's unofficial, keyless web endpoint (client=gtx). No API key,
// no account. See README.md for limitations and privacy notes.
//
// Secrets (set with `wrangler secret put`, never in code):
//   BOT_TOKEN       Telegram bot token from @BotFather (required)
//   WEBHOOK_SECRET  optional; must match the secret_token given to setWebhook
// Optional KV binding:
//   PREFS           stores each user's target-language choice ("lang:<userId>")
//                   Without it the bot still works, defaulting to English.
//
// The bot never stores message contents. Only the language preference
// (a language code per user id) is kept, and only when KV is bound.

const ENDPOINT = "https://translate.googleapis.com/translate_a/single";
const MAX_CHARS = 4000; // Telegram messages cap at 4096 chars; keep replies inside it
const MAX_ENCODED = 3000; // max URL-encoded size of one translation request
const TIMEOUT_MS = 15000;
const WEB_URL = "https://numoforge.github.io/Bacon-Translate/";

// Target languages offered as buttons. /to accepts any supported code below.
const BUTTON_LANGS = [
  ["en", "🇬🇧 English"], ["id", "🇮🇩 Indonesian"],
  ["es", "🇪🇸 Spanish"], ["fr", "🇫🇷 French"],
  ["de", "🇩🇪 German"], ["ja", "🇯🇵 Japanese"],
  ["ko", "🇰🇷 Korean"], ["zh-CN", "🇨🇳 Chinese"],
  ["ar", "🇸🇦 Arabic"], ["ru", "🇷🇺 Russian"],
];

// Codes accepted by the translation endpoint (same list as the web app).
const LANG_NAMES = {
  af: "Afrikaans", sq: "Albanian", am: "Amharic", ar: "Arabic", hy: "Armenian",
  as: "Assamese", ay: "Aymara", az: "Azerbaijani", bm: "Bambara", eu: "Basque",
  be: "Belarusian", bn: "Bengali", bho: "Bhojpuri", bs: "Bosnian", bg: "Bulgarian",
  ca: "Catalan", ceb: "Cebuano", "zh-CN": "Chinese (Simplified)",
  "zh-TW": "Chinese (Traditional)", co: "Corsican", hr: "Croatian", cs: "Czech",
  da: "Danish", dv: "Divehi", doi: "Dogri", nl: "Dutch", en: "English",
  eo: "Esperanto", et: "Estonian", ee: "Ewe", fil: "Filipino", fi: "Finnish",
  fr: "French", fy: "Frisian", gl: "Galician", ka: "Georgian", de: "German",
  el: "Greek", gn: "Guarani", gu: "Gujarati", ht: "Haitian Creole", ha: "Hausa",
  haw: "Hawaiian", he: "Hebrew", hi: "Hindi", hmn: "Hmong", hu: "Hungarian",
  is: "Icelandic", ig: "Igbo", ilo: "Ilocano", id: "Indonesian", ga: "Irish",
  it: "Italian", ja: "Japanese", jv: "Javanese", kn: "Kannada", kk: "Kazakh",
  km: "Khmer", rw: "Kinyarwanda", gom: "Konkani", ko: "Korean", kri: "Krio",
  ku: "Kurdish (Kurmanji)", ckb: "Kurdish (Sorani)", ky: "Kyrgyz", lo: "Lao",
  la: "Latin", lv: "Latvian", ln: "Lingala", lt: "Lithuanian", lg: "Luganda",
  lb: "Luxembourgish", mk: "Macedonian", mai: "Maithili", mg: "Malagasy",
  ms: "Malay", ml: "Malayalam", mt: "Maltese", mi: "Maori", mr: "Marathi",
  "mni-Mtei": "Meiteilon (Manipuri)", lus: "Mizo", mn: "Mongolian",
  my: "Myanmar (Burmese)", ne: "Nepali", no: "Norwegian", or: "Odia (Oriya)",
  om: "Oromo", ps: "Pashto", fa: "Persian", pl: "Polish", pt: "Portuguese",
  pa: "Punjabi", qu: "Quechua", ro: "Romanian", ru: "Russian", sm: "Samoan",
  sa: "Sanskrit", gd: "Scots Gaelic", nso: "Sepedi", sr: "Serbian",
  st: "Sesotho", sn: "Shona", sd: "Sindhi", si: "Sinhala", sk: "Slovak",
  sl: "Slovenian", so: "Somali", es: "Spanish", su: "Sundanese", sw: "Swahili",
  sv: "Swedish", tg: "Tajik", ta: "Tamil", tt: "Tatar", te: "Telugu",
  th: "Thai", ti: "Tigrinya", ts: "Tsonga", tr: "Turkish", tk: "Turkmen",
  ak: "Twi", uk: "Ukrainian", ur: "Urdu", ug: "Uyghur", uz: "Uzbek",
  vi: "Vietnamese", cy: "Welsh", xh: "Xhosa", yi: "Yiddish", yo: "Yoruba",
  zu: "Zulu",
};
const ALIASES = {
  iw: "he", jw: "jv", tl: "fil", zh: "zh-CN", "zh-cn": "zh-CN",
  "zh-tw": "zh-TW", "zh-hans": "zh-CN", "zh-hant": "zh-TW",
};

export function normalizeCode(code) {
  if (!code) return null;
  const c = String(code).trim();
  if (ALIASES[c.toLowerCase()]) return ALIASES[c.toLowerCase()];
  const hit = Object.keys(LANG_NAMES).find((k) => k.toLowerCase() === c.toLowerCase());
  return hit || c;
}
export const isSupported = (code) =>
  !!code && Object.keys(LANG_NAMES).some((k) => k.toLowerCase() === normalizeCode(code).toLowerCase());
export function languageName(code) {
  const n = normalizeCode(code);
  return (n && LANG_NAMES[n]) || (n || "").toUpperCase();
}

class TranslateError extends Error {
  constructor(code, message) { super(message); this.name = "TranslateError"; this.code = code; }
}

const enc = (s) => encodeURIComponent(s).length;

/** Splits text into chunks whose URL-encoded size is <= limit (same as web app). */
export function splitIntoChunks(text, limit = MAX_ENCODED) {
  const pieces = [];
  for (const part of text.split(/(\n+)/)) {
    if (!part) continue;
    if (enc(part) <= limit) { pieces.push(part); continue; }
    const sentences = part.match(/[^.!?。！？]+[.!?。！？]*\s*|[.!?。！？]+\s*/g) || [part];
    for (const s of sentences) {
      if (enc(s) <= limit) { pieces.push(s); continue; }
      let cur = "";
      for (const ch of Array.from(s)) {
        if (enc(cur + ch) > limit) { pieces.push(cur); cur = ""; }
        cur += ch;
      }
      if (cur) pieces.push(cur);
    }
  }
  const chunks = [];
  let cur = "";
  for (const p of pieces) {
    if (cur && enc(cur + p) > limit) { chunks.push(cur); cur = ""; }
    cur += p;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

export function parseResponse(data) {
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new TranslateError("bad_response", "The translation service returned an unexpected response.");
  }
  const text = data[0].map((s) => (Array.isArray(s) && typeof s[0] === "string" ? s[0] : "")).join("");
  return { text, detected: typeof data[2] === "string" ? normalizeCode(data[2]) : null };
}

async function requestChunk(chunk, sl, tl) {
  const url = `${ENDPOINT}?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&ie=UTF-8&oe=UTF-8&q=${encodeURIComponent(chunk)}`;
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (res.status === 429) throw new TranslateError("rate_limited", "The translation service is limiting requests right now. Please wait a bit and try again.");
      if (res.status >= 500) { lastErr = new TranslateError("server", `The translation service had a server error (${res.status}).`); }
      else if (!res.ok) throw new TranslateError("http", `The translation service rejected the request (HTTP ${res.status}).`);
      else {
        let data;
        try { data = await res.json(); } catch { throw new TranslateError("bad_response", "The translation service returned an unreadable response."); }
        return parseResponse(data);
      }
    } catch (e) {
      if (e instanceof TranslateError) { if (e.code !== "server") throw e; }
      else if (timedOut) lastErr = new TranslateError("timeout", "The translation request timed out. Please try again.");
      else lastErr = new TranslateError("network", "Could not reach the translation service. Please try again.");
    } finally {
      clearTimeout(timer);
    }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 400));
  }
  throw lastErr;
}

/** Translates text with automatic source detection. Returns { text, detected }. */
export async function translate(text, tl) {
  let out = "";
  let detected = null;
  for (const chunk of splitIntoChunks(text)) {
    if (!chunk.trim()) { out += chunk; continue; }
    const r = await requestChunk(chunk, "auto", tl);
    out += r.text;
    detected = detected || r.detected;
  }
  return { text: out, detected };
}

// ---------- Telegram helpers ----------

async function tg(env, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json().catch(() => ({ ok: false }));
}

const send = (env, chatId, text, extra = {}) =>
  tg(env, "sendMessage", { chat_id: chatId, text, disable_web_page_preview: true, ...extra });

function langKeyboard() {
  const rows = [];
  for (let i = 0; i < BUTTON_LANGS.length; i += 2) {
    rows.push(BUTTON_LANGS.slice(i, i + 2).map(([code, label]) => ({
      text: label, callback_data: `lang:${code}`,
    })));
  }
  return { inline_keyboard: rows };
}

async function getTargetLang(env, userId) {
  if (env.PREFS && userId != null) {
    try {
      const saved = await env.PREFS.get(`lang:${userId}`);
      if (saved && isSupported(saved)) return normalizeCode(saved);
    } catch { /* KV hiccup: fall through to default */ }
  }
  return "en";
}

async function setTargetLang(env, userId, code) {
  if (!env.PREFS || userId == null) return false;
  try {
    await env.PREFS.put(`lang:${userId}`, code);
    return true;
  } catch {
    return false;
  }
}

const WELCOME =
  "🥓 Hi, I'm Bacon Translate!\n\n" +
  "Send me any text and I'll translate it. I detect the source language automatically.\n\n" +
  "First, pick your target language:";
const HELP =
  "🥓 Bacon Translate\n\n" +
  "• Send any text — I'll translate it into your target language.\n" +
  "• /lang — pick target language with buttons\n" +
  "• /to <code> — set target language, e.g. /to id, /to ja, /to zh-CN\n" +
  "• Inline: type @bacontranslate_bot <text> in any chat to translate without leaving it.\n" +
  `• Photos are not supported — send text instead.\n\n` +
  "Your messages are not stored. Only your language choice is remembered.";

// "Russian", "bahasa Rusia", "to Japanese", "translate to Korean" -> code
const LANG_ALIASES = {
  english: "en", inggris: "en", indonesian: "id", indonesia: "id",
  russian: "ru", rusia: "ru", japanese: "ja", jepang: "ja",
  korean: "ko", korea: "ko", chinese: "zh-CN", mandarin: "zh-CN", cina: "zh-CN",
  arabic: "ar", arab: "ar", spanish: "es", spanyol: "es",
  french: "fr", prancis: "fr", german: "de", jerman: "de",
  italian: "it", italia: "it", portuguese: "pt", portugis: "pt",
  dutch: "nl", belanda: "nl", hindi: "hi", thai: "th",
  vietnamese: "vi", vietnam: "vi", turkish: "tr", turki: "tr",
  malay: "ms", melayu: "ms", javanese: "jw", jawa: "jw",
  sundanese: "su", sunda: "su",
};
function matchLanguageName(text) {
  const t = text.toLowerCase().replace(/[.!?]+$/, "").trim();
  const m = t.match(/^(?:translate\s+)?(?:to\s+|ke\s+|bahasa\s+)?([a-z]+)$/);
  if (!m) return null;
  const code = LANG_ALIASES[m[1]];
  return code && isSupported(code) ? code : null;
}

async function handleMessage(env, msg) {
  const chatId = msg.chat.id;
  const userId = msg.from?.id;

  if (Array.isArray(msg.photo) && msg.photo.length) {
    // Honest limit: OCR (Tesseract WASM + language data) is too heavy for a
    // free Worker (bundle/CPU limits), so photos are not read here.
    await send(env, chatId,
      "📷 Photos are not supported here — send me text and I will translate it.\n\n" +
      "Or send me the text and I'll translate it right away.");
    return;
  }

  const text = typeof msg.text === "string" ? msg.text.trim() : "";
  if (!text) return; // stickers, voice, etc.: stay silent

  const command = text.split(/\s+/)[0].toLowerCase().replace(/@\w+$/, "");

  if (command === "/start" || command === "/lang") {
    await send(env, chatId, command === "/start" ? WELCOME : "Pick your target language:",
      { reply_markup: langKeyboard() });
    return;
  }
  if (command === "/help") {
    await send(env, chatId, HELP);
    return;
  }
  if (command === "/to") {
    const code = normalizeCode(text.split(/\s+/)[1] || "");
    if (!code || !isSupported(code)) {
      await send(env, chatId,
        "Usage: /to <code> — for example /to id, /to en, /to ja, /to zh-CN.\nOr use /lang for buttons.");
      return;
    }
    const saved = await setTargetLang(env, userId, code);
    await send(env, chatId,
      `✅ Target language: ${languageName(code)} (${code}).` +
      (saved ? "" : "\n(Note: preferences aren't stored on this deployment, so this applies to English by default next time.)"));
    return;
  }
  if (command.startsWith("/")) {
    await send(env, chatId, "Unknown command. Try /help.");
    return;
  }

  const named = matchLanguageName(text);
  if (named) {
    const saved = await setTargetLang(env, userId, named);
    await send(env, chatId,
      `✅ Target language: ${languageName(named)} (${named}). Send me any text!` +
      (saved ? "" : "\n(Note: preferences aren't stored yet, so English stays the default.)"));
    return;
  }

  if (text.length > MAX_CHARS) {
    await send(env, chatId,
      `That text is too long (${text.length} characters). Please send at most ${MAX_CHARS} characters at a time.`);
    return;
  }

  const tl = await getTargetLang(env, userId);
  try {
    const { text: out, detected } = await translate(text, tl);
    const from = detected ? languageName(detected) : "auto";
    const reply = `${out}\n\n— ${from} → ${languageName(tl)}`;
    await send(env, chatId, reply.length > 4096 ? reply.slice(0, 4093) + "…" : reply);
  } catch (e) {
    await send(env, chatId, `⚠️ ${e instanceof TranslateError ? e.message : "Translation failed. Please try again."}`);
  }
}

async function handleCallback(env, cb) {
  const data = typeof cb.data === "string" ? cb.data : "";
  if (data.startsWith("lang:")) {
    const code = normalizeCode(data.slice(5));
    if (code && isSupported(code)) {
      const saved = await setTargetLang(env, cb.from?.id, code);
      await tg(env, "answerCallbackQuery", {
        callback_query_id: cb.id,
        text: `Target: ${languageName(code)}`,
      });
      if (cb.message?.chat?.id) {
        await send(env, cb.message.chat.id,
          `✅ Target language: ${languageName(code)} (${code}). Send me any text!` +
          (saved ? "" : "\n(Note: preferences aren't stored on this deployment, so English stays the default.)"));
      }
      return;
    }
  }
  await tg(env, "answerCallbackQuery", { callback_query_id: cb.id });
}

async function handleInline(env, iq) {
  const query = typeof iq.query === "string" ? iq.query.trim() : "";
  if (!query || query.length > MAX_CHARS) {
    await tg(env, "answerInlineQuery", { inline_query_id: iq.id, results: [], cache_time: 0 });
    return;
  }
  const results = [];
  for (const tl of ["en", "id"]) {
    try {
      const { text: out, detected } = await translate(query, tl);
      results.push({
        type: "article",
        id: `tr-${tl}`,
        title: `→ ${languageName(tl)}: ${out.slice(0, 80)}`,
        description: detected ? `Detected: ${languageName(detected)}` : "Tap to send",
        input_message_content: { message_text: out.slice(0, 4096) },
      });
    } catch { /* one language failing shouldn't kill the other */ }
  }
  await tg(env, "answerInlineQuery", {
    inline_query_id: iq.id, results, cache_time: 60, is_personal: true,
  });
}

export async function handleUpdate(env, update) {
  if (update.message) await handleMessage(env, update.message);
  else if (update.callback_query) await handleCallback(env, update.callback_query);
  else if (update.inline_query) await handleInline(env, update.inline_query);
  // edited_message, channel_post, etc.: ignored on purpose
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === "GET") {
      const url = new URL(request.url);
      if (url.pathname === "/setup" && env.BOT_TOKEN && env.WEBHOOK_SECRET &&
          url.searchParams.get("key") === env.WEBHOOK_SECRET) {
        const hook = await tg(env, "setWebhook", {
          url: url.origin + "/",
          secret_token: env.WEBHOOK_SECRET,
          allowed_updates: ["message", "callback_query", "inline_query"],
        });
        const commands = await tg(env, "setMyCommands", { commands: [
          { command: "start", description: "Start and pick target language" },
          { command: "lang", description: "Pick target language" },
          { command: "to", description: "Set target language, e.g. /to ja" },
          { command: "help", description: "How to use Bacon Translate" },
        ]});
        const me = await tg(env, "getMe", {});
        return Response.json({ webhook: hook, commands, bot: me.result?.username || null });
      }
      return new Response("🥓 Bacon Translate bot is running.", { status: 200 });
    }
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

    if (env.WEBHOOK_SECRET) {
      const given = request.headers.get("x-telegram-bot-api-secret-token");
      if (given !== env.WEBHOOK_SECRET) return new Response("Forbidden", { status: 403 });
    }
    if (!env.BOT_TOKEN) return new Response("BOT_TOKEN secret is not set", { status: 500 });

    let update;
    try { update = await request.json(); }
    catch { return new Response("Bad request", { status: 400 }); }

    // Answer Telegram immediately; do the work in the background so a slow
    // translation never makes Telegram retry the update.
    ctx.waitUntil(handleUpdate(env, update).catch(() => {}));
    return new Response("ok", { status: 200 });
  },
};
