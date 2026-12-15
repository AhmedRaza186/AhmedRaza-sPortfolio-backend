import { Request, Response, NextFunction } from 'express';
import { createHash, randomBytes } from 'crypto';
import nodemailer from 'nodemailer';
import { v2 as cloudinary } from 'cloudinary';
import prisma from '../lib/prisma';
import { escapeHtml } from '../lib/escapeHtml';
import { tokenOk } from '../lib/adminToken';
import { cleanEmail, emailHash, readManage, signManage } from '../lib/cardIdentity';

/*
 * Developer swap cards, at most one public per person.
 *   pending   waiting for the admin
 *   approved  on the wall
 *   held      another card from the same email; its owner picks which one is
 *             public through a private link sent to that address
 * `vetted` means the admin approved the card before, so its owner can switch
 * back to it without a second review. The visitor also keeps a random remove
 * token (we store its hash), so they can take a card down without an account.
 */
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === 'true',
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

const NAME_MAX = 60;
// The form sends a square JPEG of 720 px at most, usually 60-150 KB
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
const PHOTO_MAX = 900_000; // base64 characters
const PER_EMAIL = 3; // cards one email may keep, only one of them public
const LINK = {
  github: /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/?$/,
  linkedin: /^https:\/\/(www\.)?linkedin\.com\/in\/[\w\-%]{2,100}\/?$/,
  instagram: /^https:\/\/(www\.)?instagram\.com\/[\w.]{1,30}\/?$/,
};
const PUBLIC = { id: true, name: true, github: true, linkedin: true, instagram: true, photoUrl: true, weeks: true, total: true, createdAt: true } as const;

const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const site = () => (process.env.FRONTEND_URL || '').split(',')[0].trim().replace(/\/$/, '');

const cleanLink = (v: unknown, re: RegExp): string | null | false => {
  if (v == null || v === '') return null;
  if (typeof v !== 'string') return false;
  const s = v.trim();
  return re.test(s) ? s : false;
};

const cleanWeeks = (v: unknown): number[] | null | false => {
  if (v == null) return null;
  if (!Array.isArray(v) || v.length > 53) return false;
  if (!v.every((n) => Number.isInteger(n) && n >= 0 && n < 100000)) return false;
  return v as number[];
};

// Discord webhook (plain HTTPS, works on serverless) and email. Either may be
// missing; a failed notice never fails the visitor's request.
const notifyNewCard = async (card: { id: string; name: string; github: string | null; photoUrl: string | null }) => {
  const admin = `${site()}/admin/cards`;
  const jobs: Promise<unknown>[] = [];
  const hook = process.env.DISCORD_CARDS_WEBHOOK_URL;
  if (hook && /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(hook)) {
    jobs.push(fetch(hook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Portfolio cards',
        allowed_mentions: { parse: [] },
        embeds: [{
          title: `New card waiting: ${card.name.slice(0, 60)}`,
          ...(card.photoUrl ? { thumbnail: { url: card.photoUrl } } : {}),
          description: `${card.github || 'no GitHub'}\nApprove or reject: ${admin}`,
        }],
      }),
      signal: AbortSignal.timeout(5000),
    }));
  }
  if (process.env.SMTP_USER) {
    jobs.push(transporter.sendMail({
      from: `"Portfolio Cards" <${process.env.SMTP_USER}>`,
      to: process.env.NOTIFICATION_EMAIL || process.env.SMTP_USER,
      subject: `New developer card waiting: ${card.name.slice(0, 60)}`,
      html: `<p><strong>${escapeHtml(card.name)}</strong> asked to be on the public cards.</p>
        <p>${card.github ? escapeHtml(card.github) : 'No GitHub link'}</p>
        ${card.photoUrl ? `<p><img src="${escapeHtml(card.photoUrl)}" width="200" alt="" /></p>` : ''}
        <p><a href="${escapeHtml(admin)}">Approve or reject on the admin page</a></p>`,
    }));
  }
  const results = await Promise.allSettled(jobs);
  results.forEach((r) => r.status === 'rejected' && console.error('[Cards] notify failed:', r.reason?.message || r.reason));
};

const dropPhoto = (id: string) =>
  cloudinary.uploader.destroy(id, { invalidate: true }).catch((e) => console.error('[Cards] photo delete failed:', id, e?.message || e));

const removeCard = async (id: string) => {
  const card = await prisma.devCard.delete({ where: { id } });
  if (card.photoPublicId) await dropPhoto(card.photoPublicId);
  if (!card.emailHash) return;
  // One held card left over: nothing to choose between any more, so it takes the spot
  const rest = await prisma.devCard.findMany({ where: { emailHash: card.emailHash } });
  if (rest.length !== 1 || rest[0].status !== 'held') return;
  const next = await prisma.devCard.update({ where: { id: rest[0].id }, data: { status: rest[0].vetted ? 'approved' : 'pending' } });
  if (next.status === 'pending') await notifyNewCard(next);
};

