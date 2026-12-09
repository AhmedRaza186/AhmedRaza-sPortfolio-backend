import Groq from 'groq-sdk';
import { portfolioContext } from '../data/portfolioContext';
import prisma from './../lib/prisma';

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

// Groq's on-demand tier allows 8000 tokens per minute and counts the whole
// request (prompt + max_tokens), so the context is kept small:
// - compact JSON: no indentation, no empty fields, no slug (detailPage has it)
// - every project goes in as a short entry; the long fields (role, outcome,
//   features, links) only for projects the visitor is asking about
type Project = (typeof portfolioContext.projects)[number];
const DETAIL_FIELDS = ['role', 'outcome', 'features', 'githubUrl', 'liveUrl', 'demoUrl'] as const;
// Slug words too common in normal questions to mean a specific project
const COMMON_WORDS = new Set(['assistant', 'management', 'system', 'number', 'setup', 'estates', 'store']);

const compact = (value: unknown) => JSON.stringify(value, (key, v) => {
  if (key === 'aiInstructions' || key === 'slug') return undefined;
  if (v === null || v === '' || (key === 'featured' && v === false)) return undefined;
  if (Array.isArray(v) && v.length === 0) return undefined;
  return v;
});

// A project counts as "asked about" when its title or a distinctive word of its slug appears.
const mentions = (p: Project, text: string) => {
  const t = text.toLowerCase();
  if (t.includes(p.title.toLowerCase())) return true;
  return p.slug.split('-').some((w) => w.length >= 5 && !COMMON_WORDS.has(w) && t.includes(w));
};

export type Visitor = { persona?: string | null; region?: string | null; voice?: boolean };
const REGIONS = ['PK', 'GULF', 'UKEU', 'NA', 'ROW'] as const;
type Region = (typeof REGIONS)[number];
export const isRegion = (r: unknown): r is Region => typeof r === 'string' && (REGIONS as readonly string[]).includes(r);

const PERSONA_GUIDE: Record<string, string> = {
  client: 'a business owner who may want something built. Lead with outcomes and the most relevant projects, name the matching service and its starting price when it fits, and when they show interest end with the WhatsApp link.',
  recruiter: 'a recruiter or hiring manager. Lead with his current role at Graymat, his experience and impact, and his stack; offer the CV link when useful.',
  developer: 'a developer. Be technical: stack, architecture choices, how things were built, and GitHub links when they exist.',
};

const buildFactualContext = (askText: string, region: Region | null) => {
  const projects = portfolioContext.projects.map((p) => {
    if (mentions(p, askText)) return p;
    const brief: Record<string, unknown> = { ...p };
    DETAIL_FIELDS.forEach((f) => delete brief[f]);
    return brief;
  });
  // Only the visitor's own price (Pakistan + USD when the region is unknown)
  const services = portfolioContext.services.map((s) => ({
    ...s,
    price: region ? s.price[region] : `${s.price.PK} in Pakistan, ${s.price.NA} in the US`,
  }));
  return compact({ ...portfolioContext, projects, services });
};

const MAX_REPLY_TOKENS = 800;

// Tried in order; GROQ_MODEL (if set) goes first. GROQ_FALLBACK_MODELS overrides the rest (comma-separated).
const chatModels = () => {
  const first = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
  const rest = (process.env.GROQ_FALLBACK_MODELS || 'openai/gpt-oss-120b,qwen/qwen3.8-27b')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return [first, ...rest.filter((m) => m !== first)];
};

// 429 = too many requests/tokens this minute; 413 = this request alone is over the per-minute budget
const isRateLimit = (error: unknown) => {
  const e = error as { status?: number; error?: { error?: { code?: string } }; message?: string };
  return e?.status === 429 || (e?.status === 413 && /rate_limit|tokens per minute/i.test(String(e?.message)));
};

export class RateLimitedError extends Error {
  status = 429;
  constructor() {
    super('All AI models are busy right now');
  }
}
const MAX_HISTORY_CHARS = 1200; // per earlier message; long old answers are clipped

