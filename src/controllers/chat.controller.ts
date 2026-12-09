import { Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { generateAIResponse, isRegion, RateLimitedError } from '../services/groq.service';

const PERSONAS = ['client', 'recruiter', 'developer', 'explorer'];
import { notifyAIInteraction } from '../services/discord.service';

export const handleChatMessage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { sessionId, message } = req.body;

    console.log(`\n[Chat API] Received new chat request`);

    if (!message || typeof message !== 'string') {
      console.warn(`[Chat API] Invalid message format`);
      res.status(400).json({ success: false, error: 'Message must be a non-empty string' });
      return;
    }

    const trimmedMessage = message.trim();
    if (trimmedMessage.length === 0) {
      res.status(400).json({ success: false, error: 'Message cannot be empty' });
      return;
    }

    if (trimmedMessage.length > 2000) {
      console.warn(`[Chat API] Message exceeded length limit`);
      res.status(400).json({ success: false, error: 'Message exceeds maximum length of 2000 characters' });
      return;
    }

    if (sessionId !== undefined && sessionId !== null && (typeof sessionId !== 'string' || !/^[0-9a-f-]{36}$/i.test(sessionId))) {
      res.status(400).json({ success: false, error: 'Invalid sessionId' });
      return;
    }

    let currentSessionId = sessionId;
    console.log(`[Chat API] User prompt: "${trimmedMessage.substring(0, 50)}${trimmedMessage.length > 50 ? '...' : ''}"`);

    // Validate sessionId if provided
    if (currentSessionId) {
      const existingSession = await prisma.chatSession.findUnique({
        where: { id: currentSessionId },
      });
      if (!existingSession) {
        res.status(404).json({ success: false, error: 'Chat session not found' });
        return;
      }
    } else if (!currentSessionId) {
    // If no session ID provided, create a new session
      const newSession = await prisma.chatSession.create({
        data: {},
      });
      currentSessionId = newSession.id;
      console.log(`[Chat API] Created new session: ${currentSessionId}`);
    } else {
      console.log(`[Chat API] Using existing session: ${currentSessionId}`);
    }

    // Save user message to database
    const userMessageRecord = await prisma.chatMessage.create({
      data: {
        sessionId: currentSessionId,
        role: 'user',
        content: trimmedMessage,
      },
    });

    // Retrieve recent history (last 6 messages, excluding the one we just saved);
    // kept short so the request stays under Groq's per-minute token limit
    const recentMessages = await prisma.chatMessage.findMany({
      where: { sessionId: currentSessionId, id: { not: userMessageRecord.id } },
      orderBy: { createdAt: 'desc' },
      take: 6,
    });
    
    // Reverse to chronological order
    const history = recentMessages.reverse().map(msg => ({
      role: msg.role,
      content: msg.content
    }));

    console.log(`[Chat API] Querying Groq AI with ${history.length} previous messages...`);
    
    // Call Groq
    // Optional hints from the site: who the visitor said they are and their pricing region
    const { persona, region, channel } = req.body ?? {};
    const aiResponseContent = await generateAIResponse(history, trimmedMessage, {
      persona: typeof persona === 'string' && PERSONAS.includes(persona) ? persona : null,
      region: isRegion(region) ? region : null,
      voice: channel === 'voice',
    });
    
    console.log(`[Chat API] AI response generated successfully!`);

    // Save AI response to database
    const aiMessage = await prisma.chatMessage.create({
      data: {
        sessionId: currentSessionId,
        role: 'assistant',
        content: aiResponseContent,
      },
    });

    // Update the session's updatedAt timestamp
    await prisma.chatSession.update({
      where: { id: currentSessionId },
      data: { updatedAt: new Date() },
    });

    // Notify Discord in the background — never delay or fail the user's reply because of it
    notifyAIInteraction(trimmedMessage, aiResponseContent).catch(err =>
      console.error('[Chat API] Discord notification failed:', err)
    );

    res.status(200).json({
      success: true,
      sessionId: currentSessionId,
      message: aiMessage.content,
    });
  } catch (error: any) {
    console.error('\n[Chat API] ERROR during chat processing:');
    console.error(`[Chat API] Message: ${error.message}`);
    console.error(error);
    if (error instanceof RateLimitedError) {
      // The chat UI shows a "please wait a moment" message for 429
      res.setHeader('Retry-After', '60');
      res.status(429).json({ success: false, error: 'The assistant is busy right now. Please try again in a minute.' });
      return;
    }
    next(error);
  }
};
