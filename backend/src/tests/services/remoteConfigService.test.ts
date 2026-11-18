import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFIG_KEYS, remoteConfigService } from '../../services/remoteConfigService.js';
import { supabaseClient } from '../../config/databaseConnection.js';
import { logService } from '../../utils/logger.js';

vi.mock('../../config/databaseConnection.js', () => ({ supabaseClient: { from: vi.fn(), channel: vi.fn() } }));
vi.mock('../../utils/logger.js', () => ({
    logService: vi.fn(), LogLevels: { DEBUG: 'DEBUG', INFO: 'INFO', WARN: 'WARN', ERROR: 'ERROR' },
}));

const key = CONFIG_KEYS.LOG_LEVEL;
const failure = new Error('config unavailable');
let onChange: (payload: any) => void;
let onStatus: (status: string, error?: Error) => void;
const channel = { on: vi.fn(), subscribe: vi.fn() };
const query = { select: vi.fn(), in: vi.fn() };

beforeEach(() => {
    vi.resetAllMocks();
    // The service is a singleton: clear its cached state between independent unit cases.
    (remoteConfigService as any).cache.clear();
    (remoteConfigService as any).subscriptions.clear();
    channel.on.mockImplementation((_event, _options, callback) => { onChange = callback; return channel; });
    channel.subscribe.mockImplementation(callback => { onStatus = callback; return channel; });
    vi.mocked(supabaseClient.channel).mockReturnValue(channel as never);
    query.select.mockReturnValue(query);
    vi.mocked(supabaseClient.from).mockReturnValue(query as never);
});

function load(result: unknown) { query.in.mockResolvedValueOnce(result); }

