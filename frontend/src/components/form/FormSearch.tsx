import { useEffect, useState } from 'react';
import ActionButton from '../ActionButton';
import FormInput from './FormInput';

export type FormSearchOption = { id: string; label: string };

type FormSearchProps = {
    /** Unique ID for the search input and its associated label. */
    id: string;
    /** Visible label for the search input. */
    label: string;
    /** Hide the search field once an option has been selected. */
    singleOption: boolean;
    /** Currently selected options, excluded from search results. */
    selectedOptions: FormSearchOption[];
    /** Called when a user chooses an available result. */
    onAdd: (option: FormSearchOption) => void | Promise<void>;
    /** Fetch options matching the query; an empty query can return all options. */
    searchFunction: (query: string) => Promise<FormSearchOption[]>;
    /** Disable search and display the disabled message while data is unavailable. */
    disabled?: boolean;
    /** Search input placeholder; defaults to "Search options". */
    placeholder?: string;
    /** Message shown when the search is disabled. */
    disabledMessage?: string;
    /** Message shown while search results are loading. */
    loadingMessage?: string;
    /** Message shown when no unselected options match. */
    emptyMessage?: string;
    /** Descriptive action name prefixed to each result's label. */
    addActionName?: string;
};

export default function FormSearch({
    id, label, singleOption, selectedOptions, onAdd, searchFunction, disabled = false,
    placeholder = 'Search options', disabledMessage = 'Loading selected options...',
    loadingMessage = 'Loading options...', emptyMessage = 'No available options found.',
    addActionName = 'Add option',
}: Readonly<FormSearchProps>) {
    const [query, setQuery] = useState('');
    const [matches, setMatches] = useState<FormSearchOption[]>([]);
    const [searching, setSearching] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const search = query.trim();

    useEffect(() => {
        if (disabled) {
            setMatches([]);
            setSearching(false);
            return;
        }
        let active = true;
        const timer = window.setTimeout(() => {
            setSearching(true);
            void searchFunction(search)
                .then(results => { if (active) { setMatches(results); setError(''); } })
                .catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Search failed.'); })
                .finally(() => { if (active) setSearching(false); });
        }, search ? 300 : 0);
        return () => { active = false; window.clearTimeout(timer); };
    }, [disabled, search, searchFunction]);

    const available = matches.filter(option => !selectedOptions.some(selected => selected.id === option.id));
    const change = async (action: () => void | Promise<void>) => {
        setPending(true);
        try {
            await action();
            setError('');
        } finally {
            setPending(false);
        }
    };

    return <>
        {(!singleOption || selectedOptions.length === 0) && <>
            <div className="form-search-field">
                <FormInput id={id} label={label} type="search" value={query} disabled={disabled}
                    onChange={event => { setQuery(event.target.value); setMatches([]); setError(''); }}
                    placeholder={placeholder} />
                <div className="form-search-results" aria-label="Search results">
                    {disabled ? <p>{disabledMessage}</p> : searching ? <p>{loadingMessage}</p> : available.length ?
                        <ul>{available.map(option =>
                            <li key={option.id}>
                                <ActionButton className="form-search-option form-value-text" disabled={pending || disabled}
                                    actionName={`${addActionName}: ${option.label}`} action={() => change(() => onAdd(option))}>
                                    {option.label}
                                </ActionButton>
                            </li>
                        )}</ul> : <p>{emptyMessage}</p>}
                </div>
            </div>
            {error && <p role="alert">{error}</p>}
        </>}
    </>;
}
