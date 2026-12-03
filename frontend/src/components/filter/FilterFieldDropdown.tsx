import type { ComponentProps } from 'react';
import FilterDropdown from './FilterDropdown.tsx';

type FilterFieldDropdownProps = Omit<ComponentProps<typeof FilterDropdown>, 'options'> & {
    fields: ReadonlyArray<{ key: string; label: string }>;
};

export default function FilterFieldDropdown({ fields, ...props }: Readonly<FilterFieldDropdownProps>) {
    return (
        <FilterDropdown
            {...props}
            options={[
                { value: '', label: 'Select Column' },
                ...fields.map(field => ({ value: field.key, label: field.label })),
            ]}
        />
    );
}
