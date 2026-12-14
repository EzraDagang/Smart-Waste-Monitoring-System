import { useId, useState, type KeyboardEvent } from 'react';

type Option = { value: string; label: string; deactivated?: boolean };

type EditCellDropdownProps = {
    value: string;
    options: ReadonlyArray<Option>;
    name?: string;
    disabled?: boolean;
    onChange: (value: string) => void;
    onBlur: () => void;
    onEscape: () => void;
};

export default function EditCellDropdown({ value, options, name, disabled, onChange, onBlur, onEscape }: Readonly<EditCellDropdownProps>) {
    const listId = useId();
    const [open, setOpen] = useState(true);
    const selectedIndex = options.findIndex(option => option.value === value
        || option.value.toLowerCase() === value.toLowerCase());
    const [highlighted, setHighlighted] = useState(Math.max(0, selectedIndex));
    const renderOption = (option: Option) => <>
        {option.label}
        {option.deactivated && <span style={{ display: 'block' }}>
            <span className="status-badge status-badge--danger status-badge--compact">Deactivated</span>
        </span>}
    </>;

    const select = (index: number) => {
        const option = options[index];
        if (!option) return;
        onChange(option.value);
        setHighlighted(index);
        setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            onEscape();
        } else if (options.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End')) {
            event.preventDefault();
            setHighlighted(current => event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
                : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
            setOpen(true);
        } else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (open) select(highlighted);
            else setOpen(true);
        }
    };

    return (
        <div style={{ position: 'relative', zIndex: open ? 20 : undefined }}
            onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                    setOpen(false);
                    onBlur();
                }
            }}>
            <button type="button" role="combobox" aria-label={name} aria-haspopup="listbox"
                aria-expanded={open} aria-controls={listId}
                aria-activedescendant={open ? `${listId}-option-${highlighted}` : undefined}
                autoFocus disabled={disabled}
                onClick={() => { setHighlighted(Math.max(0, selectedIndex)); setOpen(!open); }}
                onKeyDown={handleKeyDown}
                style={{ display: 'flex', alignItems: 'center', gap: '.5rem', width: '100%', minHeight: '2rem',
                    boxSizing: 'border-box', padding: '0.25rem 0.5rem', border: '1px solid var(--border)',
                    borderRadius: '0.5rem', fontFamily: 'inherit', fontSize: 'inherit', fontWeight: 'normal',
                    textAlign: 'left', color: 'var(--text)', backgroundColor: 'var(--card)' }}>
                <span>{options[selectedIndex] ? renderOption(options[selectedIndex]) : value}</span>
                <span aria-hidden="true">▾</span>
            </button>
            {open && <div id={listId} role="listbox" aria-label={name}
                style={{ position: 'absolute', top: '100%', left: 0, minWidth: '100%', maxHeight: '16rem',
                    overflowY: 'auto', zIndex: 10, backgroundColor: 'var(--card)',
                    border: '1px solid var(--border)', borderRadius: '.5rem' }}>
                {options.map((option, index) => <div key={option.value} id={`${listId}-option-${index}`}
                    role="option" aria-selected={option.value === value}
                    onMouseEnter={() => setHighlighted(index)} onMouseDown={event => event.preventDefault()}
                    onClick={() => select(index)}
                    style={{ padding: '.5rem', cursor: 'pointer', whiteSpace: 'nowrap',
                        backgroundColor: highlighted === index ? 'var(--border)' : 'transparent' }}>
                    {renderOption(option)}
                </div>)}
            </div>}
        </div>
    );
}
