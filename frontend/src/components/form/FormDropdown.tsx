import type { SelectHTMLAttributes } from 'react';

type FormDropdownProps = SelectHTMLAttributes<HTMLSelectElement> & {
    label: string;
    id: string;
    options: ReadonlyArray<{ value: string; label: string }>;
};

export default function FormDropdown({ label, id, options, className, ...selectProps }: Readonly<FormDropdownProps>) {
    return <div className="form-group">
        <label className="form-label" htmlFor={id} style={{ color: '#000000' }}>{label}</label>
        <select id={id} {...selectProps} className={`form-input form-value-text${className ? ` ${className}` : ''}`}>
            {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
    </div>;
}
