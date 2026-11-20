// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ActionButton, { DEFAULT_ERROR_MESSAGE } from '../../components/ActionButton';
import { NotificationProvider } from '../../context/NotificationContext';

afterEach(cleanup);

describe('ActionButton error messages', () => {
    it.each([
        ['a short error', new Error('Could not save'), 'Could not save'],
        ['a 200-character error', new Error('x'.repeat(200)), 'x'.repeat(200)],
        ['a 201-character error', new Error('x'.repeat(201)), DEFAULT_ERROR_MESSAGE],
        ['a multiline error', new Error('Failed\nat save()'), DEFAULT_ERROR_MESSAGE],
        ['a whitespace-only error', new Error('   '), DEFAULT_ERROR_MESSAGE],
        ['a non-Error rejection', 'Failed', DEFAULT_ERROR_MESSAGE],
    ])('shows the expected message for %s', async (_case, error, expectedMessage) => {
        render(
            <NotificationProvider>
                <ActionButton action={() => { throw error; }} actionName="Save">
                    Save
                </ActionButton>
            </NotificationProvider>,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        expect(await screen.findByText(expectedMessage)).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Save failed' })).toBeTruthy();
    });
});
