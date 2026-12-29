import { and, asc, desc, eq, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { AnalyticalCall } from '../config/analyticalTools.js';
import { db } from '../config/databaseConnection.js';
import { aiConversations as conversations, aiMessages as messages } from '../db/schema.js';
import type { AssistantReply } from '../types/aiAssistant.js';
import { ApplicationError } from '../utils/applicationError.js';
import { requireStaff, type StaffSession } from './wasteAnalyticsService.js';

const summary = {
    id: conversations.id, title: conversations.title, turnCount: conversations.turnCount,
    createdAt: conversations.createdAt, updatedAt: conversations.updatedAt,
};

function owner(session: StaffSession) {
    requireStaff(session);
    return session.user!.id;
}

function owned(session: StaffSession, id: string) {
    return and(eq(conversations.id, id), eq(conversations.ownerId, owner(session)));
}

function missing(): never {
    // A different owner's ID and a nonexistent ID have identical responses.
    throw new ApplicationError('HISTORY_NOT_FOUND', 'Conversation or message not found.', 404);
}

export async function listConversations(session: StaffSession, offset: number, limit: number) {
    const rows = await db.select(summary).from(conversations).where(eq(conversations.ownerId, owner(session)))
        .orderBy(desc(conversations.updatedAt), desc(conversations.id)).limit(limit + 1).offset(offset);
    return { conversations: rows.slice(0, limit), nextOffset: rows.length > limit ? offset + limit : null };
}

export async function conversationHistory(session: StaffSession, id: string, beforeTurn: number | undefined, limit: number) {
    const [conversation] = await db.select(summary).from(conversations).where(owned(session, id));
    if (!conversation) return missing();
    // Page by whole turns, newest page first, chronological within each page.
    const end = Math.min(beforeTurn ?? Infinity, conversation.turnCount + 1);
    const rows = await db.select({ message: messages }).from(messages)
        .innerJoin(conversations, eq(conversations.id, messages.conversationId))
        .where(and(owned(session, id), lt(messages.turn, end)))
        .orderBy(desc(messages.turn), asc(messages.role)).limit(limit * 2);
    const ordered = rows.reverse().map(row => row.message);
    const first = ordered[0]?.turn;
    return { conversation, messages: ordered, nextBeforeTurn: first && first > 1 ? first : null };
}

export async function loadContext(session: StaffSession, id: string) {
    const [row] = await db.select({
        id: conversations.id, turnCount: conversations.turnCount, context: conversations.context,
    }).from(conversations).where(owned(session, id));
    return row ?? missing();
}

export async function loadRerun(session: StaffSession, id: string, messageId: string) {
    const prompts = alias(messages, 'prompts');
    const [row] = await db.select({ question: prompts.question, reply: messages.reply })
        .from(messages).innerJoin(conversations, eq(conversations.id, messages.conversationId))
        .innerJoin(prompts, and(eq(prompts.conversationId, messages.conversationId),
            eq(prompts.turn, messages.turn), eq(prompts.role, 'user')))
        .where(and(owned(session, id), eq(messages.id, messageId), eq(messages.role, 'assistant')));
    if (!row?.question || !row.reply) return missing();
    return { question: row.question, reply: row.reply };
}

export type ConversationState = Awaited<ReturnType<typeof loadContext>>;

export async function appendTurn(session: StaffSession, state: ConversationState | undefined,
    question: string, reply: AssistantReply, context: AnalyticalCall | null, rerunOf?: string) {
    const ownerId = owner(session);
    const turn = (state?.turnCount ?? 0) + 1;
    return db.transaction(async tx => {
        // No transaction stays open during interpretation. Reject a stale follow-up if
        // another server has already appended a turn using the same previous context.
        const [conversation] = state
            ? await tx.update(conversations).set({ turnCount: turn, context, updatedAt: sql`now()` })
                .where(and(owned(session, state.id), eq(conversations.turnCount, state.turnCount))).returning(summary)
            : await tx.insert(conversations).values({
                ownerId, title: Array.from(question.replace(/\s+/g, ' ')).slice(0, 100).join(''), turnCount: turn, context,
            }).returning(summary);
        if (!conversation) {
            throw new ApplicationError('HISTORY_CONFLICT', 'The conversation changed. Reopen it before trying again.', 409);
        }
        const conversationId = conversation.id;
        const inserted = await tx.insert(messages).values([
            { conversationId, turn, role: 'user', question },
            { conversationId, turn, role: 'assistant', reply, rerunOf: rerunOf ?? null },
        ]).returning({ id: messages.id, role: messages.role });
        const messageId = inserted.find(row => row.role === 'assistant')?.id;
        if (!messageId) throw new ApplicationError('HISTORY_FAILED', 'Could not save this response.', 500);
        return { conversationId, messageId, turn, rerunOf: rerunOf ?? null };
    });
}
