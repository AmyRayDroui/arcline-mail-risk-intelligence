// Placeholder so `npm run dev` works from the first minute. Phase 2 replaces it.
import express from 'express';

const app = express();
app.get('/api/health', (_req, res) => { res.json({ ok: true }); });
const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`API on http://localhost:${port}`));
