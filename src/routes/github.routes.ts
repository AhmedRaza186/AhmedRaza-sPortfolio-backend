import { Router } from 'express';
import { githubContributions } from '../controllers/github.controller';
import { rateLimit } from '../middleware/rateLimit.middleware';

const router = Router();

router.get('/:user/contributions', rateLimit({ name: 'github', windowMs: 10 * 60 * 1000, max: 20 }), githubContributions);

export default router;
