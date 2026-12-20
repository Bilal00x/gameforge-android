# GameForge AI: Local Proxy

The proxy runs on your own phone or PC. It holds your Anthropic key, checks a local token on every request, and streams Claude's replies back to the app. No cloud server or accounts are needed.

Claude itself is a cloud API, so generating replies still needs internet access. Everything else runs locally.

## Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | none | Liveness check |
| GET | `/v1/usage` | Bearer token | Today's token usage |
| POST | `/v1/chat/stream` | Bearer token | Send a conversation, receive a streamed reply (SSE) |

Request body for `/v1/chat/stream`:

```json
{
  "projectSummary": "optional, max 4000 chars",
  "messages": [
    { "role": "user", "content": "Make a platformer with a double jump" }
  ]
}
```

The first and last messages must be from the user. Up to 50 messages, each up to 8000 characters.

## Run on Android (Termux)

Install Termux from F-Droid (the Google Play version is outdated).

```bash
pkg update -y && pkg upgrade -y
pkg install -y nodejs unzip
termux-setup-storage            # allow access to Downloads, then:

cd ~
unzip -o ~/storage/downloads/gameforge-backend-local.zip
cd backend
npm install --omit=dev

cp .env.example .env
nano .env                       # set ANTHROPIC_API_KEY and LOCAL_API_TOKEN
set -a; . ./.env; set +a
termux-wake-lock                # keep it running when the screen is off
node dist/index.js
```

Leave Termux open while you use the app. The app connects to `http://127.0.0.1:8080`, which is this same phone.

Test it from a second Termux session:

```bash
curl -s http://127.0.0.1:8080/health
curl -s http://127.0.0.1:8080/v1/usage -H "Authorization: Bearer YOUR_LOCAL_API_TOKEN"
```

## Run on a PC

```bash
cd backend
npm install
cp .env.example .env            # fill in the values
npm run build
set -a; . ./.env; set +a        # Windows PowerShell: use $env:NAME=... instead
npm start
```

## Local token

`LOCAL_API_TOKEN` is the only key that protects the proxy. Use a random string of at least 16 characters, for example from `openssl rand -hex 24`. Do not set `HOST=0.0.0.0` unless you understand that it exposes the proxy to your Wi-Fi network.

## Tests

```bash
npm run typecheck
npm test
```

## Cloud mode (optional)

Set `AUTH_MODE=supabase` and fill in the `SUPABASE_*` and `DATABASE_URL` variables. Apply `migrations/001_token_usage.sql` in Supabase first. Cloud mode is for serving many users and is not needed for personal use.
