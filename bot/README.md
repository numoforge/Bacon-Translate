# 🥓 Bacon Translate Bot

A Telegram translator bot — [@bacontranslate_bot](https://t.me/bacontranslate_bot) —
running as a single Cloudflare Worker. It is the bot sibling of
[Bacon Translate](https://numoforge.github.io/Bacon-Translate/), the web translator,
and uses the same translation engine: Google's unofficial, keyless web endpoint
(`client=gtx`). No API key, no account, no ads.

## What it does

- **Send any text** — the source language is detected automatically and the
  text is translated into your chosen target language.
- **`/start` / `/lang`** — pick a target language with inline buttons
  (English, Indonesian, Spanish, French, German, Japanese, Korean, Chinese,
  Arabic, Russian).
- **`/to <code>`** — set any supported target language, e.g. `/to ja`, `/to zh-CN`.
- **Inline mode** — type `@bacontranslate_bot <text>` in any chat and tap a
  result (English or Indonesian) to send the translation without leaving the chat.
- **`/help`** — usage summary.

### Honest limits

- **Photos are not read in the bot.** OCR (Tesseract WASM plus language data)
  is too heavy for a free Worker, so the bot says so and links to the web app,
  which does on-device OCR without uploading your photo.
- The translation endpoint is unofficial and undocumented. Google can change
  or throttle it at any time; it is not the official Cloud Translation API.
- Texts are capped at 4,000 characters per message (Telegram's own limit).

## Privacy

- Message contents are **never stored**. Text is sent to the translation
  endpoint to be translated, exactly like typed text in the web app, and then
  forgotten.
- The only thing optionally remembered is your target-language choice
  (a language code keyed by your Telegram user id) in Cloudflare KV.
  Without the KV binding, nothing is stored at all and English is the default.
- No analytics, no tracking, no server of ours beyond the Worker itself.

## Architecture

One file, no dependencies: [`src/worker.js`](src/worker.js).

```
Telegram ──webhook POST──▶ Cloudflare Worker ──▶ translate.googleapis.com (gtx)
                              │
                              ├─▶ api.telegram.org (replies, inline answers)
                              └─▶ KV "PREFS" (optional: language choice per user)
```

- The webhook is answered immediately (`200 ok`); translation and replies run
  in `ctx.waitUntil`, so a slow translation never makes Telegram retry.
- If `WEBHOOK_SECRET` is set, requests without the matching
  `X-Telegram-Bot-Api-Secret-Token` header are rejected with `403`.
- Long texts are split into chunks under the endpoint's URL-size limit,
  the same chunking the web app uses.

## Deploy

You need a free Cloudflare account and a bot token from
[@BotFather](https://t.me/BotFather) (`/newbot`).

```sh
npm install -g wrangler   # or use npx wrangler
wrangler login

# Optional but recommended: remember each user's language
wrangler kv namespace create PREFS
# → paste the returned id into wrangler.toml (uncomment the [[kv_namespaces]] block)

wrangler deploy
wrangler secret put BOT_TOKEN       # paste the BotFather token
wrangler secret put WEBHOOK_SECRET  # paste any long random string
```

Then point Telegram at the Worker (replace the placeholders):

```sh
curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -d "url=https://bacon-translate-bot.<your-subdomain>.workers.dev/" \
  -d "secret_token=<WEBHOOK_SECRET>"
```

Finally, enable inline mode so `@bacontranslate_bot <text>` works in any chat:
message [@BotFather](https://t.me/BotFather), send `/setinline`, choose the bot,
and set a placeholder such as `Type text to translate…`.

To verify: open the Worker URL in a browser (you should see
"🥓 Bacon Translate bot is running."), then send `/start` to the bot.

### Secrets

`BOT_TOKEN` and `WEBHOOK_SECRET` live only as Worker secrets. They are never
in this repository. If a token ever leaks, revoke it in BotFather
(`/revoke`) and `wrangler secret put BOT_TOKEN` again with the new one —
no code change needed.

## Tests

```sh
node --check src/worker.js
node test/mock-test.mjs
```

The mock test stubs `fetch`, so it needs no token and makes no network calls.
It covers `/start` buttons, language callbacks with and without KV, plain-text
translation with detected source, `/to` valid/invalid, `/help`, unknown
commands, the length cap, the photo reply, inline results (EN + ID), empty
inline queries, webhook-secret rejection, and the health check.

## License

MIT. Bacon Translate is an independent open-source project by
[Numoforge](https://numoforge.github.io/), not affiliated with Google or Telegram.
