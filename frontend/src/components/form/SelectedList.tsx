import { useState } from 'react';
import ActionButton from '../ActionButton';
import type { FormSearchOption } from './FormSearch';

type SelectedListProps = {
    id: string;
    label: string;
    selectedOptions: FormSearchOption[];
    onRemove: (option: FormSearchOption) => void | Promise<void>;
};

export default function SelectedList({ id, label, selectedOptions, onRemove }: Readonly<SelectedListProps>) {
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
        <div id={id} className="collection-selected-box" aria-labelledby={`${id}-label`}>
            {selectedOptions.length ? <ul className="collection-selected-users">{selectedOptions.map(option =>
                <li key={option.id} className="collection-assignment-row">
                    <span>{option.label}</span>
                    <ActionButton className="collection-remove-option" actionType="reject" disabled={pending}
                        ariaLabel={`Remove ${option.label}`} actionName={`Remove ${option.label}`}
                        action={() => remove(option)}>×</ActionButton>
                </li>
            )}</ul> : <p>No PTJ users selected.</p>}
        </div>
    </>;
}
