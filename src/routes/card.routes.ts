import { Router } from 'express';
import {
  adminDeleteCard, adminListCards, adminSetStatus, cardStatus, chooseMine, createCard, deleteMine, deleteOwnCard,
  listCards, listMine, sendManageLink,
} from '../controllers/card.controller';
import { rateLimit } from '../middleware/rateLimit.middleware';

const router = Router();
const admin = rateLimit({ name: 'cards-admin', windowMs: 10 * 60 * 1000, max: 60 });

router.get('/', rateLimit({ name: 'cards-list', windowMs: 10 * 60 * 1000, max: 120 }), listCards);
router.post('/', rateLimit({ name: 'cards-create', windowMs: 60 * 60 * 1000, max: 4 }), createCard);
// the emailed "pick your public card" link
const mine = rateLimit({ name: 'cards-mine', windowMs: 10 * 60 * 1000, max: 40 });
router.post('/link', rateLimit({ name: 'cards-link', windowMs: 60 * 60 * 1000, max: 3 }), sendManageLink);
router.get('/mine', mine, listMine);
router.post('/mine/:id/public', mine, chooseMine);
router.delete('/mine/:id', mine, deleteMine);
router.get('/admin', admin, adminListCards);
router.patch('/admin/:id', admin, adminSetStatus);
router.delete('/admin/:id', admin, adminDeleteCard);
router.get('/:id/status', rateLimit({ name: 'cards-own', windowMs: 10 * 60 * 1000, max: 40 }), cardStatus);
router.delete('/:id', rateLimit({ name: 'cards-own-del', windowMs: 10 * 60 * 1000, max: 10 }), deleteOwnCard);

export default router;
