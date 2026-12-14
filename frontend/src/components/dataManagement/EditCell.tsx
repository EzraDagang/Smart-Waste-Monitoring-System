import type { ChangeEventHandler, FocusEventHandler, KeyboardEventHandler } from 'react';
import EditCellDropdown from './EditCellDropdown.tsx';

type EditCellProps = {
    value: string;
    onChange: ChangeEventHandler<HTMLInputElement | HTMLSelectElement>;
    onBlur: FocusEventHandler<HTMLInputElement | HTMLSelectElement>;
    onKeyDown: KeyboardEventHandler<HTMLInputElement | HTMLSelectElement>;
    disabled?: boolean;
    name?: string;
    inputType?: string;
    options?: ReadonlyArray<{ value: string; label: string; deactivated?: boolean }>;
    onSelect?: (value: string) => void;
    onEscape?: () => void;
    onDropdownBlur?: () => void;
};

export default function EditCell({ value, onChange, onBlur, onKeyDown, disabled, name, inputType = 'text', options, onSelect, onEscape, onDropdownBlur }: Readonly<EditCellProps>) {
    const props = { value, onChange, onBlur, onKeyDown, disabled, name, autoFocus: true };

    if (options) {
        return (
            <EditCellDropdown
                options={options}
                value={value}
                onChange={onSelect ?? (() => {})}
                onBlur={onDropdownBlur ?? (() => {})}
                onEscape={onEscape ?? (() => {})}
                disabled={disabled}
                name={name}
            />
        );
    }

    return <input {...props} type={inputType} onFocus={event => event.currentTarget.select()} style={{ width: '100%', fontFamily: 'inherit', fontSize: 'inherit', textAlign: 'left' }} />;
}
