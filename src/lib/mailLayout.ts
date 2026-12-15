import { escapeHtml } from './escapeHtml';

/*
 * The look of every email the site sends: cream paper, ink type, one blue, and
 * a strip of the brick wall. Tables and inline styles only, because that is
 * what Gmail and Outlook keep. The brick picture is hosted on the live site;
 * a mail app that blocks images shows a plain brick colour instead.
 */
const ASSETS = 'https://www.devahmedraza.com/assets/email';
const FONT = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;";
const MONO = "font-family:'SFMono-Regular',Consolas,'Courier New',monospace;";
const INK = '#141416';
const MUTED = '#67645e';
const BLUE = '#3157ff';
const PINS = ['#e23b2e', '#3157ff', '#f0b323'];

const table = (inner: string, attrs = '', style = '') =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${attrs} style="border-collapse:separate;${style}">${inner}</table>`;

export const heading = (t: string) =>
  `<h1 style="margin:0;${FONT}font-size:34px;line-height:38px;font-weight:700;letter-spacing:-1.2px;color:${INK};word-break:break-word;">${escapeHtml(t)}</h1>`;

export const para = (t: string) =>
  `<p style="margin:16px 0 0;${FONT}font-size:16px;line-height:25px;color:${INK};">${escapeHtml(t)}</p>`;

export const small = (t: string) =>
  `<p style="margin:20px 0 0;${FONT}font-size:13px;line-height:20px;color:${MUTED};">${escapeHtml(t)}</p>`;

export const button = (label: string, url: string) =>
  table(`<tr><td bgcolor="${BLUE}" style="background:${BLUE};"><a href="${escapeHtml(url)}" target="_blank" style="display:inline-block;padding:16px 28px;${FONT}font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a></td></tr>`, '', 'margin-top:28px;');

// Label and value lines. `url` turns the value into a link.
export const rows = (list: { label: string; value: string; url?: string }[]) =>
  table(list.map((r) => `<tr>
    <td valign="top" width="104" style="padding:11px 12px 11px 0;border-top:1px solid #dcd7cb;${MONO}font-size:12px;line-height:20px;color:${MUTED};">${escapeHtml(r.label)}</td>
    <td valign="top" style="padding:11px 0;border-top:1px solid #dcd7cb;${FONT}font-size:15px;line-height:20px;color:${INK};word-break:break-word;">${r.url ? `<a href="${escapeHtml(r.url)}" target="_blank" style="color:${BLUE};text-decoration:underline;">${escapeHtml(r.value)}</a>` : escapeHtml(r.value)}</td>
  </tr>`).join(''), 'width="100%"', 'margin-top:24px;');

export const quote = (t: string) =>
  table(`<tr><td bgcolor="#ffffff" style="background:#ffffff;padding:20px 22px;${FONT}font-size:17px;line-height:27px;color:${INK};word-break:break-word;white-space:pre-line;">${escapeHtml(t)}</td></tr>`, 'width="100%"', 'margin-top:24px;');

// A paper poster with a pin. `face` is a photo or a block of big letters.
const poster = (face: string, caption: string, width: number, pin: string) =>
  table(`<tr><td align="center" style="padding:8px 12px 6px;font-size:0;line-height:0;"><div style="width:14px;height:14px;border-radius:7px;background:${pin};margin:0 auto;">&nbsp;</div></td></tr>
    <tr><td style="padding:0 12px;font-size:0;line-height:0;">${face}</td></tr>
    <tr><td style="padding:12px 12px 16px;${FONT}font-size:${width > 180 ? 22 : 15}px;line-height:${width > 180 ? 25 : 19}px;font-weight:700;letter-spacing:-0.5px;color:#171614;word-break:break-word;">${escapeHtml(caption)}</td></tr>`,
  `width="${width}" bgcolor="#f7f4ec"`, `width:${width}px;background:#f7f4ec;box-shadow:0 10px 22px rgba(0,0,0,.4);`);

const letters = (t: string, size: number) =>
  table(`<tr><td align="center" valign="middle" width="${size}" height="${size}" bgcolor="#171614" style="width:${size}px;height:${size}px;background:#171614;${FONT}font-size:${Math.round(size * 0.42)}px;line-height:${Math.round(size * 0.46)}px;font-weight:700;letter-spacing:-2px;color:#f4efe3;">${escapeHtml(t)}</td></tr>`);

const initials = (n: string) => n.split(/\s+/).map((w) => [...w][0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

export const cardPoster = (name: string, photoUrl?: string | null, big = initials(name)) =>
  poster(photoUrl
    ? `<img src="${escapeHtml(photoUrl)}" width="216" height="216" alt="${escapeHtml(name)}" style="display:block;width:216px;height:216px;border:0;object-fit:cover;">`
    : letters(big, 216), name, 240, PINS[0]);

// n small numbered posters side by side; three must still fit a 360 px phone
export const numberedPosters = (n: number) => {
  const w = n > 2 ? 92 : 132;
  return table(`<tr>${Array.from({ length: n }, (_, i) => `<td style="padding:0 ${n > 2 ? 4 : 8}px;">${poster(letters(String(i + 1), w - 24), `Card ${i + 1}`, w, PINS[i % 3])}</td>`).join('')}</tr>`);
};

export const layout = ({ preview, wall, body, footer }: { preview: string; wall: string; body: string; footer: string }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<style>:root{color-scheme:light only}@media(max-width:600px){.pad{padding-left:24px!important;padding-right:24px!important}}</style></head>
<body style="margin:0;padding:0;background:#e4dfd4;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(preview)}${'&#8199;&#847;'.repeat(60)}</div>
${table(`<tr><td align="center" style="padding:28px 12px;">
  ${table(`<tr><td class="pad" bgcolor="${INK}" style="background:${INK};padding:18px 40px;${FONT}font-size:16px;line-height:20px;font-weight:700;letter-spacing:-0.3px;color:#f3f0e9;">Ahmed Raza</td></tr>
  <tr><td align="center" bgcolor="#6b4034" background="${ASSETS}/brick.jpg" style="background:#6b4034 url('${ASSETS}/brick.jpg') center top;background-size:512px 288px;padding:36px 12px 40px;">${wall}</td></tr>
  <tr><td class="pad" bgcolor="#f3f0e9" style="background:#f3f0e9;padding:40px 40px 44px;">${body}</td></tr>
  <tr><td class="pad" style="padding:20px 40px 0;${FONT}font-size:12.5px;line-height:19px;color:#5d5a54;">${escapeHtml(footer)}</td></tr>`, 'width="600"', 'width:100%;max-width:600px;')}
</td></tr>`, 'width="100%" bgcolor="#e4dfd4"', 'background:#e4dfd4;')}
</body></html>`;
