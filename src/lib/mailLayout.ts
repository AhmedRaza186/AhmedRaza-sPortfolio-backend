import { escapeHtml as e } from './escapeHtml';

/*
 * Every email the site sends is an airmail letter: cream paper, red and blue
 * edges, a postage stamp, serif type and a handwritten name. No background
 * pictures, so nothing breaks when a mail app blocks images. Tables and inline
 * styles only, because that is what Gmail and Outlook keep. Every detail line
 * is its own table: the EmailJS template wraps lines in {{#field}} tags, and
 * loose text between table rows would be thrown out of the table.
 */
const SERIF = "font-family:Georgia,'Times New Roman',serif;";
const HAND = "font-family:'Snell Roundhand','Segoe Script','Brush Script MT',Georgia,cursive;";
const PAPER = '#fbf6ea';
const INK = '#2d271b';
const SOFT = '#6b604b';
const RULE = '#e4dac4';
const RED = '#c8372d';
const BLUE = '#234a9b';

const table = (inner: string, attrs = '', style = '') =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${attrs} style="border-collapse:separate;${style}">${inner}</table>`;

export const heading = (t: string) =>
  `<h1 style="margin:32px 0 0;${SERIF}font-size:30px;line-height:38px;font-weight:400;letter-spacing:-0.4px;color:${INK};word-break:break-word;">${e(t)}</h1>`;
export const para = (t: string) =>
  `<p style="margin:14px 0 0;${SERIF}font-size:18px;line-height:29px;color:${INK};">${e(t)}</p>`;
// The sender's own words
export const said = (t: string, greeting = '') =>
  `${greeting ? `<p style="margin:32px 0 0;${SERIF}font-size:19px;line-height:30px;color:${INK};">${e(greeting)}</p>` : ''}<p style="margin:${greeting ? 12 : 32}px 0 0;${SERIF}font-size:21px;line-height:34px;color:${INK};white-space:pre-line;word-break:break-word;">${e(t)}</p>`;
export const signed = (name: string) =>
  `<p style="margin:24px 0 0;${HAND}font-size:34px;line-height:46px;color:${BLUE};word-break:break-word;">${e(name)}</p>`;
export const small = (t: string) =>
  `<p style="margin:22px 0 0;${SERIF}font-style:italic;font-size:15px;line-height:23px;color:${SOFT};">${e(t)}</p>`;
export const button = (label: string, url: string) =>
  table(`<tr><td align="center" bgcolor="${RED}" style="background:${RED};"><a href="${e(url)}" target="_blank" style="display:block;padding:15px 30px;${SERIF}font-size:17px;line-height:22px;color:#ffffff;text-decoration:none;">${e(label)}</a></td></tr>`, '', 'margin-top:30px;');

export const line = (label: string, value: string, url?: string) =>
  table(`<tr><td valign="top" width="92" style="padding:9px 12px 9px 0;border-bottom:1px solid ${RULE};${SERIF}font-style:italic;font-size:15px;line-height:22px;color:${SOFT};">${e(label)}</td><td valign="top" style="padding:9px 0;border-bottom:1px solid ${RULE};${SERIF}font-size:16px;line-height:22px;color:${INK};word-break:break-word;">${url ? `<a href="${e(url)}" target="_blank" style="color:${BLUE};text-decoration:none;">${e(value)}</a>` : e(value)}</td></tr>`, 'width="100%"');
export const details = (inside: string) => `<div style="margin:26px 0 0;border-top:1px solid ${RULE};">${inside}</div>`;

// The GitHub year as bars, drawn with table cells
export const bars = (weeks: number[], caption: string) => {
  const max = Math.max(1, ...weeks);
  return table(`<tr>${weeks.map((n) => `<td valign="bottom" height="36" style="height:36px;padding-right:2px;font-size:0;line-height:0;"><div style="height:${n ? Math.round(3 + (n / max) * 33) : 2}px;background:${n ? BLUE : '#d9cdb4'};font-size:0;line-height:0;">&nbsp;</div></td>`).join('')}</tr>`, 'width="100%"', 'margin-top:24px;table-layout:fixed;')
    + `<p style="margin:8px 0 0;${SERIF}font-style:italic;font-size:15px;line-height:21px;color:${SOFT};">${e(caption)}</p>`;
};

export const stars = (n: number) =>
  `<p style="margin:30px 0 0;font-family:Arial,sans-serif;font-size:36px;line-height:42px;letter-spacing:4px;color:${RED};">${'★'.repeat(n)}<span style="color:#d9cdb4;">${'★'.repeat(5 - n)}</span></p>`;

// Postage stamp: big letters, or a photo. `big` is HTML the caller controls.
export const stamp = (big: string, note: string) =>
  table(`<tr><td align="center" valign="middle" width="84" height="104" bgcolor="${BLUE}" style="width:84px;height:104px;background:${BLUE};border:5px dotted ${PAPER};${SERIF}color:${PAPER};"><span style="font-size:46px;line-height:52px;">${big}</span><br><span style="font-size:12.5px;line-height:17px;font-style:italic;">${e(note)}</span></td></tr>`);
export const photoStamp = (url: string, name: string) =>
  table(`<tr><td align="center" width="124" bgcolor="${BLUE}" style="width:124px;background:${BLUE};border:5px dotted ${PAPER};padding:8px;font-size:0;line-height:0;"><img src="${e(url)}" width="124" height="124" alt="${e(name)}" style="display:block;width:124px;height:124px;border:0;"></td></tr>`);

const EDGE = [RED, PAPER, BLUE, PAPER];
const edge = table(`<tr>${Array.from({ length: 27 }, (_, i) => `<td height="12" bgcolor="${EDGE[i % 4]}" style="height:12px;background:${EDGE[i % 4]};font-size:0;line-height:0;">&nbsp;</td>`).join('')}</tr>`, 'width="100%"', 'table-layout:fixed;');

export const layout = ({ preview, address, stamp: mark, body, footer }: { preview: string; address: [string, string]; stamp: string; body: string; footer: string }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<style>:root{color-scheme:light only}@media(max-width:600px){.desk{padding:16px 10px 28px!important}.page{padding:26px 24px 34px!important}}</style></head>
<body style="margin:0;padding:0;background:#d8cbb3;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${e(preview)}${'&#8199;&#847;'.repeat(60)}</div>
${table(`<tr><td class="desk" align="center" style="padding:40px 16px 48px;">${table(`<tr><td>${edge}</td></tr><tr><td class="page" style="padding:34px 40px 42px;">
  ${table(`<tr><td valign="top" style="${SERIF}font-size:16px;line-height:25px;color:${INK};"><span style="font-style:italic;color:${SOFT};">${e(address[0])}</span><br>Ahmed Raza<br>${e(address[1])}</td><td align="right" valign="top">${mark}</td></tr>`, 'width="100%"')}
  ${body}
</td></tr><tr><td>${edge}</td></tr>`, `width="560" bgcolor="${PAPER}"`, `width:100%;max-width:560px;background:${PAPER};box-shadow:0 20px 44px rgba(80,55,20,.26);`)}
<p style="margin:22px auto 0;max-width:480px;${SERIF}font-size:13.5px;line-height:21px;color:#5a4f3a;">${e(footer)}</p></td></tr>`, 'width="100%" bgcolor="#d8cbb3"', 'background:#d8cbb3;')}
</body></html>`;
