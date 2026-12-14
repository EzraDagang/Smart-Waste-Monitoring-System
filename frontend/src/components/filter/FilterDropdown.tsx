import { useId, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';

export type FilterOption = { value: string; label: string };

type FilterDropdownProps = {
    options: ReadonlyArray<FilterOption>;
    value: string;
    onChange: (value: string) => void;
    style?: CSSProperties;
    ariaLabel?: string;
    disabled?: boolean;
    renderOption?: (option: FilterOption) => ReactNode;
};

export default function FilterDropdown({
    options, value, onChange, style, ariaLabel = 'Filter', disabled = false, renderOption,
}: Readonly<FilterDropdownProps>) {
    const listId = useId();
    const [open, setOpen] = useState(false);
    const [highlighted, setHighlighted] = useState(0);
    const selectedIndex = Math.max(0, options.findIndex(option => option.value === value));
    const selected = options[selectedIndex];

    const select = (newValue: string) => {
        onChange(newValue);
        setOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key === 'Escape') {
            setOpen(false);
            return;
        }
        if (!options.length) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            const current = open ? highlighted : selectedIndex;
            setHighlighted(event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
                : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
            setOpen(true);
        } else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (open) select(options[highlighted]?.value ?? '');
            else { setHighlighted(selectedIndex); setOpen(true); }
        }
    };

    const displayOption = (option: FilterOption) => renderOption?.(option) ?? option.label;

    // Raise the whole control above sticky table headers (which use z-index: 10).
    return <div style={{ position: 'relative', zIndex: open ? 20 : undefined }} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
        <button type="button" role="combobox" aria-label={ariaLabel} aria-haspopup="listbox"
            aria-expanded={open} aria-controls={listId}
            aria-activedescendant={open ? `${listId}-option-${highlighted}` : undefined}
            disabled={disabled}
            onClick={() => { setHighlighted(selectedIndex); setOpen(!open); }}
            onKeyDown={onKeyDown}
            style={{ ...style, display: 'flex', alignItems: 'center', gap: '.5rem', color: 'var(--text)', backgroundColor: 'var(--card)' }}>
            {selected && displayOption(selected)} <span aria-hidden="true">▾</span>
        </button>
        {open && <div id={listId} role="listbox" aria-label={ariaLabel}
            style={{ position: 'absolute', top: '100%', left: 0, minWidth: '100%', maxHeight: '16rem', overflowY: 'auto',
                zIndex: 10, backgroundColor: 'var(--card)', border: '1px solid var(--border)', borderRadius: '.5rem' }}>
            {options.map((option, index) => <div key={option.value} id={`${listId}-option-${index}`}
                role="option" aria-selected={option.value === value}
                onMouseEnter={() => setHighlighted(index)} onMouseDown={event => event.preventDefault()}
                onClick={() => select(option.value)}
                style={{ padding: '.5rem', cursor: 'pointer', whiteSpace: 'nowrap',
                    backgroundColor: highlighted === index ? 'var(--border)' : 'transparent' }}>
                {displayOption(option)}
            </div>)}
        </div>}
    </div>;
}
