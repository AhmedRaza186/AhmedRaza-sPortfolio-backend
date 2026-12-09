import { Request, Response, NextFunction } from 'express';
import { timingSafeEqual } from 'crypto';
import prisma from '../lib/prisma';

const VALUES: Record<string, string[]> = {
  page: ['up', 'down', 'note'],
  project: ['useful', 'want', 'unclear', 'note'],
  exit: ['note'],
};
const PERSONAS = ['client', 'recruiter', 'developer', 'explorer'];
const PATH_RE = /^\/[\w\-/]{0,150}$/;
const SLUG_RE = /^[\w-]{1,80}$/;
const MAX_NOTE = 500;

export const submitReaction = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { kind, path, target, value, note, persona } = req.body ?? {};
    if (typeof kind !== 'string' || !VALUES[kind]) {
      res.status(400).json({ success: false, error: 'Unknown kind' });
      return;
    }
    if (typeof value !== 'string' || !VALUES[kind].includes(value)) {
      res.status(400).json({ success: false, error: 'Unknown value' });
      return;
    }
    if (typeof path !== 'string' || !PATH_RE.test(path)) {
      res.status(400).json({ success: false, error: 'Invalid path' });
      return;
    }
    if (kind === 'project' && (typeof target !== 'string' || !SLUG_RE.test(target))) {
      res.status(400).json({ success: false, error: 'Invalid project' });
      return;
    }
    const text = typeof note === 'string' ? note.trim() : '';
    if (text.length > MAX_NOTE) {
      res.status(400).json({ success: false, error: `Note exceeds ${MAX_NOTE} characters` });
      return;
    }
    if (value === 'note' && !text) {
      res.status(400).json({ success: false, error: 'Note is empty' });
      return;
    }

    await prisma.reaction.create({
      data: {
        kind,
        path,
        target: kind === 'project' ? target : null,
        value,
        note: text || null,
        persona: typeof persona === 'string' && PERSONAS.includes(persona) ? persona : null,
      },
    });
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
};

const tokenOk = (header: string | undefined): boolean => {
  const expected = process.env.ADMIN_TOKEN;
  if (!expected || !header?.startsWith('Bearer ')) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

// Counts per page and per project plus the latest written notes, for the admin page.
export const reactionSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!process.env.ADMIN_TOKEN) {
      res.status(503).json({ success: false, error: 'ADMIN_TOKEN is not set on the server' });
      return;
    }
    if (!tokenOk(req.headers.authorization)) {
      res.status(401).json({ success: false, error: 'Wrong admin token' });
      return;
    }
    const days = Math.min(365, Math.max(1, Number(req.query.days) || 30));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [counts, personas, notes] = await Promise.all([
      prisma.reaction.groupBy({
        by: ['kind', 'path', 'target', 'value'],
        where: { createdAt: { gte: since }, value: { not: 'note' } },
        _count: { _all: true },
      }),
      prisma.reaction.groupBy({
        by: ['persona'],
        where: { createdAt: { gte: since } },
        _count: { _all: true },
      }),
      prisma.reaction.findMany({
        where: { createdAt: { gte: since }, note: { not: null } },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: { kind: true, path: true, target: true, value: true, note: true, persona: true, createdAt: true },
      }),
    ]);

    const pages: Record<string, { path: string; up: number; down: number }> = {};
    const projects: Record<string, { slug: string; useful: number; want: number; unclear: number }> = {};
    for (const c of counts) {
      const n = c._count._all;
      if (c.kind === 'page') {
        const p = (pages[c.path] ??= { path: c.path, up: 0, down: 0 });
        if (c.value === 'up') p.up += n;
        if (c.value === 'down') p.down += n;
      } else if (c.kind === 'project' && c.target) {
        const p = (projects[c.target] ??= { slug: c.target, useful: 0, want: 0, unclear: 0 });
        if (c.value === 'useful' || c.value === 'want' || c.value === 'unclear') p[c.value] += n;
      }
    }

    res.json({
      success: true,
      days,
      pages: Object.values(pages).sort((a, b) => b.up + b.down - (a.up + a.down)),
      projects: Object.values(projects).sort((a, b) => b.want - a.want || b.useful - a.useful),
      personas: personas.map((p) => ({ persona: p.persona ?? 'unknown', count: p._count._all })),
      notes,
    });
  } catch (error) {
    next(error);
  }
};
