import { Request, Response, NextFunction } from 'express';

/*
 * A visitor's public GitHub year, read from the same contributions calendar
 * github.com shows on a profile. Returned as weekly totals; nothing is stored.
 */
const USER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const TTL = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; data: { weeks: number[]; total: number } }>();

export const parseContributions = (html: string) => {
  // Each day cell carries data-date and an id; its count sits in a tooltip "N contributions on ..."
  const days = new Map<string, number>();
  const cellRe = /<td[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*id="([^"]+)"[^>]*>|<td[^>]*id="([^"]+)"[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*>/g;
  const idToDate = new Map<string, string>();
  for (let m; (m = cellRe.exec(html)); ) {
    const date = m[1] || m[4];
    const id = m[2] || m[3];
    idToDate.set(id, date);
    days.set(date, 0);
  }
  const tipRe = /<tool-tip[^>]*for="([^"]+)"[^>]*>\s*(No|\d[\d,]*) contributions?/g;
  for (let m; (m = tipRe.exec(html)); ) {
    const date = idToDate.get(m[1]);
    if (date) days.set(date, m[2] === 'No' ? 0 : Number(m[2].replace(/,/g, '')));
  }
  const dates = [...days.keys()].sort();
  const weeks: number[] = [];
  dates.forEach((d, i) => {
    const w = Math.floor(i / 7);
    weeks[w] = (weeks[w] || 0) + (days.get(d) || 0);
  });
  const total = weeks.reduce((a, b) => a + b, 0);
  return { weeks: weeks.slice(-53), total };
};

export const githubContributions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = String(req.params.user || '');
    if (!USER_RE.test(user)) {
      res.status(400).json({ success: false, error: 'Not a GitHub username' });
      return;
    }
    const key = user.toLowerCase();
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL) {
      res.set('Cache-Control', 'public, max-age=3600');
      res.json({ success: true, user, ...hit.data });
      return;
    }
    const r = await fetch(`https://github.com/users/${encodeURIComponent(user)}/contributions`, {
      headers: { 'User-Agent': 'portfolio-card-swap', Accept: 'text/html' },
      signal: AbortSignal.timeout(8000),
    });
    if (r.status === 404) {
      res.status(404).json({ success: false, error: 'No GitHub user by that name' });
      return;
    }
    if (!r.ok) {
      res.status(502).json({ success: false, error: 'GitHub did not answer' });
      return;
    }
    const data = parseContributions(await r.text());
    if (!data.weeks.length) {
      res.status(502).json({ success: false, error: 'Could not read that calendar' });
      return;
    }
    if (cache.size > 500) cache.clear();
    cache.set(key, { at: Date.now(), data });
    res.set('Cache-Control', 'public, max-age=3600');
    res.json({ success: true, user, ...data });
  } catch (error) {
    next(error);
  }
};
