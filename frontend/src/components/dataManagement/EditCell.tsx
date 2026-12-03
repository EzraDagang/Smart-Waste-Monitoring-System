import type { ChangeEventHandler, FocusEventHandler, KeyboardEventHandler } from 'react';

type EditCellProps = {
    value: string;
    onChange: ChangeEventHandler<HTMLInputElement | HTMLSelectElement>;
    onBlur: FocusEventHandler<HTMLInputElement | HTMLSelectElement>;
    onKeyDown: KeyboardEventHandler<HTMLInputElement | HTMLSelectElement>;
    disabled?: boolean;
    name?: string;
    inputType?: string;
    options?: ReadonlyArray<{ value: string; label: string }>;
};

export default function EditCell({ value, onChange, onBlur, onKeyDown, disabled, name, inputType = 'text', options }: Readonly<EditCellProps>) {
    const props = { value, onChange, onBlur, onKeyDown, disabled, name, autoFocus: true };

    if (options) {
        return (
            <select {...props} style={{ display: 'block', width: '100%', minHeight: '2rem', boxSizing: 'border-box', backgroundColor: 'var(--card)', color: 'var(--foreground)' }}>
                {options.map(option => (
                    <option key={option.value} value={option.value} style={{ backgroundColor: 'var(--card)', color: 'var(--foreground)' }}>
                        {option.label}
                    </option>
                ))}
            </select>
        );
    }

    return <input {...props} type={inputType} style={{ width: '100%' }} />;
}
