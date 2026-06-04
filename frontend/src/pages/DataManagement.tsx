import { useState, useEffect, useCallback } from 'react';
import { getAllData, deleteData, updateData } from '../services/dataManagementService.ts';

// Helper to mimic standard button styles
const ALL_FIELDS = [
    { value: 'id', label: 'ID' },
    { value: 'date', label: 'Date' },
    { value: 'wet_waste_mix', label: 'Wet Waste Mix' },
    { value: 'dry_waste_landscape', label: 'Dry Waste Landscape' },
    { value: 'food_waste_compost_open_air', label: 'Food Waste (Compost)' },
    { value: 'food_waste_anaerobic_digestion', label: 'Food Waste (Anaerobic)' },
    { value: 'green_waste_compost_open_air', label: 'Green Waste (Compost)' },
    { value: 'textile_waste_recycled_reused', label: 'Textile Waste' },
    { value: 'waste_separated_collected', label: 'Waste Separated' },
    { value: 'used_cooking_oil', label: 'Used Cooking Oil' },
    { value: 'aerobic_composting', label: 'Aerobic Compost' },
    { value: 'anaerobic_composting', label: 'Anaerobic Compost' },
    { value: 'waste_composted', label: 'Waste Composted' },
    { value: 'waste_to_landfill', label: 'Waste to Landfill' },
    { value: 'main_disposal_method', label: 'Disposal Method' },
    { value: 'main_collection_area', label: 'Collection Area' },
    { value: 'data_resource', label: 'Resource' },
    { value: 'reviewed_by', label: 'Reviewed By' },
    { value: 'submitted_by', label: 'Submitted By' },
];

const NON_EDITABLE_FIELDS = ['id', 'date', 'reviewed_by', 'submitted_by'];

const COLUMNS = [
    { key: 'index', label: '#' },
    { key: 'id', label: 'ID' },
    { key: 'date', label: 'Date' },
    { key: 'wet_waste_mix', label: 'Wet Waste Mix' },
    { key: 'dry_waste_landscape', label: 'Dry Waste Landscape' },
    { key: 'food_waste_compost_open_air', label: 'Food Waste (Compost)' },
    { key: 'food_waste_anaerobic_digestion', label: 'Food Waste (Anaerobic)' },
    { key: 'green_waste_compost_open_air', label: 'Green Waste (Compost)' },
    { key: 'textile_waste_recycled_reused', label: 'Textile Waste' },
    { key: 'waste_separated_collected', label: 'Waste Separated' },
    { key: 'used_cooking_oil', label: 'Used Cooking Oil' },
    { key: 'aerobic_composting', label: 'Aerobic Compost' },
    { key: 'anaerobic_composting', label: 'Anaerobic Compost' },
    { key: 'waste_composted', label: 'Waste Composted' },
    { key: 'waste_to_landfill', label: 'Waste to Landfill' },
    { key: 'main_disposal_method', label: 'Disposal Method' },
    { key: 'main_collection_area', label: 'Collection Area' },
    { key: 'data_resource', label: 'Resource' },
    { key: 'reviewed_by', label: 'Reviewed By' },
    { key: 'submitted_by', label: 'Submitted By' },
    { key: 'actions', label: 'Actions' },
];

