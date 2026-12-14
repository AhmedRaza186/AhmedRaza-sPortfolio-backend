import { Request, Response, NextFunction } from 'express';
import { createHash, randomBytes } from 'crypto';
import { v2 as cloudinary } from 'cloudinary';
import nodemailer from 'nodemailer';
import prisma from '../lib/prisma';
import { escapeHtml } from '../lib/escapeHtml';
import { tokenOk } from '../lib/adminToken';

/*
 * Developer swap cards. A card is created "pending"; only approved cards are
 * public. The visitor keeps a random remove token (we store its hash), so they
 * can take their card down without an account.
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

const AVATAR_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/;
const MAX_AVATAR = 400 * 1024; // base64 chars, ~300 KB image
const NAME_MAX = 60;
const LINK = {
  github: /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/?$/,
  linkedin: /^https:\/\/(www\.)?linkedin\.com\/in\/[\w\-%]{2,100}\/?$/,
  instagram: /^https:\/\/(www\.)?instagram\.com\/[\w.]{1,30}\/?$/,
};
const PUBLIC = { id: true, name: true, github: true, linkedin: true, instagram: true, avatarUrl: true, weeks: true, total: true, createdAt: true } as const;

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
const notifyNewCard = async (card: { id: string; name: string; github: string | null; avatarUrl: string }) => {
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
          description: `${card.github || 'no GitHub'}\nApprove or reject: ${admin}`,
          thumbnail: { url: card.avatarUrl },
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
        <p><img src="${escapeHtml(card.avatarUrl)}" width="160" alt="" /></p>
        <p><a href="${escapeHtml(admin)}">Approve or reject on the admin page</a></p>`,
    }));
  }
  const results = await Promise.allSettled(jobs);
  results.forEach((r) => r.status === 'rejected' && console.error('[Cards] notify failed:', r.reason?.message || r.reason));
};

export const createCard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name: rawName, github, linkedin, instagram, avatar, weeks: rawWeeks, total: rawTotal } = req.body ?? {};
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
    if (typeof avatar !== 'string' || avatar.length > MAX_AVATAR || !AVATAR_RE.test(avatar)) {
      res.status(400).json({ success: false, error: 'The portrait is missing or too large' });
      return;
    }
    const weeks = cleanWeeks(rawWeeks);
    if (weeks === false) {
      res.status(400).json({ success: false, error: 'Bad GitHub history' });
      return;
    }
    const total = weeks && Number.isInteger(rawTotal) && rawTotal >= 0 ? (rawTotal as number) : null;

    const up = await cloudinary.uploader.upload(avatar, { folder: 'portfolio-cards', resource_type: 'image' });
    const token = randomBytes(24).toString('hex');
    const card = await prisma.devCard.create({
      data: {
        name,
        github: links.github || null,
        linkedin: links.linkedin || null,
        instagram: links.instagram || null,
        avatarUrl: up.secure_url,
        avatarPublicId: up.public_id,
        weeks: weeks ?? undefined,
        total,
        deleteHash: hash(token),
      },
    });
    await notifyNewCard(card);
    res.status(201).json({ success: true, id: card.id, token, status: card.status });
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

// Owner check for one card: its status, so the visitor's page can say pending/live.
export const cardStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const card = await prisma.devCard.findUnique({ where: { id: String(req.params.id) }, select: { status: true, deleteHash: true } });
    const token = String(req.headers['x-card-token'] || '');
    if (!card || !token || card.deleteHash !== hash(token)) {
      res.status(404).json({ success: false, error: 'No such card' });
      return;
    }
    res.json({ success: true, status: card.status });
  } catch (error) {
    next(error);
  }
};

const removeCard = async (id: string) => {
  const card = await prisma.devCard.delete({ where: { id } });
  await cloudinary.uploader.destroy(card.avatarPublicId).catch((e) => console.error('[Cards] image delete failed:', e?.message));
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
    const card = await prisma.devCard.update({ where: { id: String(req.params.id) }, data: { status }, select: { id: true, status: true } });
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
