import type { CSSProperties } from 'react';
import type { CollectionPoint } from '../../services/collectionService';
import FilterDropdown from './FilterDropdown';

type Props = {
    points: CollectionPoint[];
    value: string;
    onChange: (value: string) => void;
    style?: CSSProperties;
};

export default function CollectionPointFilterDropdown({ points, value, onChange, style }: Readonly<Props>) {
    const options = [
        { value: '', label: 'Choose a collection point' },
        ...points.map(point => ({ value: point.id, label: point.label })),
    ];
    const inactiveIds = new Set(points.filter(point => !point.isActive).map(point => point.id));

    return <FilterDropdown options={options} value={value} onChange={onChange} style={style}
        ariaLabel="Collection point filter"
        renderOption={option => <>{option.label}{inactiveIds.has(option.value) && <>
            {' '}<span className="status-badge status-badge--danger">Deactivated</span>
        </>}</>} />;
}
