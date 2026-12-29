import { describe, expect, it, vi } from 'vitest';
import { uploadCsvChunks } from '../utils/uploadCsvChunks';

const rows = (count: number) => Array.from({ length: count }, (_, index) => ({
    line: index + 2,
    data: { note: String(index) },
}));

describe('CSV submission chunks', () => {
    it.each([1000, 1001])('sends %i rows in order with one batch ID', async count => {
        const sent = vi.fn(async (_records: Record<string, unknown>[]) => {});
        const progress = vi.fn();
        await uploadCsvChunks(rows(count), 'batch', sent, progress);
        expect(sent).toHaveBeenCalledTimes(Math.ceil(count / 100));
        const groups = sent.mock.calls.map(([records]) => records);
        expect(groups.every(group => group.length <= 100)).toBe(true);
        expect(groups.flat()).toEqual(rows(count).map(row => ({
            ...row.data, batch_id: 'batch', data_resource: 'Batch Upload',
        })));
        expect(progress).toHaveBeenLastCalledWith(count);
    });

    it('counts UTF-8 bytes in the serialized request', async () => {
        const wide = rows(3).map(row => ({ ...row, data: { note: '界'.repeat(16000) } }));
        const send = vi.fn(async () => {});
        await uploadCsvChunks(wide, 'batch', send, vi.fn());
        expect(send).toHaveBeenCalledTimes(3);
    });

    it('checks even the last row for oversize before sending anything', async () => {
        const send = vi.fn();
        const input = [...rows(101), { line: 130, data: { note: 'x'.repeat(90 * 1024) } }];
        await expect(uploadCsvChunks(input, 'batch', send, vi.fn())).rejects.toThrow(/row 130/);
        expect(send).not.toHaveBeenCalled();
    });

    it('stops at an unconfirmed chunk and reports physical file rows', async () => {
        const send = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('Disconnected'));
        const progress = vi.fn();
        const input = rows(240).map(row => ({ ...row, line: row.line + 3 }));
        await expect(uploadCsvChunks(input, 'batch', send, progress)).rejects.toThrow(/100 of 240 rows confirmed.*105–204 are unconfirmed/);
        expect(send).toHaveBeenCalledTimes(2);
        expect(progress.mock.calls).toEqual([[100]]);
    });
});
