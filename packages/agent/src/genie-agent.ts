import { prisma, type Prisma } from '@twiggy/database';
import type { ToolTraceItem } from '@twiggy/shared';
import { runFallbackAgent, type AgentCard, type AgentTurnResult } from './fallback-agent.js';
import { runGeminiAgent } from './gemini-agent.js';
import type { ConversationConstraints } from './nlu.js';

export type SseEventPayload =
  | { type: 'meta'; conversationId: string; mode: string; model: string; title: string }
  | { type: 'tool_start'; trace: ToolTraceItem }
  | { type: 'tool_end'; trace: ToolTraceItem }
  | { type: 'token'; delta: string }
  | { type: 'cards'; cards: AgentCard[] }
  | {
      type: 'done';
      conversationId: string;
      messageId: string;
      mode: string;
      model: string;
      estimatedCostUsd: number;
      blockedInjection: boolean;
      toolCount: number;
    }
  | { type: 'error'; message: string };

export async function runGenieTurn(params: {
  userId: string;
  message: string;
  conversationId?: string;
  source?: 'text' | 'voice';
  onStream?: (event: SseEventPayload) => void;
  forceFallback?: boolean;
}): Promise<AgentTurnResult & { conversationId: string; messageId: string; traces: ToolTraceItem[] }> {
  const { userId, message, source = 'text', onStream, forceFallback = false } = params;

  let conversation = params.conversationId
    ? await prisma.conversation.findFirst({
        where: { id: params.conversationId, userId },
        include: { messages: { orderBy: { createdAt: 'asc' }, take: 20 } },
      })
    : null;

  if (!conversation) {
    const title = message.trim().slice(0, 48) + (message.trim().length > 48 ? '…' : '');
    conversation = await prisma.conversation.create({
      data: {
        userId,
        title: title || 'New Genie Chat',
        constraints: {},
      },
      include: { messages: true },
    });
  }

  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      role: 'user',
      content: message,
      language: source === 'voice' ? 'voice' : undefined,
    },
  });

  const prevConstraints = (conversation.constraints ?? {}) as ConversationConstraints;
  const traces: ToolTraceItem[] = [];
  let traceCounter = 0;

  const onEvent = (evt: {
    type: 'tool_start' | 'tool_end';
    toolName: string;
    inputSummary?: Record<string, unknown>;
    outputSummary?: Record<string, unknown>;
    status?: 'running' | 'success' | 'error';
    errorMessage?: string;
    durationMs?: number;
  }) => {
    if (evt.type === 'tool_start') {
      traceCounter += 1;
      const item: ToolTraceItem = {
        id: `t-${traceCounter}-${evt.toolName}`,
        toolName: evt.toolName,
        status: 'running',
        inputSummary: evt.inputSummary ?? {},
      };
      traces.push(item);
      onStream?.({ type: 'tool_start', trace: item });
    } else {
      const existing = [...traces].reverse().find((t) => t.toolName === evt.toolName && t.status === 'running');
      const item: ToolTraceItem = existing ?? {
        id: `t-${++traceCounter}-${evt.toolName}`,
        toolName: evt.toolName,
        status: evt.status ?? 'success',
        inputSummary: evt.inputSummary ?? {},
      };
      item.status = evt.status ?? 'success';
      item.outputSummary = evt.outputSummary;
      item.errorMessage = evt.errorMessage;
      item.durationMs = evt.durationMs;
      if (!existing) traces.push(item);
      onStream?.({ type: 'tool_end', trace: item });
    }
  };

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  let result: AgentTurnResult;

  if (!forceFallback && apiKey && apiKey.length > 10) {
    try {
      result = await runGeminiAgent({
        apiKey,
        userId,
        conversationId: conversation.id,
        message,
        history: conversation.messages.map((m) => ({ role: m.role, content: m.content })),
        prevConstraints,
        onEvent,
      });
    } catch (err) {
      // Transparently fall back if Gemini quota/network fails while logging cleanly
      result = await runFallbackAgent({
        userId,
        conversationId: conversation.id,
        message,
        prevConstraints,
        onEvent,
      });
      result.reply = `${result.reply}\n\n_(Note: Gemini API unavailable right now; handled via deterministic guardrail fallback.)_`;
      void err;
    }
  } else {
    result = await runFallbackAgent({
      userId,
      conversationId: conversation.id,
      message,
      prevConstraints,
      onEvent,
    });
  }

  onStream?.({
    type: 'meta',
    conversationId: conversation.id,
    mode: result.mode,
    model: result.model,
    title: conversation.title,
  });

  if (result.cards.length > 0) {
    onStream?.({ type: 'cards', cards: result.cards });
  }

  // Stream response text in smooth chunks for SSE UX
  const words = result.reply.split(/(\s+)/);
  let buf = '';
  for (let i = 0; i < words.length; i += 1) {
    buf += words[i];
    if (buf.length >= 18 || i === words.length - 1) {
      onStream?.({ type: 'token', delta: buf });
      buf = '';
    }
  }

  const savedAssistant = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      role: 'assistant',
      content: result.reply,
      toolTraces: traces as unknown as Prisma.InputJsonValue,
      cards: result.cards as unknown as Prisma.InputJsonValue,
      language: result.language,
    },
  });

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      constraints: result.constraints as unknown as Prisma.InputJsonValue,
      updatedAt: new Date(),
    },
  });

  onStream?.({
    type: 'done',
    conversationId: conversation.id,
    messageId: savedAssistant.id,
    mode: result.mode,
    model: result.model,
    estimatedCostUsd: result.estimatedCostUsd,
    blockedInjection: result.blockedInjection,
    toolCount: result.toolResults.length,
  });

  return {
    ...result,
    conversationId: conversation.id,
    messageId: savedAssistant.id,
    traces,
  };
}
