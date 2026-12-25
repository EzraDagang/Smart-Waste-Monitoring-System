// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { fetchEventSource } from '@microsoft/fetch-event-source';
import { expect, it, vi } from 'vitest';
import { useRealtimeCache } from '../hooks/useRealtimeCache';

vi.mock('@microsoft/fetch-event-source', () => ({
    fetchEventSource: vi.fn().mockResolvedValue(undefined),
}));

it('updates every mounted consumer of the same cache on an SSE event', async () => {
    const point = { id: '1', fillLevel: 40, isActive: true };
    const config = {
        queryKey: ['test-pickup'],
        fetcher: vi.fn().mockResolvedValue([point]),
        streamUrl: '/collection-points/stream',
        eventName: 'collection_point_updated',
        getAccessToken: async () => 'test-token',
        includeRow: (row: typeof point) => row.isActive,
    };
    const first = renderHook(() => useRealtimeCache(config));
    const second = renderHook(() => useRealtimeCache(config));
    await waitFor(() => expect(second.result.current.data).toEqual([point]));

    expect(config.fetcher).toHaveBeenCalledTimes(1);
    expect(fetchEventSource).toHaveBeenCalledTimes(1);
    const stream = vi.mocked(fetchEventSource).mock.calls[0][1];
    const send = (updated: typeof point) => act(() => stream?.onmessage?.({
        id: '',
        event: config.eventName,
        data: JSON.stringify({ eventType: 'UPDATE', new: updated, old: null }),
    }));

    const full = { ...point, fillLevel: 100 };
    send(full);
    expect(first.result.current.data).toEqual([full]);
    expect(second.result.current.data).toEqual([full]);

    first.unmount();
    send({ ...full, isActive: false });
    expect(second.result.current.data).toEqual([]);
    second.unmount();
    expect(stream?.signal?.aborted).toBe(true);
});
