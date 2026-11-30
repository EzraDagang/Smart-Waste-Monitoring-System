// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FormSearch from '../../components/form/FormSearch';
import SelectedList from '../../components/form/SelectedList';
import { NotificationProvider } from '../../context/NotificationContext';

afterEach(cleanup);

describe('FormSearch', () => {
    it('searches and adds through ActionButton callbacks', async () => {
        const searchFunction = vi.fn().mockResolvedValue([{ id: '1', label: 'ptj@example.com' }]);
        const onAdd = vi.fn().mockResolvedValue(undefined);
        const { rerender } = render(<NotificationProvider>
            <FormSearch id="test-ptj-search" label="Search PTJ" singleOption={false} selectedOptions={[]} searchFunction={searchFunction}
                onAdd={onAdd} />
        </NotificationProvider>);

        expect(screen.getByRole('searchbox', { name: 'Search PTJ' }).id).toBe('test-ptj-search');
        await waitFor(() => expect(searchFunction).toHaveBeenCalledWith(''));
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ptj' } });
        await waitFor(() => expect(searchFunction).toHaveBeenCalledWith('ptj'));
        fireEvent.click(await screen.findByRole('button', { name: 'ptj@example.com' }));
        await waitFor(() => expect(onAdd).toHaveBeenCalledWith({ id: '1', label: 'ptj@example.com' }));

        rerender(<NotificationProvider>
            <FormSearch id="test-ptj-search" label="Search PTJ" singleOption={false} selectedOptions={[{ id: '1', label: 'ptj@example.com' }]}
                searchFunction={searchFunction} onAdd={onAdd} />
        </NotificationProvider>);
        expect(screen.queryByRole('button', { name: 'ptj@example.com' })).toBeNull();
    });

    it('hides search when a single option is already selected', () => {
        render(<NotificationProvider>
            <FormSearch id="single-ptj-search" label="Search PTJ" singleOption selectedOptions={[{ id: '1', label: 'ptj@example.com' }]}
                searchFunction={vi.fn()} onAdd={vi.fn()} />
        </NotificationProvider>);
        expect(screen.queryByRole('searchbox')).toBeNull();
    });

    it('shows all unselected options in a list when the search is empty', async () => {
        const searchFunction = vi.fn().mockResolvedValue([
            { id: '1', label: 'first@example.com' },
            { id: '2', label: 'second@example.com' },
        ]);
        render(<NotificationProvider>
            <FormSearch id="all-ptj-search" label="Search PTJ" singleOption={false} selectedOptions={[{ id: '1', label: 'first@example.com' }]}
                searchFunction={searchFunction} onAdd={vi.fn()} />
        </NotificationProvider>);
        await waitFor(() => expect(searchFunction).toHaveBeenCalledWith(''));
        expect(await screen.findByRole('button', { name: 'second@example.com' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'first@example.com' })).toBeNull();
        expect(screen.getByLabelText('Search results')).toBeTruthy();
    });

    it('shows selected emails with a larger remove control in SelectedList', async () => {
        const onRemove = vi.fn().mockResolvedValue(undefined);
        render(<NotificationProvider>
            <SelectedList id="selected-ptj" label="Assigned PTJ users" selectedOptions={[{ id: '1', label: 'ptj@example.com' }]}
                onRemove={onRemove} />
        </NotificationProvider>);
        expect(screen.getByRole('heading', { name: 'Assigned PTJ users' })).toBeTruthy();
        expect(document.getElementById('selected-ptj')?.getAttribute('aria-labelledby')).toBe('selected-ptj-label');
        const button = screen.getByRole('button', { name: 'Remove ptj@example.com' });
        expect(button.className).toContain('form-remove-option');
        fireEvent.click(button);
        await waitFor(() => expect(onRemove).toHaveBeenCalledWith({ id: '1', label: 'ptj@example.com' }));
    });

    it('uses generic defaults outside a PTJ context', async () => {
        render(<NotificationProvider>
            <FormSearch id="tags" label="Find tags" singleOption={false} selectedOptions={[]}
                searchFunction={vi.fn().mockResolvedValue([])} onAdd={vi.fn()} />
            <SelectedList id="tags-selected" label="Selected tags" selectedOptions={[]} onRemove={vi.fn()} />
        </NotificationProvider>);
        expect(screen.getByPlaceholderText('Search options')).toBeTruthy();
        expect(screen.getByText('No options selected.')).toBeTruthy();
        expect(await screen.findByText('No available options found.')).toBeTruthy();
    });
});
