import express, { Express } from 'express';
import cors from 'cors';
import { errorHandler } from './middleware/error.middleware';
import { rateLimit } from './middleware/rateLimit.middleware';
import healthRoutes from './routes/health.routes';
import chatRoutes from './routes/chat.routes';
import feedbackRoutes from './routes/feedback.routes';
import reactionRoutes from './routes/reaction.routes';
import cardRoutes from './routes/card.routes';
import githubRoutes from './routes/github.routes';

const app: Express = express();

// Behind Vercel/other proxies: use X-Forwarded-For for req.ip
app.set('trust proxy', 1);

// FRONTEND_URL may list several origins, comma-separated
// (e.g. "https://www.devahmedraza.com,https://devahmedraza.com").
const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map(origin => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);

// Middleware
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}));
// Routes (body limits are per-route: only feedback needs room for base64 audio)
app.use('/api/health', healthRoutes);
// Visitor country for region-based pricing. Vercel adds this header at the edge;
// only the 2-letter code is returned and nothing is stored.
app.get('/api/geo', (req, res) => {
  const raw = req.headers['x-vercel-ip-country'];
  const country = typeof raw === 'string' && /^[A-Z]{2}$/.test(raw) ? raw : null;
  res.set('Cache-Control', 'private, max-age=3600');
  res.json({ country });
});
app.use(
  '/api/chat',
  rateLimit({ name: 'chat', windowMs: 10 * 60 * 1000, max: 30 }),
  express.json({ limit: '50kb' }),
  chatRoutes
);
app.use(
  '/api/feedback',
  rateLimit({ name: 'feedback', windowMs: 60 * 60 * 1000, max: 5 }),
  express.json({ limit: '8mb' }),
  feedbackRoutes
);
app.use('/api/reactions', express.json({ limit: '5kb' }), reactionRoutes);
// Swap cards carry one small browser-made portrait (base64 webp)
app.use('/api/cards', express.json({ limit: '600kb' }), cardRoutes);
app.use('/api/github', githubRoutes);

// Error Handling Middleware
app.use(errorHandler);

export default app;