// The private "which card is public?" link. False when it could not be sent.
const mailManageLink = async (email: string, h: string): Promise<boolean> => {
  if (!process.env.SMTP_USER || !site()) return false;
  // after the #, so the token never reaches server logs
  const url = `${site()}/my-cards?for=developer#${signManage(h)}`;
  try {
    await transporter.sendMail({
      from: `"Ahmed Raza" <${process.env.SMTP_USER}>`,
      to: email,
      subject: 'Which card should go on the wall?',
      text: `You made another card on Ahmed Raza's portfolio with this email. Only one can be public at a time.\n\nPick which one, or remove any of them:\n${url}\n\nThe link works for 24 hours. Anyone who has it can change your cards, so don't forward it. If you didn't make a card, you can ignore this email.`,
      html: `<p>You made another card on Ahmed Raza's portfolio with this email. Only one can be public at a time.</p>
        <p><a href="${escapeHtml(url)}">Pick which one, or remove any of them</a></p>
        <p>The link works for 24 hours. Anyone who has it can change your cards, so don't forward it. If you didn't make a card, you can ignore this email.</p>`,
    });
    return true;
  } catch (e) {
    console.error('[Cards] link mail failed:', (e as Error).message);
    return false;
  }
};

export const createCard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name: rawName, email: rawEmail, github, linkedin, instagram, photo, weeks: rawWeeks, total: rawTotal } = req.body ?? {};
    const name = typeof rawName === 'string' ? rawName.trim().replace(/\s+/g, ' ') : '';
    if (!name || name.length > NAME_MAX) {
      res.status(400).json({ success: false, error: 'Add your name (60 characters at most)' });
      return;
    }
    const links = { github: cleanLink(github, LINK.github), linkedin: cleanLink(linkedin, LINK.linkedin), instagram: cleanLink(instagram, LINK.instagram) };
    const badLink = (Object.keys(links) as (keyof typeof links)[]).find((k) => links[k] === false);
    if (badLink) {
      res.status(400).json({ success: false, error: `That ${badLink} link does not look right` });
      return;
    }
    const weeks = cleanWeeks(rawWeeks);
    if (weeks === false) {
      res.status(400).json({ success: false, error: 'Bad GitHub history' });
      return;
    }
    const total = weeks && Number.isInteger(rawTotal) && rawTotal >= 0 ? (rawTotal as number) : null;

    if (photo != null && photo !== '' && (typeof photo !== 'string' || photo.length > PHOTO_MAX || !PHOTO_RE.test(photo))) {
      res.status(400).json({ success: false, error: 'That photo did not work, try another one' });
      return;
    }
    const email = cleanEmail(rawEmail);
    if (!email) {
      res.status(400).json({ success: false, error: 'Add a valid email' });
      return;
    }
    const who = emailHash(email);
    const had = await prisma.devCard.count({ where: { emailHash: who } });
    if (had >= PER_EMAIL) {
      const mailed = await mailManageLink(email, who);
      res.status(409).json({ success: false, error: `this email already has ${had} cards${mailed ? ', and I emailed you a link to manage them' : ''}` });
      return;
    }
    // Re-encoded by Cloudinary, so only a real image gets stored
    const pic = photo
      ? await cloudinary.uploader.upload(photo, {
          folder: 'portfolio-cards',
          resource_type: 'image',
          format: 'jpg',
          transformation: [{ width: 640, height: 640, crop: 'fill' }],
        })
      : null;

    const token = randomBytes(24).toString('hex');
    const card = await prisma.devCard.create({
      data: {
        photoUrl: pic?.secure_url ?? null,
        photoPublicId: pic?.public_id ?? null,
        name,
        github: links.github || null,
        linkedin: links.linkedin || null,
        instagram: links.instagram || null,
        weeks: weeks ?? undefined,
        total,
        deleteHash: hash(token),
        emailHash: who,
        status: had ? 'held' : 'pending',
      },
    }).catch(async (e) => {
      if (pic) await dropPhoto(pic.public_id);
      throw e;
    });
    // A held card needs its owner's choice first; the admin hears about it after that
    const mailed = had ? await mailManageLink(email, who) : false;
    if (!had) await notifyNewCard(card);
    res.status(201).json({ success: true, id: card.id, token, status: card.status, mailed });
  } catch (error) {
    next(error);
  }
};

export const listCards = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const cards = await prisma.devCard.findMany({ where: { status: 'approved' }, orderBy: { createdAt: 'desc' }, take: 60, select: PUBLIC });
    res.set('Cache-Control', 'public, max-age=60');
    res.json({ success: true, cards });
  } catch (error) {
    next(error);
  }
};

// The visitor's own card, so their page can show it and say pending/live.
export const cardStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const card = await prisma.devCard.findUnique({ where: { id: String(req.params.id) }, select: { ...PUBLIC, status: true, deleteHash: true } });
    const token = String(req.headers['x-card-token'] || '');
    if (!card || !token || card.deleteHash !== hash(token)) {
      res.status(404).json({ success: false, error: 'No such card' });
      return;
    }
    const { deleteHash: _, ...own } = card;
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, status: own.status, card: own });
  } catch (error) {
    next(error);
  }
};

