import { escapeHtml as e } from './escapeHtml';

/*
 * The look of every email the site sends: a plain white page, one big line of
 * type, and the black card from the site. No background pictures, so nothing
 * breaks when a mail app blocks images. Tables and inline styles only, because
 * that is what Gmail and Outlook keep. Every card line is its own table: the
 * EmailJS template wraps lines in {{#field}} tags, and loose text between table
 * rows would be thrown out of the table.
 */
const SANS = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;";
const MONO = "font-family:'SFMono-Regular',Consolas,'Courier New',monospace;";
const INK = '#141416';
const CREAM = '#f3f0e9';
const MUTED = '#67645e';
const BLUE = '#3157ff';

const table = (inner: string, attrs = '', style = '') =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${attrs} style="border-collapse:separate;${style}">${inner}</table>`;

export const heading = (t: string) =>
  `<h1 class="h1" style="margin:0;${SANS}font-size:46px;line-height:48px;font-weight:700;letter-spacing:-2px;color:${INK};word-break:break-word;">${e(t)}</h1>`;
export const para = (t: string) =>
  `<p style="margin:20px 0 0;${SANS}font-size:17px;line-height:27px;color:#3d3b37;">${e(t)}</p>`;
// Someone else's words, set large
export const said = (t: string) =>
  `<p class="said" style="margin:28px 0 0;${SANS}font-size:21px;line-height:33px;color:${INK};white-space:pre-line;word-break:break-word;">${e(t)}</p>`;
export const small = (t: string) =>
  `<p style="margin:22px 0 0;${SANS}font-size:13.5px;line-height:21px;color:${MUTED};">${e(t)}</p>`;
export const button = (label: string, url: string) =>
  table(`<tr><td align="center" bgcolor="${BLUE}" style="background:${BLUE};border-radius:30px;"><a href="${e(url)}" target="_blank" style="display:block;padding:18px 34px;${SANS}font-size:17px;line-height:22px;font-weight:700;color:#ffffff;text-decoration:none;">${e(label)}</a></td></tr>`, '', 'margin-top:32px;');

// One line of the black card
export const line = (label: string, value: string, url?: string) =>
  table(`<tr><td valign="top" width="92" style="padding:7px 12px 7px 0;${MONO}font-size:12.5px;line-height:21px;color:#9d998f;">${e(label)}</td><td valign="top" style="padding:7px 0;${SANS}font-size:16px;line-height:21px;color:${CREAM};word-break:break-word;">${url ? `<a href="${e(url)}" target="_blank" style="color:${CREAM};text-decoration:underline;">${e(value)}</a>` : e(value)}</td></tr>`, 'width="100%"');

// The GitHub year as bars, drawn with table cells
export const bars = (weeks: number[], caption: string) => {
  const max = Math.max(1, ...weeks);
  return table(`<tr>${weeks.map((n) => `<td valign="bottom" height="46" style="height:46px;padding-right:2px;font-size:0;line-height:0;"><div style="height:${n ? Math.round(4 + (n / max) * 42) : 2}px;background:${n ? '#a9b9ff' : '#3a3a3f'};font-size:0;line-height:0;">&nbsp;</div></td>`).join('')}</tr>`, 'width="100%"', 'margin-top:26px;table-layout:fixed;')
    + `<p style="margin:10px 0 0;${MONO}font-size:12px;line-height:18px;color:#9d998f;">${e(caption)}</p>`;
};

export const card = ({ name, photoUrl, inside }: { name: string; photoUrl?: string | null; inside: string }) =>
  table(`<tr><td class="card" bgcolor="${INK}" style="background:${INK};padding:32px;">
    ${photoUrl ? `<img class="photo" src="${e(photoUrl)}" width="168" height="168" alt="${e(name)}" style="display:block;width:168px;height:168px;border:0;margin:0 0 24px;">` : ''}
    <p class="name" style="margin:0 0 18px;${SANS}font-size:34px;line-height:37px;font-weight:700;letter-spacing:-1.3px;color:${CREAM};word-break:break-word;">${e(name)}</p>
    ${inside}
  </td></tr>`, 'width="100%"', 'margin-top:36px;');

// n cards in a row, only the first one public
export const slots = (n: number) =>
  table(`<tr>${Array.from({ length: n }, (_, i) => `${i ? '<td width="12" style="font-size:0;">&nbsp;</td>' : ''}<td valign="bottom" height="150" ${i ? '' : `bgcolor="${INK}"`} style="height:150px;padding:16px;${i ? 'border:2px dashed #bdb8ac;' : `background:${INK};border:2px solid ${INK};`}${SANS}font-size:15px;line-height:19px;font-weight:700;color:${i ? MUTED : CREAM};">${i ? 'Only you<br>see this' : 'On<br>the wall'}</td>`).join('')}</tr>`, 'width="100%"', 'margin-top:36px;table-layout:fixed;');

export const score = (n: number) =>
  `<p style="margin:0;${SANS}font-size:132px;line-height:120px;font-weight:700;letter-spacing:-8px;color:${INK};">${n}<span style="font-size:46px;letter-spacing:-2px;color:#a39f95;">&nbsp;/5</span></p>`
  + table(`<tr>${[1, 2, 3, 4, 5].map((i) => `<td height="10" bgcolor="${i <= n ? BLUE : '#e4e0d6'}" style="height:10px;background:${i <= n ? BLUE : '#e4e0d6'};font-size:0;line-height:0;">&nbsp;</td>${i < 5 ? '<td width="6" style="font-size:0;">&nbsp;</td>' : ''}`).join('')}</tr>`, 'width="100%"', 'margin-top:26px;table-layout:fixed;');

export const layout = ({ preview, from, body, footer }: { preview: string; from: string; body: string; footer: string }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>@media(max-width:600px){.page{padding:24px 20px 40px!important}.h1{font-size:36px!important;line-height:39px!important;letter-spacing:-1.4px!important}.said{font-size:19px!important;line-height:30px!important}.card{padding:24px!important}.name{font-size:29px!important;line-height:32px!important}}</style></head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${e(preview)}${'&#8199;&#847;'.repeat(60)}</div>
${table(`<tr><td align="center">${table(`<tr><td class="page" style="padding:36px 24px 56px;">
  ${table(`<tr><td style="${SANS}font-size:16px;line-height:20px;font-weight:700;letter-spacing:-0.4px;color:${INK};">Ahmed Raza</td><td align="right" style="${SANS}font-size:14px;line-height:20px;color:${MUTED};">${e(from)}</td></tr>`, 'width="100%"', 'margin-bottom:52px;')}
  ${body}
  <p style="margin:56px 0 0;${SANS}font-size:13px;line-height:20px;color:${MUTED};">${e(footer)}</p>
</td></tr>`, 'width="600"', 'width:100%;max-width:600px;')}</td></tr>`, 'width="100%" bgcolor="#ffffff"', 'background:#ffffff;')}
</body></html>`;
