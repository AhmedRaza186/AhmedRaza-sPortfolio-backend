// Writes the EmailJS contact template in the same look as the other emails:
//   npx tsx scripts/build-emailjs-template.ts <output.html>
// Paste the file into EmailJS (Email Templates > Edit Content > Code editor).
// {{#field}}...{{/field}} shows a part only when the site sent that field.
import { writeFileSync } from 'fs';
import { button, details, heading, layout, line, para, said, signed, stamp } from '../src/lib/mailLayout';

const out = process.argv[2];
if (!out) throw new Error('Give an output path');
const when = (k: string, html: string) => `{{#${k}}}${html}{{/${k}}}`;
const unless = (k: string, html: string) => `{{^${k}}}${html}{{/${k}}}`;

const html = layout({
  preview: '{{subject}}',
  address: ['To', 'Karachi'],
  stamp: stamp(when('initial', '{{initial}}') + unless('initial', '&#9993;'), when('swap', 'link swap') + unless('swap', 'contact')),
  body: when('swap',
    when('idea', said('{{idea}}', 'Dear Ahmed,') + signed('{{from_name}}'))
    + unless('idea', heading('{{from_name}} swapped links with you.') + para('They left no message.')))
    + unless('swap', said('{{message}}') + signed('{{from_name}}'))
    + details(line('Email', '{{from_email}}', 'mailto:{{from_email}}')
        + unless('swap', when('project_type', line('About', '{{project_type}}')))
        + when('github', line('GitHub', '{{github_name}}', '{{github}}'))
        + when('linkedin', line('LinkedIn', '{{linkedin_name}}', '{{linkedin}}'))
        + when('instagram', line('Instagram', '{{instagram_name}}', '{{instagram}}'))
        + when('wall', line('The wall', 'Asked for a poster')))
    + button('Write back', 'mailto:{{from_email}}'),
  footer: 'Sent from devahmedraza.com.',
});
writeFileSync(out, html);
console.log('Wrote', out, html.length, 'characters (EmailJS allows 50,000)');
