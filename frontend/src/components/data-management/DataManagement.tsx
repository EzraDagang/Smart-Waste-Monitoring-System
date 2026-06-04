import { useState, useEffect, useCallback } from 'react';
import { getAllData, deleteData, updateData } from '../../services/dataManagementService.ts';

// Helper to mimic standard button styles
const btnStyle = {
    padding: '0.5rem 1rem',
    borderRadius: '0.5rem',
    border: 'none',
    cursor: 'pointer',
    backgroundColor: '#f1f5f9',
    color: '#0f172a',
    fontWeight: 500,
    fontSize: '0.875rem'
};

const dangerBtnStyle = {
    ...btnStyle,
    backgroundColor: '#fee2e2',
    color: '#b91c1c'
};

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

export const DataManagement = () => {
    const [data, setData] = useState<any[]>([]);
    const [filteredData, setFilteredData] = useState<any[]>([]);
    const [filters, setFilters] = useState<{ field: string; value: string }[]>([]);
    const [editingCell, setEditingCell] = useState<{ id: string; field: string } | null>(null);
    const [editValue, setEditValue] = useState<string>('');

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
        if (itemToUpdate) {
            await updateData(id, { ...itemToUpdate, [field]: editValue });
            await fetchData();
        }
        setEditingCell(null);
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

    const renderCell = (item: any, field: string) => {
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

    return (
        <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
            <h2 className="green-header">Data Management</h2>
            
            {/* Filter Bar */}
            <div style={{ marginBottom: '1rem' }}>
                <button onClick={addFilter} style={btnStyle}>Add Filter</button>
                {filters.map((filter, index) => (
                    <div key={index} style={{ marginTop: '0.5rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <select 
                            value={filter.field} 
                            onChange={(e) => {
                                const newFilters = [...filters];
                                newFilters[index].field = e.target.value;
                                setFilters(newFilters);
                            }}
                            style={{ padding: '0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)' }}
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
                            style={{ padding: '0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)' }}
                        />
                        <button onClick={() => removeFilter(index)} style={dangerBtnStyle}>Remove</button>
                    </div>
                ))}
            </div>

            <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
                <table className="data-table" style={{ minWidth: '1000px', borderCollapse: 'collapse' }}>
                    <thead>
                    <tr>
                        <th>ID</th>
                        <th>Date</th>
                        <th>Wet Waste Mix</th>
                        <th>Dry Waste Landscape</th>
                        <th>Food Waste (Compost)</th>
                        <th>Food Waste (Anaerobic)</th>
                        <th>Green Waste (Compost)</th>
                        <th>Textile Waste</th>
                        <th>Waste Separated</th>
                        <th>Used Cooking Oil</th>
                        <th>Aerobic Compost</th>
                        <th>Anaerobic Compost</th>
                        <th>Waste Composted</th>
                        <th>Waste to Landfill</th>
                        <th>Disposal Method</th>
                        <th>Collection Area</th>
                        <th>Resource</th>
                        <th>Reviewed By</th>
                        <th>Submitted By</th>
                        <th>Actions</th>
                    </tr>
                    </thead>
                    <tbody>
                    {filteredData.map(item => (
                        <tr key={item.id}>
                            <td>{item.id}</td>
                            <td>{item.date}</td>
                            <td>{renderCell(item, 'wet_waste_mix')}</td>
                            <td>{renderCell(item, 'dry_waste_landscape')}</td>
                            <td>{renderCell(item, 'food_waste_compost_open_air')}</td>
                            <td>{renderCell(item, 'food_waste_anaerobic_digestion')}</td>
                            <td>{renderCell(item, 'green_waste_compost_open_air')}</td>
                            <td>{renderCell(item, 'textile_waste_recycled_reused')}</td>
                            <td>{renderCell(item, 'waste_separated_collected')}</td>
                            <td>{renderCell(item, 'used_cooking_oil')}</td>
                            <td>{renderCell(item, 'aerobic_composting')}</td>
                            <td>{renderCell(item, 'anaerobic_composting')}</td>
                            <td>{renderCell(item, 'waste_composted')}</td>
                            <td>{renderCell(item, 'waste_to_landfill')}</td>
                            <td>{renderCell(item, 'main_disposal_method')}</td>
                            <td>{renderCell(item, 'main_collection_area')}</td>
                            <td>{renderCell(item, 'data_resource')}</td>
                            <td>{item.reviewed_by}</td>
                            <td>{item.submitted_by}</td>
                            <td>
                                <button className="btn-action" onClick={() => handleDelete(item.id)} style={dangerBtnStyle}>Delete</button>
                            </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};