export const DataManagement = () => {
    const [data, setData] = useState<any[]>([]);
    const [filteredData, setFilteredData] = useState<any[]>([]);
    const [filters, setFilters] = useState<{ field: string; value: string }[]>([]);
    const [editingCell, setEditingCell] = useState<{ id: string; field: string } | null>(null);
    const [editValue, setEditValue] = useState<string>('');
    const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});

    const fetchData = useCallback(async () => {
        const result = await getAllData();
        setData(result);
        setFilteredData(result);
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Apply filters whenever filters or data changes
    useEffect(() => {
        let result = data;
        filters.forEach(filter => {
            if (filter.value) {
                result = result.filter(item => 
                    String(item[filter.field]).toLowerCase().includes(filter.value.toLowerCase())
                );
            }
        });
        setFilteredData(result);
    }, [filters, data]);

    const handleDelete = async (id: string) => {
        await deleteData(id);
        await fetchData();
    };

    const handleEditSave = async (id: string, field: string) => {
        const itemToUpdate = data.find(item => item.id === id);
        if (itemToUpdate && itemToUpdate[field] !== editValue) {
            await updateData(id, { ...itemToUpdate, [field]: editValue });
            
            // Update local state directly to prevent re-fetch and maintain row order
            const updatedData = data.map(item => item.id === id ? { ...item, [field]: editValue } : item);
            setData(updatedData);
            setFilteredData(updatedData);
        }
        setEditingCell(null);
        setEditValue('');
    };

    const handleCellDoubleClick = (id: string, field: string, value: string) => {
        if (NON_EDITABLE_FIELDS.includes(field)) return;
        setEditingCell({ id, field });
        setEditValue(value);
    };

    const addFilter = () => {
        setFilters([...filters, { field: 'main_collection_area', value: '' }]);
    };

    const removeFilter = (index: number) => {
        setFilters(filters.filter((_, i) => i !== index));
    };

    const renderCellContent = (item: any, column: typeof COLUMNS[0], index: number) => {
        if (column.key === 'index') return index + 1;
        if (column.key === 'actions') return <button className="btn-action btn-reject" onClick={() => handleDelete(item.id)}>Delete</button>;
        
        const field = column.key;
        const isEditable = !NON_EDITABLE_FIELDS.includes(field);
        
        if (editingCell?.id === item.id && editingCell?.field === field) {
            return (
                <input
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onBlur={() => handleEditSave(item.id, field)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleEditSave(item.id, field); }}
                    autoFocus
                />
            );
        }
        return (
            <div onDoubleClick={isEditable ? () => handleCellDoubleClick(item.id, field, item[field]) : undefined}>
                {item[field]}
            </div>
        );
    };
    
    // Resize handlers
    const startResizing = (e: React.MouseEvent, key: string) => {
        const startX = e.pageX;
        const startWidth = columnWidths[key] || 150; // Default width

        const onMouseMove = (moveEvent: MouseEvent) => {
            const newWidth = Math.max(50, startWidth + moveEvent.pageX - startX);
            setColumnWidths(prev => ({ ...prev, [key]: newWidth }));
        };

        const onMouseUp = () => {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    };

    return (
        <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
            <h2 className="green-header">Data Management</h2>
            
            {/* Filter Bar */}
            <div style={{ marginBottom: '1rem' }}>
                <button onClick={addFilter} className="btn-action btn-approve">Add Filter</button>
                {filters.map((filter, index) => (
                    <div key={index} style={{ marginTop: '0.5rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <select 
                            value={filter.field} 
                            onChange={(e) => {
                                const newFilters = [...filters];
                                newFilters[index].field = e.target.value;
                                setFilters(newFilters);
                            }}
                            style={{ 
                                padding: '0.25rem 0.5rem', 
                                borderRadius: '0.5rem', 
                                border: '1px solid var(--border)', 
                                boxSizing: 'border-box',
                                height: '2.5rem',
                                fontSize: '1rem'
                            }}
                        >
                            {ALL_FIELDS.map(f => (
                                <option key={f.value} value={f.value}>{f.label}</option>
                            ))}
                        </select>
                        <input 
                            value={filter.value}
                            onChange={(e) => {
                                const newFilters = [...filters];
                                newFilters[index].value = e.target.value;
                                setFilters(newFilters);
                            }}
                            placeholder="Value"
                            style={{ 
                                padding: '0.25rem 0.5rem', 
                                borderRadius: '0.5rem', 
                                border: '1px solid var(--border)', 
                                boxSizing: 'border-box',
                                height: '2.5rem',
                                fontSize: '1rem'
                            }}
                        />
                        <img 
                            src="/circle-minus.png" 
                            alt="Remove" 
                            onClick={() => removeFilter(index)}
                            style={{ 
                                width: '1.5rem', 
                                height: '1.5rem', 
                                cursor: 'pointer',
                                transition: 'filter 0.2s'
                            }}
                        />
                    </div>
                ))}
            </div>

            <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
                <table className="data-table" style={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: '100%' }}>
                    <thead>
                    <tr>
                        {COLUMNS.map(column => (
                            <th key={column.key} style={{ width: columnWidths[column.key] || '150px', position: 'relative' }}>
                                {column.label}
                                <div
                                    onMouseDown={(e) => startResizing(e, column.key)}
                                    style={{
                                        position: 'absolute',
                                        right: 0,
                                        top: 0,
                                        bottom: 0,
                                        width: '5px',
                                        cursor: 'col-resize',
                                        background: 'transparent'
                                    }}
                                />
                            </th>
                        ))}
                    </tr>
                    </thead>
                    <tbody>
                    {filteredData.map((item, index) => (
                        <tr key={item.id}>
                            {COLUMNS.map(column => (
                                <td key={column.key} style={{ 
                                    width: columnWidths[column.key] || '150px', 
                                    overflowWrap: 'break-word', 
                                    wordWrap: 'break-word',
                                    whiteSpace: 'normal',
                                    padding: '0.5rem',
                                    border: '1px solid var(--border)'
                                }}>
                                    {renderCellContent(item, column, index)}
                                </td>
                            ))}
                        </tr>
                    ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};