import type { SelectHTMLAttributes } from 'react';

type FormDropdownProps = SelectHTMLAttributes<HTMLSelectElement> & {
    label: string;
    id: string;
    options: ReadonlyArray<{ value: string; label: string }>;
};

export default function FormDropdown({ label, id, options, ...selectProps }: Readonly<FormDropdownProps>) {
    return <div className="form-group">
        <label className="form-label" htmlFor={id} style={{ color: '#000000' }}>{label}</label>
        <select id={id} className="form-input" {...selectProps}>
            {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
    </div>;
}
