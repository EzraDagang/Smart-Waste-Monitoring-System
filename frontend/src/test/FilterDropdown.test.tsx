// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FilterDropdown from '../components/filter/FilterDropdown';

afterEach(cleanup);

describe('shared filter dropdown', () => {
    const options = [
        { value: '', label: 'Select Status' },
        { value: 'Pending', label: 'Pending' },
        { value: 'Approved', label: 'Approved' },
    ];

    it('renders the shared design and selects option values by mouse', () => {
        const onChange = vi.fn();
        render(<FilterDropdown options={options} value="" onChange={onChange} ariaLabel="Status filter" />);
        const control = screen.getByRole('combobox', { name: 'Status filter' });
        expect(control.getAttribute('aria-expanded')).toBe('false');
        fireEvent.click(control);
        expect(control.getAttribute('aria-expanded')).toBe('true');
        expect(control.parentElement?.style.zIndex).toBe('20');
        fireEvent.click(screen.getByRole('option', { name: 'Approved' }));
        expect(onChange).toHaveBeenCalledWith('Approved');
        expect(control.getAttribute('aria-expanded')).toBe('false');
        expect(control.parentElement?.style.zIndex).toBe('');
    });

    it('supports keyboard navigation and selecting the empty value', () => {
        const onChange = vi.fn();
        render(<FilterDropdown options={options} value="Pending" onChange={onChange} />);
        const control = screen.getByRole('combobox');
        fireEvent.keyDown(control, { key: 'Home' });
        expect(control.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: 'Select Status' }).id);
        fireEvent.keyDown(control, { key: 'Enter' });
        expect(onChange).toHaveBeenCalledWith('');
    });
});
