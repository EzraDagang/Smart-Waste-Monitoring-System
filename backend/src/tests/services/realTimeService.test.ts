import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RealtimeService } from '../../services/realtime/realTimeService.js';
import { realtimeSubscriptions } from '../../config/realtimeSubscriptions.js';
import { supabaseClient } from '../../config/databaseConnection.js';
import { sseService } from '../../services/realtime/SSEService.js';
import { logService } from '../../utils/logger.js';

vi.mock('../../config/databaseConnection.js', () => ({ supabaseClient: { channel: vi.fn() } }));
vi.mock('../../services/realtime/SSEService.js', () => ({ sseService: { broadcastToTopic: vi.fn() } }));
vi.mock('../../utils/logger.js', () => ({
    logService: vi.fn(), LogLevels: { DEBUG: 'DEBUG', INFO: 'INFO', WARN: 'WARN', ERROR: 'ERROR' },
}));

const channel = { on: vi.fn(), subscribe: vi.fn() };
const callbacks = new Map<string, { event: (payload: any) => void; status: (status: string, error?: Error) => void }>();
let service: RealtimeService;

beforeEach(() => {
    vi.resetAllMocks();
    service = new RealtimeService();
    callbacks.clear();
    let name = '';
    vi.mocked(supabaseClient.channel).mockImplementation((channelName: string) => { name = channelName; return channel as never; });
    channel.on.mockImplementation((_type, _options, event) => {
        callbacks.set(name, { event, status: () => {} }); return channel;
    });
    channel.subscribe.mockImplementation(status => {
        callbacks.get(name)!.status = status; return channel;
    });
});

describe('RealtimeService', () => {
    it('TC-01: Initializes each configured Supabase channel with its table and a wildcard event', () => {
        service.init();
        expect(supabaseClient.channel).toHaveBeenCalledTimes(realtimeSubscriptions.length);
        realtimeSubscriptions.forEach(sub => {
            expect(supabaseClient.channel).toHaveBeenCalledWith(sub.channelName);
            expect(channel.on).toHaveBeenCalledWith('postgres_changes', {
                event: '*', schema: 'public', table: sub.table,
            }, expect.any(Function));
        });
    });

    it('TC-02: Broadcasts a received payload to its configured topic and event name', () => {
        service.init();
        const sub = realtimeSubscriptions[0]!;
        const payload = { eventType: 'UPDATE', new: { id: 3 } };
        callbacks.get(sub.channelName)!.event(payload);
        expect(sseService.broadcastToTopic).toHaveBeenCalledExactlyOnceWith(
            sub.getTopic(payload), sub.eventName, sub.extractData(payload),
        );
    });

    it.each(['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'])('TC-03: Handles %s subscription status', status => {
        service.init();
        const name = realtimeSubscriptions[0]!.channelName;
        callbacks.get(name)!.status(status, new Error('failed'));
        const level = status === 'CHANNEL_ERROR' ? 'ERROR' : status === 'SUBSCRIBED' ? 'INFO' : 'WARN';
        expect(logService).toHaveBeenCalledWith('RealtimeService', 'init', level, expect.any(String), expect.objectContaining({ channelName: name }));
    });

    it('TC-04: Uses an unknown-error fallback when a channel fails without an error object', () => {
        service.init();
        callbacks.get(realtimeSubscriptions[0]!.channelName)!.status('CHANNEL_ERROR');
        expect(logService).toHaveBeenCalledWith('RealtimeService', 'init', 'ERROR', expect.any(String),
            expect.objectContaining({ error: 'Unknown channel error' }));
    });

    it.each(['getTopic', 'extractData', 'broadcast'])('TC-05: Contains %s callback failures without crashing', stage => {
        const sub = realtimeSubscriptions[0]!;
        const original = stage === 'getTopic' ? sub.getTopic : sub.extractData;
        if (stage !== 'broadcast') (sub as any)[stage] = () => { throw new Error('broken event'); };
        else vi.mocked(sseService.broadcastToTopic).mockImplementationOnce(() => { throw new Error('broken event'); });
        try {
            service.init();
            expect(() => callbacks.get(sub.channelName)!.event({ eventType: 'INSERT' })).not.toThrow();
            expect(logService).toHaveBeenCalledWith('RealtimeService', 'init', 'ERROR', expect.any(String),
                expect.objectContaining({ channelName: sub.channelName, error: 'broken event' }));
        } finally {
            if (stage !== 'broadcast') (sub as any)[stage] = original;
        }
    });

    it('TC-06: An empty subscription registry creates no channels', () => {
        const saved = [...realtimeSubscriptions];
        realtimeSubscriptions.splice(0);
        try {
            service.init();
            expect(supabaseClient.channel).not.toHaveBeenCalled();
        } finally {
            realtimeSubscriptions.push(...saved);
        }
    });

    it('TC-07: Repeated init should not attach duplicate database listeners', () => {
        service.init();
        service.init();
        expect(supabaseClient.channel).toHaveBeenCalledTimes(realtimeSubscriptions.length);
        expect(channel.on).toHaveBeenCalledTimes(realtimeSubscriptions.length);
    });

    it.each(['channel', 'on', 'subscribe'] as const)('TC-08: A synchronous %s setup failure should be contained and logged', stage => {
        if (stage === 'channel') vi.mocked(supabaseClient.channel).mockImplementationOnce(() => { throw new Error('setup failed'); });
        else channel[stage].mockImplementationOnce(() => { throw new Error('setup failed'); });
        expect(() => service.init()).not.toThrow();
        expect(logService).toHaveBeenCalledWith('RealtimeService', 'init', 'ERROR', expect.any(String),
            expect.objectContaining({ error: 'setup failed' }));
    });
});