export const deleteOwnCard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = String(req.params.id);
    const token = String(req.headers['x-card-token'] || '');
    const card = await prisma.devCard.findUnique({ where: { id }, select: { deleteHash: true } });
    if (!card || !token || card.deleteHash !== hash(token)) {
      res.status(404).json({ success: false, error: 'No such card' });
      return;
    }
    await removeCard(id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
};

// Send the link again. The answer is the same whether or not the email has cards.
export const sendManageLink = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const email = cleanEmail(req.body?.email);
    if (!email) {
      res.status(400).json({ success: false, error: 'Add a valid email' });
      return;
    }
    const who = emailHash(email);
    if (await prisma.devCard.count({ where: { emailHash: who } })) await mailManageLink(email, who);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
};

// Everything below "mine" needs the token from the emailed link
const manageGate = (req: Request, res: Response): string | null => {
  const who = readManage(req.headers['x-manage-token']);
  if (!who) res.status(401).json({ success: false, error: 'This link is wrong or has expired' });
  return who;
};

const mineList = (who: string) =>
  prisma.devCard.findMany({ where: { emailHash: who }, orderBy: { createdAt: 'asc' }, select: { ...PUBLIC, status: true } });

export const listMine = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const who = manageGate(req, res);
    if (!who) return;
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, cards: await mineList(who) });
  } catch (error) {
    next(error);
  }
};

// Make one card the public one. A card the admin approved before goes up now;
// a new one waits for approval while the current poster stays up.
export const chooseMine = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const who = manageGate(req, res);
    if (!who) return;
    const card = await prisma.devCard.findFirst({ where: { id: String(req.params.id), emailHash: who } });
    if (!card) {
      res.status(404).json({ success: false, error: 'No such card' });
      return;
    }
    if (card.status === 'held') {
      const others = card.vetted ? ['approved', 'pending'] : ['pending'];
      const [, chosen] = await prisma.$transaction([
        prisma.devCard.updateMany({ where: { emailHash: who, id: { not: card.id }, status: { in: others } }, data: { status: 'held' } }),
        prisma.devCard.update({ where: { id: card.id }, data: { status: card.vetted ? 'approved' : 'pending' } }),
      ]);
      if (chosen.status === 'pending') await notifyNewCard(chosen);
    } else if (card.status === 'approved') {
      // keep this one: withdraw any other that was waiting to replace it
      await prisma.devCard.updateMany({ where: { emailHash: who, status: 'pending' }, data: { status: 'held' } });
    }
    res.json({ success: true, cards: await mineList(who) });
  } catch (error) {
    next(error);
  }
};

export const deleteMine = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const who = manageGate(req, res);
    if (!who) return;
    const id = String(req.params.id);
    if (!(await prisma.devCard.count({ where: { id, emailHash: who } }))) {
      res.status(404).json({ success: false, error: 'No such card' });
      return;
    }
    await removeCard(id);
    res.json({ success: true, cards: await mineList(who) });
  } catch (error) {
    next(error);
  }
};

const adminGate = (req: Request, res: Response): boolean => {
  if (!process.env.ADMIN_TOKEN) {
    res.status(503).json({ success: false, error: 'ADMIN_TOKEN is not set on the server' });
    return false;
  }
  if (!tokenOk(req.headers.authorization)) {
    res.status(401).json({ success: false, error: 'Wrong admin token' });
    return false;
  }
  return true;
};

export const adminListCards = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!adminGate(req, res)) return;
    const cards = await prisma.devCard.findMany({ orderBy: { createdAt: 'desc' }, take: 200, select: { ...PUBLIC, status: true } });
    res.json({ success: true, cards });
  } catch (error) {
    next(error);
  }
};

export const adminSetStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!adminGate(req, res)) return;
    const status = req.body?.status;
    if (status !== 'approved' && status !== 'pending') {
      res.status(400).json({ success: false, error: 'Status must be approved or pending' });
      return;
    }
    const id = String(req.params.id);
    const found = await prisma.devCard.findUnique({ where: { id }, select: { status: true, emailHash: true } });
    if (!found) {
      res.status(404).json({ success: false, error: 'No such card' });
      return;
    }
    if (found.status === 'held') {
      res.status(409).json({ success: false, error: 'Its owner has another card and has not picked this one' });
      return;
    }
    const [card] = await prisma.$transaction([
      prisma.devCard.update({ where: { id }, data: { status, vetted: status === 'approved' }, select: { id: true, status: true } }),
      // one poster per person: the new one replaces the old one
      ...(status === 'approved' && found.emailHash
        ? [prisma.devCard.updateMany({ where: { emailHash: found.emailHash, id: { not: id } }, data: { status: 'held' } })]
        : []),
    ]);
    res.json({ success: true, card });
  } catch (error) {
    next(error);
  }
};

export const adminDeleteCard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!adminGate(req, res)) return;
    await removeCard(String(req.params.id));
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
};
