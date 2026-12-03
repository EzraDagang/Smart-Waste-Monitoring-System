import type { SelectHTMLAttributes } from 'react';

type FilterDropdownProps = SelectHTMLAttributes<HTMLSelectElement> & {
    options?: ReadonlyArray<{ value: string; label: string }>;
};

export default function FilterDropdown({ options, children, ...selectProps }: Readonly<FilterDropdownProps>) {
    return (
        <select {...selectProps}>
            {options?.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
            ))}
            {children}
        </select>
    );
}
