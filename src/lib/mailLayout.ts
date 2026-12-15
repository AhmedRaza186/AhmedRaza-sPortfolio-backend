import { escapeHtml as e } from './escapeHtml';

/*
 * The look of every email the site sends: a plain white page, a short
 * heading, the message, and a few thin lines of details. No background pictures, so nothing
 * breaks when a mail app blocks images. Tables and inline styles only, because
 * that is what Gmail and Outlook keep. Every detail line is its own table: the
 * EmailJS template wraps lines in {{#field}} tags, and loose text between table
 * rows would be thrown out of the table.
 */
const SANS = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;";
const INK = '#141416';
const MUTED = '#67645e';
const BLUE = '#3157ff';

const table = (inner: string, attrs = '', style = '') =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${attrs} style="border-collapse:separate;${style}">${inner}</table>`;

export const heading = (t: string) =>
  `<h1 style="margin:0;${SANS}font-size:27px;line-height:33px;font-weight:700;letter-spacing:-0.8px;color:${INK};word-break:break-word;">${e(t)}</h1>`;
export const para = (t: string) =>
  `<p style="margin:12px 0 0;${SANS}font-size:15.5px;line-height:24px;color:#3d3b37;">${e(t)}</p>`;
// Someone else's words, set large
export const said = (t: string) =>
  `<p style="margin:16px 0 0;${SANS}font-size:16.5px;line-height:26px;color:${INK};white-space:pre-line;word-break:break-word;">${e(t)}</p>`;
export const small = (t: string) =>
  `<p style="margin:22px 0 0;${SANS}font-size:13.5px;line-height:21px;color:${MUTED};">${e(t)}</p>`;
export const button = (label: string, url: string) =>
  table(`<tr><td align="center" bgcolor="${BLUE}" style="background:${BLUE};border-radius:22px;"><a href="${e(url)}" target="_blank" style="display:block;padding:12px 22px;${SANS}font-size:15px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;">${e(label)}</a></td></tr>`, '', 'margin-top:26px;');

// One line of details
export const line = (label: string, value: string, url?: string) =>
  table(`<tr><td valign="top" width="92" style="padding:10px 12px 10px 0;border-top:1px solid #e6e3dc;${SANS}font-size:14px;line-height:20px;color:${MUTED};">${e(label)}</td><td valign="top" style="padding:10px 0;border-top:1px solid #e6e3dc;${SANS}font-size:15px;line-height:20px;color:${INK};word-break:break-word;">${url ? `<a href="${e(url)}" target="_blank" style="color:${BLUE};text-decoration:none;">${e(value)}</a>` : e(value)}</td></tr>`, 'width="100%"');

// The GitHub year as bars, drawn with table cells
export const bars = (weeks: number[], caption: string) => {
  const max = Math.max(1, ...weeks);
  return table(`<tr>${weeks.map((n) => `<td valign="bottom" height="32" style="height:32px;padding-right:2px;font-size:0;line-height:0;"><div style="height:${n ? Math.round(3 + (n / max) * 29) : 2}px;background:${n ? BLUE : '#dedad1'};font-size:0;line-height:0;">&nbsp;</div></td>`).join('')}</tr>`, 'width="100%"', 'margin-top:18px;table-layout:fixed;')
    + `<p style="margin:8px 0 0;${SANS}font-size:13px;line-height:18px;color:${MUTED};">${e(caption)}</p>`;
};

export const details = (inside: string) => `<div style="margin:24px 0 0;">${inside}</div>`;
export const photo = (url: string, name: string) =>
  `<img src="${e(url)}" width="112" height="112" alt="${e(name)}" style="display:block;width:112px;height:112px;border:0;margin:20px 0 0;">`;

export const score = (n: number) =>
  `<p style="margin:0;${SANS}font-size:56px;line-height:58px;font-weight:700;letter-spacing:-2.5px;color:${INK};">${n}<span style="font-size:22px;letter-spacing:-0.5px;color:#8a867d;">&nbsp;/5</span></p>`
  + table(`<tr>${[1, 2, 3, 4, 5].map((i) => `<td height="5" bgcolor="${i <= n ? BLUE : '#e4e0d6'}" style="height:5px;background:${i <= n ? BLUE : '#e4e0d6'};font-size:0;line-height:0;">&nbsp;</td>${i < 5 ? '<td width="6" style="font-size:0;">&nbsp;</td>' : ''}`).join('')}</tr>`, 'width="100%"', 'margin-top:14px;table-layout:fixed;');

export const layout = ({ preview, from, body, footer }: { preview: string; from: string; body: string; footer: string }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>@media(max-width:600px){.page{padding:20px 20px 32px!important}}</style></head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${e(preview)}${'&#8199;&#847;'.repeat(60)}</div>
${table(`<tr><td align="center">${table(`<tr><td class="page" style="padding:28px 24px 36px;">
  ${table(`<tr><td style="${SANS}font-size:16px;line-height:20px;font-weight:700;letter-spacing:-0.4px;color:${INK};">Ahmed Raza</td><td align="right" style="${SANS}font-size:14px;line-height:20px;color:${MUTED};">${e(from)}</td></tr>`, 'width="100%"', 'margin-bottom:30px;')}
  ${body}
  <p style="margin:34px 0 0;${SANS}font-size:13px;line-height:20px;color:${MUTED};">${e(footer)}</p>
</td></tr>`, 'width="520"', 'width:100%;max-width:520px;')}</td></tr>`, 'width="100%" bgcolor="#ffffff"', 'background:#ffffff;')}
</body></html>`;
