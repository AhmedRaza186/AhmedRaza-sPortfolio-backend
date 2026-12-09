// Generates src/data/projects.generated.json from the frontend's projects.js,
// so the AI assistant always describes the same projects the site shows.
//
// Usage: npm run sync:data [-- <path-to-frontend-projects.js>]
// Default path assumes the frontend repo sits next to this one.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(here, '..');
const source = path.resolve(
  process.argv[2] || path.join(backendRoot, '..', "Ahmed'sPortfolio", 'src', 'data', 'projects.js')
);
const target = path.join(backendRoot, 'src', 'data', 'projects.generated.json');

const { projects } = await import(pathToFileURL(source).href);
if (!Array.isArray(projects) || projects.length === 0) {
  throw new Error(`No projects exported from ${source}`);
}

const clean = (v) => (v === undefined || v === '' ? null : v);

const out = projects.map((p) => ({
  title: p.title,
  slug: p.slug,
  year: p.year,
  category: clean(p.category),
  featured: Boolean(p.featured),
  description: clean(p.description),
  technologies: Array.isArray(p.technologies) ? p.technologies : [],
  role: clean(p.caseStudy?.role),
  outcome: clean(p.caseStudy?.outcome),
  features: (p.caseStudy?.features || []).map((f) => f.name).filter(Boolean),
  detailPage: `/work/${p.slug}`,
  githubUrl: clean(p.githubUrl),
  liveUrl: clean(p.liveUrl),
  demoUrl: clean(p.demo?.url),
}));

await writeFile(target, JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log(`Synced ${out.length} projects -> ${path.relative(backendRoot, target)}`);

// Services and prices from the frontend's pricing.js, one price string per region,
// so the assistant quotes exactly what the Pricing section shows.
const frontendData = path.dirname(source);
const { packages, regions } = await import(pathToFileURL(path.join(frontendData, 'pricing.js')).href);
const services = packages.map((p) => ({
  name: p.name,
  pitch: p.pitch,
  includes: p.includes,
  monthly: Boolean(p.monthly),
  price: Object.fromEntries(Object.entries(p.price).map(([r, n]) => [r, regions[r].format(n) + (p.monthly ? ' / month' : '')])),
}));
const servicesTarget = path.join(backendRoot, 'src', 'data', 'services.generated.json');
await writeFile(servicesTarget, JSON.stringify(services, null, 2) + '\n', 'utf8');
console.log(`Synced ${services.length} services -> ${path.relative(backendRoot, servicesTarget)}`);

// Article list (no bodies) from writing.js
const { writingArticles } = await import(pathToFileURL(path.join(frontendData, 'writing.js')).href);
const writing = writingArticles.map((a) => ({ title: a.title, date: a.date, description: a.description, link: `/writing/${a.slug}` }));
const writingTarget = path.join(backendRoot, 'src', 'data', 'writing.generated.json');
await writeFile(writingTarget, JSON.stringify(writing, null, 2) + '\n', 'utf8');
console.log(`Synced ${writing.length} articles -> ${path.relative(backendRoot, writingTarget)}`);
