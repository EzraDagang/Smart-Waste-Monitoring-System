import { useEffect, useState } from 'react';
import ActionButton from '../ActionButton';
import FormInput from './FormInput';

export type FormSearchOption = { id: string; label: string };

type FormSearchProps = {
    id: string;
    label: string;
    singleOption: boolean;
    selectedOptions: FormSearchOption[];
    onAdd: (option: FormSearchOption) => void | Promise<void>;
    searchFunction: (query: string) => Promise<FormSearchOption[]>;
};

export default function FormSearch({ id, label, singleOption, selectedOptions, onAdd, searchFunction }: Readonly<FormSearchProps>) {
    const [query, setQuery] = useState('');
    const [matches, setMatches] = useState<FormSearchOption[]>([]);
    const [searching, setSearching] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const search = query.trim();

    useEffect(() => {
        let active = true;
        const timer = window.setTimeout(() => {
            setSearching(true);
            void searchFunction(search)
                .then(results => { if (active) { setMatches(results); setError(''); } })
                .catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Search failed.'); })
                .finally(() => { if (active) setSearching(false); });
        }, search ? 300 : 0);
        return () => { active = false; window.clearTimeout(timer); };
    }, [search, searchFunction]);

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
                <FormInput id={id} label={label} type="search" value={query}
                    onChange={event => { setQuery(event.target.value); setMatches([]); setError(''); }}
                    placeholder="Search PTJ users" />
                <div className="form-search-results" aria-label="Search results">
                    {searching ? <p>Searching...</p> : available.length ?
                        <ul>{available.map(option =>
                            <li key={option.id}>
                                <ActionButton className="form-search-option" disabled={pending}
                                    actionName="Add PTJ user" action={() => change(() => onAdd(option))}>
                                    {option.label}
                                </ActionButton>
                            </li>
                        )}</ul> : <p>No unselected PTJ users found.</p>}
                </div>
            </div>
            {error && <p role="alert">{error}</p>}
        </>}
    </>;
}
