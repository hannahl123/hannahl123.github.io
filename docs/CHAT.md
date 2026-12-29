# Terminal AI chat (`ask`)

The terminal has an `ask <question>` command backed by DeepSeek Flash through a
small Cloudflare Worker proxy. The API key lives in the Worker, never in the
static site bundle.

## 1. Deploy the Worker

```sh
cd worker
npx wrangler deploy
npx wrangler secret put DEEPSEEK_API_KEY
```

Set `DEEPSEEK_MODEL` in `worker/wrangler.toml` if DeepSeek's model id differs
(defaults to `deepseek-flash`). Update `ALLOWED_ORIGINS` if you use a custom
domain.

The deploy prints a URL like `https://hannahl-chat.<your-subdomain>.workers.dev`.

## 2. Point the site at it

The site defaults to
`https://hannahl-chat.hannahl123.workers.dev`. To use a different Worker URL,
set `PUBLIC_CHAT_ENDPOINT` locally in `.env` or as a GitHub Actions repository
**variable** (`Settings → Secrets and variables → Actions → Variables`) named
`PUBLIC_CHAT_ENDPOINT`; the deploy workflow passes it to the build.

If the endpoint is unreachable or the key isn't configured, `ask` fails
gracefully with a "chat is unavailable" message and everything else in the
terminal still works.

## Notes

- Requests are rate-limited per IP in the Worker (20 questions / 10 min per
  isolate), capped at 500 characters per question, and grounded with a compact
  summary of `src/content/` generated at request time.
- Chat history is kept in memory for the session only and is cleared by
  `clear` or Cmd+K.
