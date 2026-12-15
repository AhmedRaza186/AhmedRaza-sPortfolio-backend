import { bars, button, details, heading, layout, line, para, photoStamp, said, signed, small, stamp, stars } from './mailLayout';
import { escapeHtml } from './escapeHtml';

// Every email the backend sends, as { subject, html, text }

type Card = { name: string; github: string | null; linkedin?: string | null; instagram?: string | null; photoUrl: string | null; total?: number | null; weeks?: unknown };
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const first = (n: string) => escapeHtml(([...n.trim()][0] || '?').toUpperCase());
const bare = (u: string) => u.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '');

// To me: a card is waiting
export const newCardMail = (card: Card, adminUrl: string) => {
  const links = ([['GitHub', card.github], ['LinkedIn', card.linkedin], ['Instagram', card.instagram]] as const).filter(([, u]) => u) as [string, string][];
  const year = card.total != null ? `${card.total.toLocaleString('en-US')} GitHub contributions in the last year` : '';
  const weeks = Array.isArray(card.weeks) ? (card.weeks as number[]) : [];
  return {
    subject: `New poster waiting: ${oneLine(card.name).slice(0, 60)}`,
    html: layout({
      preview: 'Nobody sees it until you approve it.',
      address: ['To', 'Karachi'],
      stamp: card.photoUrl ? photoStamp(card.photoUrl, card.name) : stamp(first(card.name), 'the wall'),
      body: heading(`${card.name} wants to be on the wall.`)
        + details((links.map(([label, url]) => line(label, bare(url), url)).join('') || line('Links', 'None added'))
          + (weeks.length && year ? bars(weeks, year) : ''))
        + button('Approve or delete', adminUrl),
      footer: 'Sent by your portfolio when a developer asks to be on the wall.',
    }),
    text: [`${card.name} wants to be on the wall.`, '', ...links.map(([label, url]) => `${label}: ${bare(url)}`), ...(year ? [year] : []), '', `Approve or delete: ${adminUrl}`].join('\n'),
  };
};

// To a visitor with more than one card: pick the public one
export const pickCardMail = (count: number, url: string) => {
  const many = count > 1;
  const title = many ? `${count === 2 ? 'Two' : count === 3 ? 'Three' : count} cards, one spot on the wall.` : 'Manage your card';
  const lead = many
    ? "You made more than one card on my portfolio with this email, and each person gets one poster. Pick the one people should see."
    : 'Here is the link to your card on my portfolio. You can check its status or remove it.';
  const safe = "The link works for 24 hours. Anyone who has it can change your cards, so please don't forward it.";
  const notYou = "Didn't make a card on devahmedraza.com? Someone may have typed your email by mistake, and you can ignore this.";
  const label = many ? 'Pick my poster' : 'Open my card';
  return {
    subject: many ? 'Which card should go on the wall?' : 'Your card on the wall',
    html: layout({
      preview: many ? 'Pick the poster you want people to see.' : 'Check its status or remove it.',
      address: ['From', 'Karachi'],
      stamp: stamp(String(count), count === 1 ? 'card' : 'cards'),
      body: heading(title) + para(lead) + signed('Ahmed') + button(label, url) + small(safe),
      footer: notYou,
    }),
    text: [title, '', lead, '', `${label}: ${url}`, '', safe, '', notYou].join('\n'),
  };
};

// To me: someone left feedback
export const feedbackMail = ({ rating, text, audioUrl }: { rating: number; text: string; audioUrl: string }) => {
  const title = rating ? `${rating} out of 5` : audioUrl && !text ? 'Someone left a voice note' : 'Someone left a comment';
  return {
    subject: rating ? `New feedback: ${rating} out of 5` : 'New portfolio feedback',
    html: layout({
      preview: text ? oneLine(text).slice(0, 120) : audioUrl ? 'There is a voice note to listen to.' : 'A rating with no comment.',
      address: ['To', 'Karachi'],
      stamp: stamp(rating ? String(rating) : audioUrl ? '&#9835;' : '&ldquo;', rating ? 'out of 5' : 'feedback'),
      body: (rating ? stars(rating) : heading(`${title}.`))
        + (text ? said(text) : rating && !audioUrl ? para('They left a rating and no comment.') : '')
        + (audioUrl ? button('Listen to the voice note', audioUrl) : ''),
      footer: 'Sent by your portfolio when a visitor leaves feedback.',
    }),
    text: [title, '', text || 'No written comment.', ...(audioUrl ? ['', `Voice note: ${audioUrl}`] : [])].join('\n'),
  };
};
