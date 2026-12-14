import { Router } from 'express';
import {
  adminDeleteCard, adminListCards, adminSetStatus, cardStatus, createCard, deleteOwnCard, listCards,
} from '../controllers/card.controller';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { makePortrait } from '../controllers/portrait.controller';

const router = Router();
const admin = rateLimit({ name: 'cards-admin', windowMs: 10 * 60 * 1000, max: 60 });

router.get('/', rateLimit({ name: 'cards-list', windowMs: 10 * 60 * 1000, max: 120 }), listCards);
// Each portrait is a paid Gemini call: a tight per-IP cap on top of the daily cap
router.post('/portrait', rateLimit({ name: 'cards-portrait', windowMs: 60 * 60 * 1000, max: 4 }), makePortrait);
router.post('/', rateLimit({ name: 'cards-create', windowMs: 60 * 60 * 1000, max: 4 }), createCard);
router.get('/admin', admin, adminListCards);
router.patch('/admin/:id', admin, adminSetStatus);
router.delete('/admin/:id', admin, adminDeleteCard);
router.get('/:id/status', rateLimit({ name: 'cards-own', windowMs: 10 * 60 * 1000, max: 40 }), cardStatus);
router.delete('/:id', rateLimit({ name: 'cards-own-del', windowMs: 10 * 60 * 1000, max: 10 }), deleteOwnCard);

export default router;