describe('RemoteConfigService', () => {
    it('TC-01: Loads known keys once, parses JSON objects/arrays, and registers a filtered subscription', async () => {
        load({ data: [{ config_key: key, config_value: '  {"level":"DEBUG"}  ' }], error: null });
        await remoteConfigService.init();
        expect(supabaseClient.from).toHaveBeenCalledWith('config');
        expect(query.select).toHaveBeenCalledWith('config_key, config_value');
        expect(query.in).toHaveBeenCalledWith('config_key', [key]);
        expect(remoteConfigService.get(key, 'fallback')).toEqual({ level: 'DEBUG' });
        expect(supabaseClient.channel).toHaveBeenCalledWith(`config-${key}`);
        expect(channel.on).toHaveBeenCalledWith('postgres_changes', {
            event: '*', schema: 'public', table: 'config', filter: `config_key=eq.${key}`,
        }, expect.any(Function));
        onStatus('SUBSCRIBED');
        expect(logService).toHaveBeenCalledWith('RemoteConfigService', 'subscribeToKey', 'DEBUG', expect.stringContaining('Subscribed'));
    });

    it.each([
        ['[1,2]', [1, 2]], ['INFO', 'INFO'], ['42', '42'], [null, null], [false, false],
    ])('TC-02: Preserves or parses config value %j', async (raw, expected) => {
        load({ data: [{ config_key: key, config_value: raw }], error: null });
        await remoteConfigService.init();
        expect(remoteConfigService.get(key, 'fallback')).toEqual(expected);
    });

    it('TC-03: Malformed JSON remains unchanged and emits a warning', async () => {
        load({ data: [{ config_key: key, config_value: '{broken' }], error: null });
        await remoteConfigService.init();
        expect(remoteConfigService.get(key, 'fallback')).toBe('{broken');
        expect(logService).toHaveBeenCalledWith('RemoteConfigService', 'parseConfigValue', 'WARN', expect.any(String), expect.anything());
    });

    it.each([{ data: null, error: null }, { data: null, error: failure }])('TC-04: Missing/failed initial load retains fallback but subscribes (%j)', async result => {
        load(result);
        await remoteConfigService.init();
        expect(remoteConfigService.get(key, 'fallback')).toBe('fallback');
        expect(channel.subscribe).toHaveBeenCalledOnce();
    });

    it('TC-05: Initial query rejection propagates before subscription', async () => {
        query.in.mockRejectedValueOnce(failure);
        await expect(remoteConfigService.init()).rejects.toBe(failure);
        expect(supabaseClient.channel).not.toHaveBeenCalled();
    });

    it('TC-06: INSERT/UPDATE changes cached value; DELETE removes it; incomplete events are ignored', async () => {
        load({ data: [], error: null });
        await remoteConfigService.init();
        onChange({ eventType: 'INSERT', new: { config_value: '["WARN"]' } });
        expect(remoteConfigService.get(key, 'fallback')).toEqual(['WARN']);
        onChange({ eventType: 'UPDATE', new: { config_value: 'DEBUG' } });
        expect(remoteConfigService.get(key, 'fallback')).toBe('DEBUG');
        onChange({ eventType: 'UPDATE', new: {} });
        expect(remoteConfigService.get(key, 'fallback')).toBe('DEBUG');
        onChange({ eventType: 'DELETE', new: null });
        expect(remoteConfigService.get(key, 'fallback')).toBe('fallback');
    });

    it('TC-07: Repeated subscriptions for a key are ignored', () => {
        remoteConfigService.subscribeToKey(key);
        remoteConfigService.subscribeToKey(key);
        expect(supabaseClient.channel).toHaveBeenCalledOnce();
    });

    it.each(['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'])('TC-08: Subscription status %s with error is logged', status => {
        remoteConfigService.subscribeToKey(key);
        onStatus(status, failure);
        expect(logService).toHaveBeenCalledWith('RemoteConfigService', 'subscribeToKey', 'ERROR', expect.any(String), failure.message);
    });

    it('TC-09: An unrecognized status without error produces no additional status log', () => {
        remoteConfigService.subscribeToKey(key);
        onStatus('CONNECTING');
        expect(logService).not.toHaveBeenCalled();
    });

    it('TC-10: Repeated init reloads values but reuses the existing channel', async () => {
        load({ data: [{ config_key: key, config_value: 'INFO' }], error: null });
        await remoteConfigService.init();
        load({ data: [{ config_key: key, config_value: 'ERROR' }], error: null });
        await remoteConfigService.init();
        expect(remoteConfigService.get(key, 'fallback')).toBe('ERROR');
        expect(supabaseClient.channel).toHaveBeenCalledOnce();
    });

    it.each(['channel', 'on', 'subscribe'] as const)('TC-11: %s setup failure is logged and the key can be retried', async stage => {
        load({ data: [], error: null });
        if (stage === 'channel') vi.mocked(supabaseClient.channel).mockImplementationOnce(() => { throw failure; });
        else channel[stage].mockImplementationOnce(() => { throw failure; });
        await expect(remoteConfigService.init()).resolves.toBeUndefined();
        expect(logService).toHaveBeenCalledWith('RemoteConfigService', 'subscribeToKey', 'ERROR', expect.any(String), failure.message);
        remoteConfigService.subscribeToKey(key);
        expect(supabaseClient.channel).toHaveBeenCalledTimes(2);
    });

    it('TC-12: An event for a different config key should not overwrite the subscribed key', async () => {
        load({ data: [{ config_key: key, config_value: 'INFO' }], error: null });
        await remoteConfigService.init();
        onChange({ eventType: 'UPDATE', new: { config_key: 'other_key', config_value: 'DEBUG' } });
        expect(remoteConfigService.get(key, 'fallback')).toBe('INFO');
        onChange({ eventType: 'DELETE', old: { config_key: 'other_key' } });
        expect(remoteConfigService.get(key, 'fallback')).toBe('INFO');
    });

    it('TC-13: Malformed realtime events should be ignored without throwing', async () => {
        load({ data: [{ config_key: key, config_value: 'INFO' }], error: null });
        await remoteConfigService.init();
        expect(() => onChange(null)).not.toThrow();
        expect(() => onChange(undefined)).not.toThrow();
        expect(remoteConfigService.get(key, 'fallback')).toBe('INFO');
    });

    it('TC-14: Channel failure without an error object should still log a subscription failure', () => {
        remoteConfigService.subscribeToKey(key);
        onStatus('CHANNEL_ERROR');
        expect(logService).toHaveBeenCalledWith('RemoteConfigService', 'subscribeToKey', 'ERROR', expect.any(String), 'CHANNEL_ERROR');
    });
});
