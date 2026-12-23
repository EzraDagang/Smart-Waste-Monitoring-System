// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CollectionPointFilterDropdown from '../components/filter/CollectionPointFilterDropdown';
import type { CollectionPoint } from '../services/collectionService';

const points = [
    { id: '1', name: 'Main Gate', label: 'Main Gate', isActive: true },
    { id: '2', name: 'Back Gate', label: 'Back Gate', isActive: false },
] as CollectionPoint[];

afterEach(cleanup);

describe('collection point filter', () => {
    it('marks only inactive options and keeps their IDs as filter values', () => {
        const onChange = vi.fn();
        render(<CollectionPointFilterDropdown points={points} value="" onChange={onChange} />);
        fireEvent.click(screen.getByRole('combobox'));
        const inactive = screen.getByRole('option', { name: 'Back Gate Deactivated' });
        expect(inactive.querySelector('.status-badge--danger')?.textContent).toBe('Deactivated');
        expect(screen.getByRole('option', { name: 'Main Gate' }).querySelector('.status-badge')).toBeNull();
        fireEvent.click(inactive);
        expect(onChange).toHaveBeenCalledWith('2');
    });

    it('supports keyboard selection and marks a selected inactive point', () => {
        const onChange = vi.fn();
        render(<CollectionPointFilterDropdown points={points} value="2" onChange={onChange} />);
        const control = screen.getByRole('combobox', { name: 'Collection point filter' });
        expect(control.querySelector('.status-badge--danger')?.textContent).toBe('Deactivated');
        fireEvent.keyDown(control, { key: 'Home' });
        fireEvent.keyDown(control, { key: 'Enter' });
        expect(onChange).toHaveBeenCalledWith('');
    });
});
