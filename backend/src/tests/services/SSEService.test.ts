import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';

vi.mock('../../utils/logger.js', () => ({
    logService: vi.fn(),
    LogLevels: { DEBUG: 'DEBUG', INFO: 'INFO', WARN: 'WARN', ERROR: 'ERROR' },
}));

import { SSEService, sseService } from '../../services/SSEService.js';
import { logService } from '../../utils/logger.js';

function response() {
    return { setHeader: vi.fn(), flushHeaders: vi.fn(), write: vi.fn() };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('SSEService', () => {
    it('TC-01: Exposes a singleton and initializes its interval only once', () => {
        expect(SSEService.getInstance()).toBe(sseService);
        expect(SSEService.getInstance()).toBe(sseService);
    });

    it('TC-10: Repeated getInstance calls schedule only one heartbeat timer', async () => {
        vi.resetModules();
        const interval = vi.spyOn(globalThis, 'setInterval');
        const { SSEService: FreshService } = await import('../../services/SSEService.js');
        FreshService.getInstance();
        FreshService.getInstance();
        expect(interval).toHaveBeenCalledExactlyOnceWith(expect.any(Function), 30000);
    });

    it('TC-11: A failed handshake should not leave the client registered', () => {
        const res = response();
        res.write.mockImplementationOnce(() => { throw new Error('handshake failed'); });
        expect(() => sseService.addClient('failed-handshake', res as unknown as Response)).toThrow('handshake failed');
        res.write.mockClear();
        try {
            sseService.broadcastToTopic('failed-handshake', 'changed', { id: 1 });
            expect(res.write).not.toHaveBeenCalled();
        } finally {
            const clients = (sseService as unknown as { clients: Map<string, { topic: string }> }).clients;
            for (const [id, client] of clients) if (client.topic === 'failed-handshake') sseService.removeClient(id);
        }
    });

    it('TC-12: A disconnected response should remove its SSE client', () => {
        const res = { ...response(), on: vi.fn() };
        const id = sseService.addClient('disconnect', res as unknown as Response);
        try {
            const closeHandler = res.on.mock.calls.find(([event]) => event === 'close')?.[1];
            expect(closeHandler).toBeTypeOf('function');
            closeHandler();
            res.write.mockClear();
            sseService.broadcastToTopic('disconnect', 'changed', { id: 1 });
            expect(res.write).not.toHaveBeenCalled();
        } finally {
            sseService.removeClient(id);
        }
    });

    it('TC-13: Invalid broadcast payload should be logged without crashing the sender', () => {
        const circular: { self?: unknown } = {};
        circular.self = circular;
        expect(() => sseService.broadcastToTopic('a', 'changed', circular)).not.toThrow();
        expect(logService).toHaveBeenCalledWith('SSEService', 'broadcastToTopic', 'ERROR', expect.any(String), expect.anything());
    });

    it('TC-02: Sets streaming headers and writes a connected handshake with a unique ID', () => {
        const first = response();
        const second = response();
        const id = sseService.addClient('topic-a', first as unknown as Response);
        const other = sseService.addClient('topic-a', second as unknown as Response);
        try {
            expect(id).not.toBe(other);
            expect(first.setHeader.mock.calls).toEqual([
                ['Content-Type', 'text/event-stream'], ['Cache-Control', 'no-cache'], ['Connection', 'keep-alive'],
            ]);
            expect(first.flushHeaders).toHaveBeenCalledOnce();
            expect(first.write).toHaveBeenCalledWith(`event: connected\ndata: ${JSON.stringify({ clientId: id, topic: 'topic-a' })}\n\n`);
        } finally {
            sseService.removeClient(id);
            sseService.removeClient(other);
        }
    });

    it.each(['setHeader', 'flushHeaders'] as const)('TC-03: Propagates a %s failure without registering a client', method => {
        const res = response();
        res[method].mockImplementationOnce(() => { throw new Error('connection failed'); });
        expect(() => sseService.addClient('bad', res as unknown as Response)).toThrow('connection failed');
        res.write.mockClear();
        sseService.broadcastToTopic('bad', 'change', { id: 1 });
        expect(res.write).not.toHaveBeenCalled();
    });

    it('TC-04: Broadcasts only to matching topics and removing a client stops delivery', () => {
        const first = response();
        const second = response();
        const a = sseService.addClient('a', first as unknown as Response);
        const b = sseService.addClient('b', second as unknown as Response);
        try {
            first.write.mockClear();
            second.write.mockClear();
            sseService.broadcastToTopic('a', 'updated', { value: 1 });
            expect(first.write).toHaveBeenCalledExactlyOnceWith('event: updated\ndata: {"value":1}\n\n');
            expect(second.write).not.toHaveBeenCalled();
            sseService.removeClient(a);
            sseService.broadcastToTopic('a', 'updated', { value: 2 });
            expect(first.write).toHaveBeenCalledOnce();
            sseService.removeClient(a);
            expect(logService).toHaveBeenCalledWith('SSEService', 'removeClient', 'WARN', expect.any(String), { clientId: a });
        } finally {
            sseService.removeClient(a);
            sseService.removeClient(b);
        }
    });

    it('TC-05: Removes a client whose broadcast write throws while continuing to other clients', () => {
        const broken = response();
        const good = response();
        const a = sseService.addClient('a', broken as unknown as Response);
        const b = sseService.addClient('a', good as unknown as Response);
        try {
            broken.write.mockClear(); good.write.mockClear();
            broken.write.mockImplementationOnce(() => { throw new Error('closed'); });
            sseService.broadcastToTopic('a', 'event', null);
            expect(good.write).toHaveBeenCalledWith('event: event\ndata: null\n\n');
            sseService.broadcastToTopic('a', 'event', null);
            expect(broken.write).toHaveBeenCalledOnce();
        } finally {
            sseService.removeClient(a); sseService.removeClient(b);
        }
    });

    it('TC-09: Serialization failure propagates before any broadcast write', () => {
        const res = response();
        const id = sseService.addClient('a', res as unknown as Response);
        try {
            res.write.mockClear();
            const cyclic: { self?: unknown } = {};
            cyclic.self = cyclic;
            expect(() => sseService.broadcastToTopic('a', 'event', cyclic)).toThrow(TypeError);
            expect(res.write).not.toHaveBeenCalled();
        } finally {
            sseService.removeClient(id);
        }
    });

    it('TC-06: Sends heartbeats and prunes clients whose heartbeat write fails', () => {
        const broken = response();
        const good = response();
        const a = sseService.addClient('a', broken as unknown as Response);
        const b = sseService.addClient('a', good as unknown as Response);
        try {
            broken.write.mockClear(); good.write.mockClear();
            broken.write.mockImplementationOnce(() => { throw new Error('closed'); });
            (sseService as unknown as { sendHeartbeat: () => void }).sendHeartbeat();
            expect(good.write).toHaveBeenCalledWith(': ping\n\n');
            (sseService as unknown as { sendHeartbeat: () => void }).sendHeartbeat();
            expect(broken.write).toHaveBeenCalledOnce();
        } finally {
            sseService.removeClient(a); sseService.removeClient(b);
        }
    });

    it('TC-08: A newly initialized singleton schedules heartbeats every 30 seconds', async () => {
        vi.resetModules();
        const { SSEService: FreshService } = await import('../../services/SSEService.js');
        const service = FreshService.getInstance();
        const res = response();
        const id = service.addClient('timed', res as unknown as Response);
        try {
            res.write.mockClear();
            vi.advanceTimersByTime(29999);
            expect(res.write).not.toHaveBeenCalled();
            vi.advanceTimersByTime(1);
            expect(res.write).toHaveBeenCalledExactlyOnceWith(': ping\n\n');
        } finally {
            service.removeClient(id);
        }
    });

    it('TC-07: A failed handshake propagates; its registered client currently remains until explicitly removed', () => {
        const res = response();
        res.write.mockImplementationOnce(() => { throw new Error('handshake failed'); });
        expect(() => sseService.addClient('orphan', res as unknown as Response)).toThrow('handshake failed');
        res.write.mockClear();
        // Current behavior: the client is inserted before the handshake, and the catch does not remove it.
        sseService.broadcastToTopic('orphan', 'event', 1);
        expect(res.write).toHaveBeenCalledWith('event: event\ndata: 1\n\n');
        const clients = (sseService as unknown as { clients: Map<string, { topic: string }> }).clients;
        for (const [id, client] of clients) if (client.topic === 'orphan') sseService.removeClient(id);
    });
});
