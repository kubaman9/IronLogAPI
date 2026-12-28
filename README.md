# IronLog API

Express + GraphQL API for the IronLog app and website, deployed on Vercel.

## Environment variables (Vercel > Settings > Environment Variables)

| Name | What it is |
|---|---|
| `MONGO_USER`, `MONGO_PASSWORD`, `MONGO_DB` | MongoDB Atlas login and database name |
| `JWT_SECRET` | **Required.** Long random string that signs sign-in tokens (at least 32 characters). Make one with `openssl rand -base64 48`. Without it, sign-in is refused. |
| `GEMINI_API_KEY` | Google AI Studio key for notes import (use a key on a billed project for a paid app) |
| `GEMINI_MODELS` | Optional. Comma-separated model list, tried in order. Default `gemini-3.8-flash,gemini-3.5-flash-lite,gemini-2.5-flash` |
| `IMPORT_DAILY_LIMIT` | Optional. Notes imports per account per day. Default 10 |

## Tests

```
npm test
```

Runs the notes-import date reader and import builder tests (no network or database needed).
