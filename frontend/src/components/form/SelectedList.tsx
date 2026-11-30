import { useState } from 'react';
import ActionButton from '../ActionButton';
import type { FormSearchOption } from './FormSearch';

type SelectedListProps = {
    /** Unique ID for the list container and its associated heading. */
    id: string;
    /** Visible heading for the selected options. */
    label: string;
    /** Options currently selected and displayed in the list. */
    selectedOptions: FormSearchOption[];
    /** Called when a user removes an option from the selection. */
    onRemove: (option: FormSearchOption) => void | Promise<void>;
    /** Replace the list with a loading message while selections are being fetched. */
    loading?: boolean;
    /** Message shown while selections are loading. */
    loadingMessage?: string;
    /** Message shown when no options are selected. */
    emptyMessage?: string;
    /** Action name used for each option's remove button. */
    removeActionName?: string;
};

export default function SelectedList({
    id, label, selectedOptions, onRemove, loading = false,
    loadingMessage = 'Loading selected options...', emptyMessage = 'No options selected.',
    removeActionName = 'Remove',
}: Readonly<SelectedListProps>) {
    const [pending, setPending] = useState(false);

    const remove = async (option: FormSearchOption) => {
        setPending(true);
        try {
            await onRemove(option);
        } finally {
            setPending(false);
        }
    };

    return <>
        <h4 id={`${id}-label`}>{label}</h4>
        <div id={id} className="form-selected-box" aria-labelledby={`${id}-label`}>
            {loading ? <p role="status">{loadingMessage}</p> : selectedOptions.length ? <ul className="form-selected-options">{selectedOptions.map(option =>
                <li key={option.id} className="form-selected-option">
                    <span className="form-value-text">{option.label}</span>
                    <ActionButton className="form-remove-option" actionType="reject" disabled={pending}
                        ariaLabel={`${removeActionName} ${option.label}`} actionName={`${removeActionName} ${option.label}`}
                        action={() => remove(option)}>×</ActionButton>
                </li>
            )}</ul> : <p>{emptyMessage}</p>}
        </div>
    </>;
}