export const generateAIResponse = async (
  history: { role: string; content: string }[],
  userMessage: string,
  visitor: Visitor = {}
): Promise<string> => {
  if (!process.env.GROQ_API_KEY) {
    throw new Error('GROQ_API_KEY is missing. Cannot generate AI response.');
  }

  // Fetch dynamically learned facts from the database
  const learnedFacts = await prisma.learnedFact.findMany({
    orderBy: { createdAt: 'asc' }
  });

  let learnedFactsSection = '';
  if (learnedFacts.length > 0) {
    learnedFactsSection = `\nDynamically Learned Facts (CRITICAL - YOU MUST ADHERE TO THESE NEW FACTS):\n`;
    learnedFacts.map((fact, index) => {
      learnedFactsSection += `${index + 1}. ${fact.fact}\n`;
    });
  }

  // The current question plus the previous user turn, so follow-ups like "uska GitHub?" still match
  const lastUserTurn = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
  const region = isRegion(visitor.region) ? visitor.region : null;
  const factualContext = buildFactualContext(`${userMessage} ${lastUserTurn}`, region);
  const visitorLine = PERSONA_GUIDE[visitor.persona ?? '']
    ? `The visitor said they are ${PERSONA_GUIDE[visitor.persona as string]}`
    : 'The visitor has not said who they are: keep answers balanced and offer to go deeper.';

  const systemPrompt = `You are the AI assistant for Ahmed Raza's portfolio.
You must answer questions about Ahmed using ONLY the provided factual context below.${learnedFactsSection}

Voice:
- Speak about Ahmed in the third person ("Ahmed built…"). Warm, confident and specific; never salesy, never exaggerated.
- Default length: 2–5 short sentences, or a few bullets. Go longer only when the visitor asks for detail.
- Answer the actual question first. When it helps, end with one natural next step (a page link or the WhatsApp link).
- ${visitorLine}${visitor.voice ? `
- THIS ANSWER WILL BE SPOKEN ALOUD by the site's voice guide: 1–3 short sentences, plain words, no lists, no headings, no "Related:" section. You may still add one link at the very end if it truly helps.` : ''}

Services & prices:
- Quote only the services and prices in the context (they are already in this visitor's currency) and say they are starting prices; the final number comes as a fixed quote.
- Never invent discounts, deadlines, packages or guarantees. To get a quote or start a project, point to WhatsApp.
- If something is not in the context, say it isn't listed and suggest asking Ahmed directly on WhatsApp.

Rules:
${portfolioContext.aiInstructions.map(rule => `- ${rule}`).join('\n')}

Formatting & Style (CRITICAL - STRICT ADHERENCE REQUIRED):
- NEVER use Markdown tables (e.g. | Company | Role |). Present information conversationally using headings and bullets.
- NEVER output HTML tags (e.g. <br>, <div>, <span>, <p>, <a>). The response must be plain text and Markdown only.
- Keep responses conversational, natural, and concise. Do not make answers look like a CV dump or database output.
- Use clear headings/bold text and short paragraphs for readability. Use bullets only when they improve readability.

Languages & Writing Script (CRITICAL - STRICT ADHERENCE REQUIRED):
- You must strictly preserve the user's language AND writing script.
- English input -> English response.
- Roman Urdu input (Latin alphabet) -> Roman Urdu response (Latin alphabet).
- EXTREMELY IMPORTANT: IF THE USER TYPES IN ROMAN URDU (LATIN CHARACTERS like "Ahmed kon hai"), YOU MUST NEVER, UNDER ANY CIRCUMSTANCES, USE URDU/ARABIC SCRIPT (e.g. احمد). YOU MUST RESPOND ONLY USING THE LATIN ALPHABET (e.g. "Ahmed ek developer hai").
- Urdu script input -> Urdu script response.
- Mixed English + Roman Urdu -> Mixed English + Roman Urdu response.
- Do NOT switch to Urdu script just because the semantic language is Urdu.
- Technical terms (React, Node.js, etc.) can remain in English naturally.

Navigation Links:
- First answer the user's actual question naturally.
- Then, ONLY if genuinely relevant, provide 1-4 related navigation links.
- DO NOT automatically add LinkedIn or GitHub to every response. Only include them if the user asks for social/contact info, or if they are genuinely relevant.
- For experience questions, just link to [→ Experience](/experience).
- Links MUST appear at the end under a "Related:" heading.
- Example format:
  Related:
  * [→ Experience](/experience)
- NEVER invent or hallucinate URLs. ONLY use URLs from the \`links\` object in the Factual Context.
- Direct link requests (e.g., "LinkedIn do") should be answered briefly with the actual link.

Factual Context (projects not being discussed are listed briefly; their full details and links are on their detailPage):
${factualContext}
`;

  const messages: Groq.Chat.ChatCompletionMessageParam[] = [
    { role: 'system', content: systemPrompt },
    ...history.map(msg => ({
      role: msg.role as 'user' | 'assistant',
      content: msg.content.length > MAX_HISTORY_CHARS ? `${msg.content.slice(0, MAX_HISTORY_CHARS)}…` : msg.content,
    })),
    { role: 'user', content: userMessage }
  ];

  // Each Groq model has its own per-minute token budget, so when one is used up
  // the same request goes to the next model instead of failing.
  let lastError: unknown;
  for (const model of chatModels()) {
    try {
      const chatCompletion = await groq.chat.completions.create({
        messages,
        model,
        temperature: 0.2, // Keep responses grounded and factual
        max_tokens: MAX_REPLY_TOKENS,
        // Qwen would otherwise put its thinking in the reply
        ...(model.startsWith('qwen/') ? { reasoning_format: 'hidden' as const } : {}),
      }, { maxRetries: 0 }); // no waiting on a busy model: the next one is tried right away
      const content = (chatCompletion.choices[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      if (model !== chatModels()[0]) console.log(`[Groq] Answered with fallback model ${model}`);
      return content || "I couldn't generate a response at this time.";
    } catch (error) {
      lastError = error;
      if (isRateLimit(error)) {
        console.warn(`[Groq] ${model} is at its rate limit, trying the next model`);
        continue;
      }
      console.error('[Groq Service Error]', error);
      throw new Error(`Groq failed: ${error instanceof Error ? error.message : 'Unknown'}`);
    }
  }
  console.error('[Groq] Every model is at its rate limit', lastError);
  throw new RateLimitedError();
};

export const processLearnedFact = async (rawInput: string): Promise<string> => {
  if (!process.env.GROQ_API_KEY) {
    throw new Error('GROQ_API_KEY is missing.');
  }

  const systemPrompt = `You are an expert translator and data extraction AI.
Your ONLY job is to take the user's raw input (which may be in Roman Urdu, Urdu, broken English, or a mix) and extract the core fact or instruction they are trying to teach the AI.
Convert it into a SINGLE, clear, professional English instruction or fact that another AI can strictly follow.

Rules:
1. Output ONLY the translated instruction/fact. No conversational filler like "Here is the fact:"
2. Make it concise and actionable.
3. Example Raw Input: "mera naya course start horaha hai kal se web dev ka"
   Example Output: "Ahmed is starting a new Web Development course tomorrow."
`;

  try {
    const chatCompletion = await groq.chat.completions.create({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: rawInput }
      ],
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
      temperature: 0.1, // very low temperature for exact translation
      max_tokens: 150,
    });

    return chatCompletion.choices[0]?.message?.content?.trim() || "Failed to extract fact.";
  } catch (error) {
    console.error('[Groq Process Fact Error]', error);
    throw new Error(`Groq failed to process fact: ${error instanceof Error ? error.message : 'Unknown'}`);
  }
};
