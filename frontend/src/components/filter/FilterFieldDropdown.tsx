import type { ComponentProps } from 'react';
import FilterDropdown from './FilterDropdown.tsx';

type FilterFieldDropdownProps = Omit<ComponentProps<typeof FilterDropdown>, 'options'> & {
    fields: ReadonlyArray<{ key: string; label: string }>;
    placeholder?: string;
};

export default function FilterFieldDropdown({ fields, placeholder = 'Select Column', ...props }: Readonly<FilterFieldDropdownProps>) {
    return (
        <FilterDropdown
            {...props}
            options={[
                { value: '', label: placeholder },
                ...fields.map(field => ({ value: field.key, label: field.label })),
            ]}
        />
    );
}
