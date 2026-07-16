# PRP 05 — Telegram channel + voice I/O + media + `/tts`

## Goal

Chat with the same agent from Telegram: text, voice notes (spoken replies back), photos
and documents. The channel is built behind a `ChannelAdapter` interface so WhatsApp/SMS
can plug in later. The daemon also serves `POST /tts` for the web UI's audio button.

## Context

- Telegram bot via BotFather token (`TELEGRAM_BOT_TOKEN`). **Long-polling** (grammY) —
  works behind NAT and on a bare VPS with no public TLS endpoint; webhook mode can come
  later behind Caddy.
- Voice pipeline: Telegram voice note (ogg/opus) → download → **Groq Whisper**
  (`whisper-large-v3-turbo`, language hint `es`; same API the app uses in
  `src/app/api/chat/transcribe/route.ts`) → agent turn → text reply + optional
  **ElevenLabs** voice reply (`eleven_flash_v2_5`), sent as ogg/opus via `sendVoice`
  (fallback `sendAudio` mp3).
- `POST /tts {text}` → `audio/mpeg` bytes — consumed by `src/app/api/chat/tts/route.ts`.
- Telegram limits: 20MB `getFile` download, 50MB upload, 4096 chars/message, voice
  messages must be OGG-Opus.
- Telegram turns report to the run bus (`source:'business-os'`) so they appear in
  `/conversations`; they do NOT post `/api/chat/complete` (that's for web sessions).

## Files to create / modify

```
daemon/src/channels/types.ts            # ChannelAdapter + InboundMessage/OutboundReply interfaces
daemon/src/channels/telegram/bot.ts     # grammY setup, long-polling, allowlist middleware, graceful bot.stop() on SIGTERM
daemon/src/channels/telegram/handlers.ts# text / voice / photo / document handlers → engine.runTurn
daemon/src/channels/telegram/format.ts  # markdown → Telegram HTML + 4096-char chunking
daemon/src/voice.ts                     # transcribe(buffer) via Groq; synthesize(text, format: 'mp3'|'ogg') via ElevenLabs
daemon/src/media.ts                     # Telegram getFile download → DATA_DIR/media, mime sniff, 20MB guard
daemon/src/http/routes/tts.ts           # POST /tts
daemon/src/index.ts                     # start telegram channel when TELEGRAM_BOT_TOKEN set
daemon/package.json                     # add grammy
```

## Design decisions

1. **Identity/security**: `TELEGRAM_ALLOWED_USER_IDS` allowlist (comma-separated); ignore
   everyone else silently. All inbound content runs `security.scanInjection`; documents
   and captions entering the prompt are wrapped with `security-preamble.wrapExternal`.
2. **Session per chat**: chatKey `tg:<telegramChatId>` → persistent SDK session (memory
   across messages) via the same `sessions/store.ts`.
3. **UX**: send `typing…`/`record_voice` chat actions while the turn runs; long answers
   chunked at 4096 respecting code fences; tool activity summarized in one status line,
   not spammed.
4. **Voice replies**: reply with voice when the inbound was a voice note, or always if
   `TELEGRAM_VOICE_REPLIES=true`. Keep the text reply too (accessibility + search).
5. **Photos**: passed to the agent as image content blocks (same path as web `imageUrl`).
   Documents: extract/inspect within size limits, preamble-wrapped.
6. **`/tts` route**: markdown-stripped input ≤5000 chars (mirror of the app-side guard),
   mp3 out; shared `voice.ts` with the Telegram path.

## Acceptance criteria

- Sandbox bot: text round-trip with memory across messages ("me llamo X" → "¿cómo me llamo?").
- A non-allowlisted account gets no response.
- Voice note → transcribed correctly → text reply + voice reply that plays in Telegram.
- Photo with caption → the agent describes/uses it.
- "Crea una tarea: comprar tinta" from Telegram → task on `/board`; the turn shows in `/conversations`.
- `curl -X POST …/tts -d '{"text":"hola"}'` → playable MP3; the web chat AudioButton plays daemon TTS.
- Daemon restart mid-conversation: Telegram session resumes (chatKey mapping persisted); no dropped updates (offset committed on stop).

## Verification

Create a throwaway bot with BotFather, set `TELEGRAM_BOT_TOKEN` + your user id in
`TELEGRAM_ALLOWED_USER_IDS`, run the daemon, and walk the acceptance list from a phone.
