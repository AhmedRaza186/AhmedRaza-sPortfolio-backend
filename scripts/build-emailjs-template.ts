// Writes the EmailJS contact template in the same look as the other emails:
//   npx tsx scripts/build-emailjs-template.ts <output.html>
// Paste the file into EmailJS (Email Templates > Edit Content > Code editor).
// {{#field}}...{{/field}} shows a part only when the site sent that field.
import { writeFileSync } from 'fs';
import { button, card, heading, layout, line, said } from '../src/lib/mailLayout';

const out = process.argv[2];
if (!out) throw new Error('Give an output path');
const when = (k: string, html: string) => `{{#${k}}}${html}{{/${k}}}`;
const unless = (k: string, html: string) => `{{^${k}}}${html}{{/${k}}}`;

const html = layout({
  preview: '{{subject}}',
  from: '{{subject}}',
  body: when('swap', heading('{{from_name}} swapped links with you.') + when('idea', said('{{idea}}')))
    + unless('swap', heading('{{from_name}} wrote to you.') + said('{{message}}'))
    + card({
      name: '{{from_name}}',
      inside: line('Email', '{{from_email}}', 'mailto:{{from_email}}')
        + when('github', line('GitHub', '{{github_name}}', '{{github}}'))
        + when('linkedin', line('LinkedIn', '{{linkedin_name}}', '{{linkedin}}'))
        + when('instagram', line('Instagram', '{{instagram_name}}', '{{instagram}}'))
        + when('wall', line('The wall', 'Asked for a poster')),
    })
    + button('Reply to {{from_name}}', 'mailto:{{from_email}}'),
  footer: 'Sent from devahmedraza.com.',
});
writeFileSync(out, html);
console.log('Wrote', out, html.length, 'characters (EmailJS allows 50,000)');
