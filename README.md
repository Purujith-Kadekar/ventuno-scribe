# Scribe — Ventuno Q notes workspace

Dark Notion-style notes with **Daily blog** and **Voice notes**, deployed on
Vercel with Firestore. The Ventuno Q writes through `/api/v1/*` using a Bearer
device key; owners sign in with a passcode.

Deployed project: `ventuno-scribe` on Vercel. See the root guide in the
`ventuno-academic-assistant` repository for the full build order.

Required Vercel environment variables (Production):
`SESSION_SECRET`, `OWNER_PASSCODE_HASH`, `VENTUNO_API_KEY`,
`FIREBASE_SERVICE_ACCOUNT`. Optional: `OWNER_TOTP_SECRET`,
`ALLOW_DEVICE_PUBLISH`, `PUBLIC_BLOG_ENABLED`, `PLANNER_URL`.
