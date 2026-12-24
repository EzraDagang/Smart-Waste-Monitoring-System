// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AiAssistant from '../../pages/AiAssistant';
import { apiFetch, ApiError } from '../../services/apiFetch';
import { DEFAULT_ROLE_PERMISSIONS } from '../../constants/permissions';
import type { Analysis, Reply } from '../../types/assistant';

const state = vi.hoisted(() => ({ permissions: [] as string[] }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner' }, permissions: state.permissions }) }));
vi.mock('../../config/supabaseClient', () => ({ supabase: {} }));
vi.mock('../../services/apiFetch', async importOriginal => ({
    ...await importOriginal<typeof import('../../services/apiFetch')>(), apiFetch: vi.fn(),
}));

const now = '2025-02-02T09:30:00Z';
const evidence = {
    period: { startDate: '2025-01-01', endDate: '2025-01-31', timeZone: 'Asia/Kuala_Lumpur' },
    filters: { collectionArea: 'Faculty (FSKTM)' }, metric: 'foodWaste', aggregation: { method: 'sum' },
    unit: 'kg', recordCount: 2, submissionStatus: 'Approved', fetchedAt: now,
};
const summary: Analysis = {
    name: 'getWasteSummary', args: { aggregation: { method: 'sum' } }, message: 'Recorded food waste.', warnings: [],
    result: { ...evidence, status: 'SUCCESS' },
    visualisation: { type: 'CARD', rows: [{ label: 'Total food waste', value: 25 }], unit: 'kg' },
    calculationDetails: [{ label: 'Total', inputs: { hundredths: 2500, scale: 100 }, formula: 'hundredths / scale', result: 25, unit: 'kg' }],
};
const reply: Reply = { status: 'SUCCESS', generatedAt: now, model: 'fixture', message: summary.message, analyses: [summary] };
const original = { id: 'chat', title: 'Food waste history', turnCount: 2, updatedAt: now };
const messages = [
    { role: 'user', id: 'q', turn: 2, question: 'Total food waste?' },
    { role: 'assistant', id: 'answer', turn: 2, reply, rerunOf: null },
];
const saved = { conversationId: 'chat', messageId: 'latest', turn: 3, rerunOf: null };
const post = vi.fn();
const fetcher = vi.mocked(apiFetch);

function mount(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
    return render(<MemoryRouter><QueryClientProvider client={client}><AiAssistant/></QueryClientProvider></MemoryRouter>);
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const question = () => screen.getByRole('textbox', { name: 'Question' }) as HTMLTextAreaElement;
const enter = (value: string) => {
    fireEvent.change(question(), { target: { value } });
    fireEvent.keyDown(question(), { key: 'Enter' });
};

beforeEach(() => {
    state.permissions = DEFAULT_ROLE_PERMISSIONS.admin;
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    post.mockReset().mockResolvedValue({ ...reply, ...saved });
    fetcher.mockReset().mockImplementation(async (path, options) => {
        if (options?.method === 'POST') return post(path, JSON.parse(String(options.body)));
        if (path.startsWith('/data-management/')) return { total: 1, data: [{ id: 'row', date: '2025-01-13', main_collection_area: 'FSKTM' }] };
        if (path.includes('beforeTurn=2')) return { messages: [{ role: 'user', question: 'Earlier question', id: 'prev', turn: 1 }], nextBeforeTurn: null };
        if (path.includes('/messages')) return { conversation: original, messages, nextBeforeTurn: 2 };
        return { conversations: [original], nextOffset: null };
    });
});
afterEach(() => { cleanup(); sessionStorage.clear(); vi.unstubAllGlobals(); });

describe('AI assistant', () => {
    it('restores the selected thread, draft and sidebar and reuses cached history on return', async () => {
        const client = new QueryClient();
        const first = mount(client);
        fireEvent.click(await screen.findByText(original.title));
        await screen.findByText(/Saved answer/);
        click('Load earlier messages');
        await screen.findByText('Earlier question');
        enter('Refresh the figures');
        await waitFor(() => expect(screen.getAllByText('Recorded food waste.')).toHaveLength(2));
        fireEvent.change(question(), { target: { value: 'My follow-up' } });
        const collapse = first.container.querySelector<HTMLButtonElement>('.wa-history-close-desktop')!;
        fireEvent.click(collapse);
        first.unmount();
        const requests = fetcher.mock.calls.length;
        const revisit = mount(client);
        expect(question().value).toBe('My follow-up');
        expect(screen.getAllByText('Recorded food waste.')).toHaveLength(2);
        expect(screen.getByText('Earlier question')).toBeTruthy();
        expect(revisit.container.querySelector('.wa-desktop-closed')).toBeTruthy();
        expect(fetcher.mock.calls).toHaveLength(requests);
        revisit.unmount();
        mount();
        await screen.findByText(/Saved answer/);
        expect(question().value).toBe('My follow-up');
        click('New chat');
        expect(question().value).toBe('');
        expect(screen.getByText('AI Waste Data Analysis Assistant')).toBeTruthy();
    });

    it('fills an editable suggestion, sends one question, follows up and starts fresh', async () => {
        mount();
        click(/Trend/);
        expect(question().value).toContain('monthly food waste');
        fireEvent.keyDown(question(), { key: 'Enter', shiftKey: true });
        expect(post).not.toHaveBeenCalled();
        click('Send question');
        expect(await screen.findByText('Recorded food waste.')).toBeTruthy();
        expect(post).toHaveBeenCalledWith('/ai-assistant/query', { question: 'Show monthly food waste for last year.' });
        post.mockResolvedValueOnce({ ...saved, messageId: 'follow', status: 'UNSUPPORTED', message: 'Ask for a trend.', generatedAt: now });
        enter('Predict next year');
        await screen.findByText('Ask for a trend.');
        expect(post).toHaveBeenLastCalledWith('/ai-assistant/query', { question: 'Predict next year', conversationId: 'chat' });
        click('New chat');
        expect(screen.queryByText('Ask for a trend.')).toBeNull();
        enter('Another question');
        await screen.findByText('Recorded food waste.');
        expect(post).toHaveBeenLastCalledWith('/ai-assistant/query', { question: 'Another question' });
    });

    it('preserves input after a safe error and prevents a duplicate send during analysis', async () => {
        let fail!: (error: Error) => void;
        post.mockReturnValueOnce(new Promise((_resolve, reject) => { fail = reject; }));
        mount();
        enter('Try again');
        await screen.findByText('Analysing approved data…');
        expect((screen.getByRole('button', { name: 'Send question' }) as HTMLButtonElement).disabled).toBe(true);
        fail(new ApiError('LLM_TIMEOUT', 504, 'The assistant timed out.'));
        await screen.findByText('The assistant timed out.');
        expect(question().value).toBe('Try again');
        click('Send question');
        await screen.findByText('Recorded food waste.');
        expect(post).toHaveBeenCalledTimes(2);
    });

    it('offers clarification matches as editable follow-ups', async () => {
        post.mockResolvedValueOnce({ ...saved, messageId: 'clarify', status: 'CLARIFICATION_REQUIRED', message: 'Which area?', matches: ['Faculty A'], generatedAt: now });
        mount();
        enter('FSKTM in 2025');
        await screen.findByText('Which area?');
        click('Faculty A');
        expect(question().value).toBe('Faculty A');
        click('Send question');
        await screen.findByText('25 kg', { selector: 'strong' });
        expect(post).toHaveBeenLastCalledWith('/ai-assistant/query', { question: 'Faculty A', conversationId: 'chat' });
    });

    it('reopens saved messages, loads earlier turns and reruns by message ID', async () => {
        mount();
        fireEvent.click(await screen.findByText(original.title));
        await screen.findByText(/Saved answer/);
        click('Load earlier messages');
        await screen.findByText('Earlier question');
        expect(post).not.toHaveBeenCalled();
        click('Rerun with current data');
        await waitFor(() => expect(post).toHaveBeenCalledWith('/ai-assistant/conversations/chat/messages/answer/rerun', {}));
        await waitFor(() => expect(screen.getAllByText('Recorded food waste.')).toHaveLength(2));
    });

    it('shows approved evidence, calculations and current records with inclusive dates', async () => {
        mount();
        enter('Total');
        fireEvent.click(await screen.findByText('Analysis details'));
        expect(screen.getByText('2 · Approved')).toBeTruthy();
        fireEvent.click(screen.getByText('View calculation'));
        expect(await screen.findByText('hundredths = 2500')).toBeTruthy();
        click('View supporting records');
        expect((await screen.findByRole('link', { name: 'Open' })).getAttribute('href')).toBe('/approve/row');
        const [url] = fetcher.mock.calls.find(([path]) => path.startsWith('/data-management/'))!;
        expect(JSON.parse(new URL(url, 'http://localhost').searchParams.get('filters')!)).toEqual([
            { field: 'date', operator: '>=', value: '2025-01-01' }, { field: 'date', operator: '<=', value: '2025-01-31' },
            { field: 'main_collection_area', operator: '=', value: 'Faculty (FSKTM)' },
        ]);
    });

    it('hides record actions without permission and sends only corrected scope parameters', async () => {
        state.permissions = ['Dashboard'];
        mount();
        fireEvent.click(await screen.findByText(original.title));
        fireEvent.click(await screen.findByText('Analysis details'));
        expect(screen.queryByText('View supporting records')).toBeNull();
        click('Edit filters');
        fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2025-02-01' } });
        click('Run with edited filters');
        expect(screen.getByRole('alert').textContent).toContain('End dates');
        expect(post).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2025-02-28' } });
        fireEvent.change(screen.getByLabelText('Collection area'), { target: { value: 'Annex' } });
        click('Run with edited filters');
        await waitFor(() => expect(post).toHaveBeenCalledWith('/ai-assistant/conversations/chat/messages/answer/rerun', {
            edit: { index: 0, scope: { period: { kind: 'range', startDate: '2025-02-01', endDate: '2025-02-28' },
                metric: 'foodWaste', collectionArea: 'Annex' } },
        }));
    });

    it('switches to the table without replacing gaps with zero or discarding a second missing analysis', async () => {
        post.mockResolvedValueOnce({ ...saved, ...reply, analyses: [
            { ...summary, name: 'getWasteTrend', warnings: ['Incomplete months.'], visualisation: {
                type: 'LINE', unit: 'kg', rows: [{ label: 'January', value: 0 }, { label: 'February', value: null }],
            } },
            { ...summary, result: { ...evidence, status: 'NO_DATA' }, message: 'No matching records.', visualisation: { type: 'NONE', rows: [] } },
        ] });
        mount();
        enter('Trend');
        await screen.findByText('Incomplete months.');
        expect(screen.getByText('No matching records.')).toBeTruthy();
        click('Table');
        const table = within(screen.getByRole('table', { name: 'Analysis results' }));
        expect(table.getByText('0 kg')).toBeTruthy();
        expect(table.getByText('No data')).toBeTruthy();
    });
});
