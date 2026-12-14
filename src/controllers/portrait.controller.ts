import { Request, Response, NextFunction } from 'express';
import { createHmac, timingSafeEqual } from 'crypto';
import { v2 as cloudinary } from 'cloudinary';
import prisma from '../lib/prisma';

/*
 * Draws a visitor's photo as a flat 2D portrait with a Gemini image model
 * (through Vercel AI Gateway or Google directly). The photo is sent for this
 * one request and not stored; only the drawing is kept, on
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
// Two ways to reach the image model, picked by which key is set:
// 1. Vercel AI Gateway (AI_GATEWAY_API_KEY, or the OIDC token on a Vercel
//    deployment): accounts that have never bought credits get a monthly free
//    credit (about $5), no card needed. Tried first.
// 2. Google's Gemini API (GEMINI_API_KEY): image models need billing there.
// Gemini 3.1 Flash Image is Google's successor to the deprecated
// gemini-2.5-flash-image; the IDs are tried in order and a missing one is skipped.
const GATEWAY_MODELS = () => [...new Set([process.env.GATEWAY_IMAGE_MODEL, 'google/gemini-3.1-flash-image-preview', 'google/gemini-2.5-flash-image'].filter(Boolean) as string[])];
const MODELS = () => [...new Set([process.env.GEMINI_IMAGE_MODEL, 'gemini-3.1-flash-image', 'gemini-3.1-flash-image-preview'].filter(Boolean) as string[])];
// Per-IP limit (4/hour) is in card.routes.ts. The month cap keeps the gateway's
// free credit from running out: 60 images at up to ~$0.07 each stays under $5.
const DAILY = () => Math.max(1, Number(process.env.PORTRAIT_DAILY_LIMIT) || 10);
const MONTHLY = () => Math.max(1, Number(process.env.PORTRAIT_MONTHLY_LIMIT) || 60);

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

// AiUsage rows: one per day ("2026-12-14") and one per month ("month-2026-12")
const keys = () => {
  const d = new Date().toISOString();
  return { day: d.slice(0, 10), month: `month-${d.slice(0, 7)}` };
};
const bump = (day: string) => prisma.aiUsage.upsert({ where: { day }, create: { day, count: 1 }, update: { count: { increment: 1 } } });
// Hand the slots back when nothing was drawn (not billed then)
const giveBack = async () => {
  const k = keys();
  await prisma.aiUsage.updateMany({ where: { day: { in: [k.day, k.month] }, count: { gt: 0 } }, data: { count: { decrement: 1 } } }).catch(() => {});
};
// 'day' or 'month' when that cap is reached, else null (and the slot is taken)
const takeQuota = async (): Promise<'day' | 'month' | null> => {
  const k = keys();
  const [d, m] = await Promise.all([bump(k.day), bump(k.month)]);
  if (d.count <= DAILY() && m.count <= MONTHLY()) return null;
  await giveBack();
  return m.count > MONTHLY() ? 'month' : 'day';
};

type Drawn = { status: number; image?: { mime: string; data: string }; message?: string };

// Vercel AI Gateway, OpenAI-style chat completions with image output
const viaGateway = async (token: string, mime: string, data: string): Promise<Drawn> => {
  let last: Drawn = { status: 500 };
  for (const model of GATEWAY_MODELS()) {
    const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        model,
        stream: false,
        modalities: ['text', 'image'],
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: PROMPT },
            { type: 'image_url', image_url: { url: `data:${mime};base64,${data}` } },
          ],
        }],
      }),
      signal: AbortSignal.timeout(55_000),
    });
    const json: any = await r.json().catch(() => ({}));
    const message = json?.error?.message || json?.message;
    if (r.status === 404 || (r.status === 400 && /model/i.test(String(message)))) {
      console.error('[Portrait] gateway model unavailable:', model, message);
      last = { status: r.status, message };
      continue;
    }
    if (!r.ok) return { status: r.status, message };
    const url: string | undefined = json?.choices?.[0]?.message?.images?.find((i: any) => i?.image_url?.url)?.image_url?.url;
    const mm = url?.match(/^data:(image\/[\w.+-]+);base64,(.+)$/);
    return mm ? { status: 200, image: { mime: mm[1], data: mm[2] } } : { status: 200 };
  }
  return last;
};

// Google's Gemini API directly
const viaGemini = async (key: string, mime: string, data: string): Promise<Drawn> => {
  let last: Drawn = { status: 500 };
  for (const model of MODELS()) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }, { inlineData: { mimeType: mime, data } }] }],
        generationConfig: {
          responseModalities: ['IMAGE'],
          // 1K is the cheapest size and plenty for a 640 px card
          imageConfig: model.startsWith('gemini-3') ? { aspectRatio: '1:1', imageSize: '1K' } : { aspectRatio: '1:1' },
        },
      }),
      signal: AbortSignal.timeout(55_000),
    });
    const json: any = await r.json().catch(() => ({}));
    if (r.status === 404) {
      console.error('[Portrait] model not found:', model);
      last = { status: 404, message: json?.error?.message };
      continue;
    }
    if (!r.ok) return { status: r.status, message: json?.error?.message };
    const parts: any[] = json?.candidates?.[0]?.content?.parts || [];
    const img = parts.find((p) => p?.inlineData?.data)?.inlineData;
    return img ? { status: 200, image: { mime: img.mimeType || 'image/png', data: img.data } } : { status: 200 };
  }
  return last;
};

export const makePortrait = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const gateway = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN;
    const gemini = process.env.GEMINI_API_KEY;
    if (!gateway && !gemini) {
      res.status(503).json({ success: false, error: 'Portraits are switched off right now.' });
      return;
    }
    const photo = req.body?.photo;
    const m = typeof photo === 'string' && photo.length <= MAX_PHOTO ? photo.match(PHOTO_RE) : null;
    if (!m) {
      res.status(400).json({ success: false, error: 'Send a JPEG, PNG or WebP photo under 1 MB.' });
      return;
    }
    const full = await takeQuota();
    if (full) {
      res.status(429).json({
        success: false,
        error: full === 'month' ? "This month's portraits are used up. Try again next month." : "Today's portraits are used up. Try again tomorrow.",
      });
      return;
    }

    const mime = `image/${m[1]}`;
    const out = gateway ? await viaGateway(gateway, mime, m[2]) : await viaGemini(gemini as string, mime, m[2]);
    if (out.status !== 200) {
      console.error('[Portrait] provider error', gateway ? 'gateway' : 'gemini', out.status, out.message);
      await giveBack();
      // 402 = gateway credit spent, 429 = provider quota or free-tier rate limit
      const paused = out.status === 402 || out.status === 429;
      res.status(paused ? 503 : 502).json({
        success: false,
        error: paused ? 'Portraits are paused for now. Try again later.' : 'The drawing service did not answer. Try again in a minute.',
      });
      return;
    }
    const img = out.image;
    if (!img) {
      await giveBack();
      // Usually a safety block or a photo without a clear face
      res.status(422).json({ success: false, error: "Couldn't draw that one. Try a clear photo of your face." });
      return;
    }

    const up = await cloudinary.uploader.upload(`data:${img.mime};base64,${img.data}`, {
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
