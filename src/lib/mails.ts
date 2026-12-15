import { button, cardPoster, heading, layout, numberedPosters, para, quote, rows, small } from './mailLayout';

// Every email the backend sends, as { subject, html, text }

type Card = { name: string; github: string | null; linkedin?: string | null; instagram?: string | null; photoUrl: string | null; total?: number | null };
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const bare = (u: string) => u.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '');

// To me: a card is waiting
export const newCardMail = (card: Card, adminUrl: string) => {
  const links = ([['GitHub', card.github], ['LinkedIn', card.linkedin], ['Instagram', card.instagram]] as const).filter(([, u]) => u) as [string, string][];
  const list = [
    ...links.map(([label, url]) => ({ label, value: bare(url), url })),
    ...(card.total != null ? [{ label: 'Last year', value: `${card.total.toLocaleString('en-US')} GitHub contributions` }] : []),
  ];
  return {
    subject: `New poster waiting: ${oneLine(card.name).slice(0, 60)}`,
    html: layout({
      preview: `${card.name} wants a spot on the wall.`,
      wall: cardPoster(card.name, card.photoUrl),
      body: heading(`${card.name} wants a spot on the wall`)
        + para("It isn't public yet. Have a look at the photo and links, then approve it or delete it.")
        + (list.length ? rows(list) : para('They left no links.'))
        + button('Review this poster', adminUrl),
      footer: 'Sent by your portfolio when a developer asks to be on the wall.',
    }),
    text: [`${card.name} wants a spot on the wall.`, '', ...list.map((l) => `${l.label}: ${l.value}`), '', `Review it: ${adminUrl}`].join('\n'),
  };
};

// To a visitor with more than one card: pick the public one
export const pickCardMail = (count: number, url: string) => {
  const many = count > 1;
  const title = many ? `You have ${count} cards. One goes on the wall.` : 'Manage your card';
  const lead = many
    ? "You made more than one card on my portfolio with this email, and each person gets one poster. Pick the one you want people to see. You can remove the others."
    : 'Here is the link to your card on my portfolio. You can check its status or remove it.';
  const safe = "The link works for 24 hours. Anyone who has it can change your cards, so please don't forward it.";
  const notYou = "Didn't make a card on devahmedraza.com? Someone may have typed your email by mistake, and you can ignore this.";
  const label = many ? 'Pick my poster' : 'Open my card';
  return {
    subject: many ? 'Which card should go on the wall?' : 'Your card on the wall',
    html: layout({
      preview: many ? 'Pick the poster you want people to see.' : 'Check its status or remove it.',
      wall: numberedPosters(Math.min(3, Math.max(1, count))),
      body: heading(title) + para(lead) + button(label, url) + small(safe),
      footer: notYou,
    }),
    text: [title, '', lead, '', `${label}: ${url}`, '', safe, '', notYou].join('\n'),
  };
};

// To me: someone left feedback
export const feedbackMail = ({ rating, text, audioUrl }: { rating: number; text: string; audioUrl: string }) => {
  const stars = rating ? '★'.repeat(rating) + '☆'.repeat(5 - rating) : '';
  const title = rating ? `${rating} out of 5` : audioUrl && !text ? 'Someone left a voice note' : 'Someone left a comment';
  return {
    subject: rating ? `New feedback: ${rating} out of 5` : 'New portfolio feedback',
    html: layout({
      preview: text ? oneLine(text).slice(0, 120) : audioUrl ? 'There is a voice note to listen to.' : 'A rating with no comment.',
      wall: `<p style="margin:0;font-family:Arial,sans-serif;font-size:46px;line-height:54px;letter-spacing:4px;color:#f7d774;">${stars || '<span style="color:#f7f4ec;letter-spacing:-1px;font-weight:700;">Feedback</span>'}</p>`,
      body: heading(title)
        + (text ? quote(text) : para(audioUrl ? 'No written comment, just the recording.' : 'They left a rating and no comment.'))
        + (audioUrl ? button('Listen to the voice note', audioUrl) : ''),
      footer: 'Sent by your portfolio when a visitor leaves feedback.',
    }),
    text: [title, '', text || 'No written comment.', ...(audioUrl ? ['', `Voice note: ${audioUrl}`] : [])].join('\n'),
  };
};
