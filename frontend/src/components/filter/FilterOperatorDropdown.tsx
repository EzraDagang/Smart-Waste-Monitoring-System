import type { ComponentProps } from 'react';
import FilterDropdown from './FilterDropdown.tsx';

type FilterOperatorDropdownProps = Omit<ComponentProps<typeof FilterDropdown>, 'options'> & {
    fieldType: 'date' | 'number';
};

export default function FilterOperatorDropdown({ fieldType, ...props }: Readonly<FilterOperatorDropdownProps>) {
    const options = fieldType === 'date'
        ? [
            { value: '', label: 'Select Operation' },
            { value: '>', label: 'After' },
            { value: '<', label: 'Before' },
            { value: '=', label: 'On' },
        ]
        : [
            { value: '', label: 'Select Operation' },
            { value: '>', label: 'Greater Than' },
            { value: '<', label: 'Smaller Than' },
            { value: '=', label: 'Equal' },
        ];

    return <FilterDropdown {...props} options={options} />;
}
