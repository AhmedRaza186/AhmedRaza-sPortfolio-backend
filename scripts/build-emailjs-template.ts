// Writes the EmailJS contact template in the same look as the other emails:
//   npx tsx scripts/build-emailjs-template.ts <output.html>
// Paste the file into EmailJS (Email Templates > Edit Content > Code editor).
import { writeFileSync } from 'fs';
import { button, cardPoster, heading, layout, quote, rows } from '../src/lib/mailLayout';

const out = process.argv[2];
if (!out) throw new Error('Give an output path');
writeFileSync(out, layout({
  preview: '{{message}}',
  wall: cardPoster('{{from_name}}', null, 'Hi'),
  body: heading('{{from_name}} wrote to you')
    + quote('{{message}}')
    + rows([{ label: 'Email', value: '{{from_email}}', url: 'mailto:{{from_email}}' }, { label: 'About', value: '{{project_type}}' }])
    + button('Reply by email', 'mailto:{{from_email}}'),
  footer: 'Sent from the contact forms on devahmedraza.com.',
}));
console.log('Wrote', out);
