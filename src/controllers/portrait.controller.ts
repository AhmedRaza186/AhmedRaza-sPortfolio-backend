import { Request, Response, NextFunction } from 'express';
import { createHmac, timingSafeEqual } from 'crypto';
import { v2 as cloudinary } from 'cloudinary';
import prisma from '../lib/prisma';

/*
 * Draws a visitor's photo as a flat 2D portrait with Gemini. The photo is sent
 * to Google for this one request and not stored; only the drawing is kept, on
 * Cloudinary. The reply carries a signed id that the card form sends back, so
 * a card can only use a portrait this server made.
 */
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/;
const MAX_PHOTO = 1_400_000; // base64 chars, ~1 MB
// Gemini 3.1 Flash Image ("Nano Banana 2"): Google's named successor to
// gemini-2.5-flash-image (deprecated), about $0.067 per 1K image (Dec 2026).
// The pricing page lists it without "-preview", the model guide with it, so
// both IDs are tried in order; GEMINI_IMAGE_MODEL overrides the first.
const MODELS = () => [...new Set([process.env.GEMINI_IMAGE_MODEL, 'gemini-3.1-flash-image', 'gemini-3.1-flash-image-preview'].filter(Boolean) as string[])];
// 25 a day caps the worst case near $1.70/day (~$50/month); the 4/hour per-IP limit is in card.routes.ts
const DAILY = () => Math.max(1, Number(process.env.PORTRAIT_DAILY_LIMIT) || 25);

const PROMPT = [
  'Redraw the person in this photo as a flat vector illustration portrait.',
  'Head and shoulders, facing forward, centred, square format.',
  'Keep their real likeness: face shape, hairstyle and hair colour, facial hair, glasses if any, skin tone, expression and the clothes they wear.',
  'Clean flat colour shapes with soft, slightly darker outlines and minimal shading, like a modern editorial illustration.',
  'Plain solid background in warm off-white (#efe9dc). No text, no logos, no frame, no extra people.',
].join(' ');

const signId = (id: string) => createHmac('sha256', process.env.CLOUDINARY_API_SECRET || 'unset').update(`portrait:${id}`).digest('hex');

export const verifyPortrait = (v: unknown): { id: string; url: string } | null => {
  if (!v || typeof v !== 'object') return null;
  const { id, sig } = v as Record<string, unknown>;
  if (typeof id !== 'string' || typeof sig !== 'string' || !/^portfolio-cards\/[\w-]{1,80}$/.test(id)) return null;
  const want = Buffer.from(signId(id));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  return { id, url: cloudinary.url(id, { secure: true, format: 'webp' }) };
};

// Counts today's portrait in the DB; false once the daily cap is reached
const takeQuota = async (): Promise<boolean> => {
  const day = new Date().toISOString().slice(0, 10);
  const row = await prisma.aiUsage.upsert({ where: { day }, create: { day, count: 1 }, update: { count: { increment: 1 } } });
  return row.count <= DAILY();
};
// Hand today's slot back when Gemini made nothing (it isn't billed then)
const giveBack = async () => {
  const day = new Date().toISOString().slice(0, 10);
  await prisma.aiUsage.updateMany({ where: { day, count: { gt: 0 } }, data: { count: { decrement: 1 } } }).catch(() => {});
};

export const makePortrait = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      res.status(503).json({ success: false, error: 'Portraits are switched off right now.' });
      return;
    }
    const photo = req.body?.photo;
    const m = typeof photo === 'string' && photo.length <= MAX_PHOTO ? photo.match(PHOTO_RE) : null;
    if (!m) {
      res.status(400).json({ success: false, error: 'Send a JPEG, PNG or WebP photo under 1 MB.' });
      return;
    }
    if (!(await takeQuota())) {
      res.status(429).json({ success: false, error: "Today's portraits are used up. Try again tomorrow." });
      return;
    }

    let r: globalThis.Response | null = null;
    let json: any = {};
    for (const model of MODELS()) {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: PROMPT }, { inlineData: { mimeType: `image/${m[1]}`, data: m[2] } }] }],
          generationConfig: {
            responseModalities: ['IMAGE'],
            // 1K is the cheapest size and plenty for a 640 px card
            imageConfig: model.startsWith('gemini-3') ? { aspectRatio: '1:1', imageSize: '1K' } : { aspectRatio: '1:1' },
          },
        }),
        signal: AbortSignal.timeout(55_000),
      });
      json = await r.json().catch(() => ({}));
      if (r.status !== 404) break; // unknown model id: try the next one
      console.error('[Portrait] model not found:', model);
    }
    if (!r) throw new Error('No Gemini model configured');
    if (!r.ok) {
      console.error('[Portrait] Gemini error', r.status, json?.error?.message);
      await giveBack();
      // 429 = the Google project's quota (no billing gives image models a limit of 0)
      res.status(r.status === 429 ? 503 : 502).json({
        success: false,
        error: r.status === 429 ? 'Portraits are paused for now. Try again later.' : 'The drawing service did not answer. Try again in a minute.',
      });
      return;
    }
    const parts: any[] = json?.candidates?.[0]?.content?.parts || [];
    const img = parts.find((p) => p?.inlineData?.data)?.inlineData;
    if (!img) {
      await giveBack();
      // Usually a safety block or a photo without a clear face
      res.status(422).json({ success: false, error: "Couldn't draw that one. Try a clear photo of your face." });
      return;
    }

    const up = await cloudinary.uploader.upload(`data:${img.mimeType || 'image/png'};base64,${img.data}`, {
      folder: 'portfolio-cards',
      resource_type: 'image',
      transformation: [{ width: 640, height: 640, crop: 'fill', gravity: 'face' }],
      tags: ['portrait'],
    });
    res.json({
      success: true,
      portrait: { id: up.public_id, sig: signId(up.public_id) },
      url: cloudinary.url(up.public_id, { secure: true, format: 'webp' }),
    });
  } catch (error) {
    next(error);
  }
};
