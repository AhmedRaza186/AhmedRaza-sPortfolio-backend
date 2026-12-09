import { Router } from 'express';
import { reactionSummary, submitReaction } from '../controllers/reaction.controller';
import { rateLimit } from '../middleware/rateLimit.middleware';

const router = Router();

router.post('/', rateLimit({ name: 'reactions', windowMs: 10 * 60 * 1000, max: 40 }), submitReaction);
// Low limit: the token is the only lock on this route
router.get('/summary', rateLimit({ name: 'reactions-admin', windowMs: 10 * 60 * 1000, max: 20 }), reactionSummary);

export default router;
