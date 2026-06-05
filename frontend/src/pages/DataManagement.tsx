import { useState, useEffect, useCallback } from 'react';
import { getAllData, deleteData, updateData, deleteMultipleData } from '../services/dataManagementService.ts';
import { getConfig, updateConfig } from '../services/configService.ts';

const ALL_FIELDS = [
    { value: 'id', label: 'ID', type: 'text' },
    { value: 'date', label: 'Date', type: 'date' },
    { value: 'wet_waste_mix', label: 'Wet Waste Mix', type: 'number' },
    { value: 'dry_waste_landscape', label: 'Dry Waste Landscape', type: 'number' },
    { value: 'food_waste_compost_open_air', label: 'Food Waste (Compost)', type: 'number' },
    { value: 'food_waste_anaerobic_digestion', label: 'Food Waste (Anaerobic)', type: 'number' },
    { value: 'green_waste_compost_open_air', label: 'Green Waste (Compost)', type: 'number' },
    { value: 'textile_waste_recycled_reused', label: 'Textile Waste', type: 'number' },
    { value: 'waste_separated_collected', label: 'Waste Separated', type: 'number' },
    { value: 'used_cooking_oil', label: 'Used Cooking Oil', type: 'number' },
    { value: 'aerobic_composting', label: 'Aerobic Compost', type: 'number' },
    { value: 'anaerobic_composting', label: 'Anaerobic Compost', type: 'number' },
    { value: 'waste_composted', label: 'Waste Composted', type: 'number' },
    { value: 'waste_to_landfill', label: 'Waste to Landfill', type: 'number' },
    { value: 'main_disposal_method', label: 'Disposal Method', type: 'text' },
    { value: 'main_collection_area', label: 'Collection Area', type: 'text' },
    { value: 'data_resource', label: 'Resource', type: 'text' },
    { value: 'reviewed_by', label: 'Reviewed By', type: 'text' },
    { value: 'submitted_by', label: 'Submitted By', type: 'text' },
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
    const [activeTab, setActiveTab] = useState<'data' | 'config'>('data');
    const [config, setConfig] = useState<Record<string, boolean>>({});
    const [data, setData] = useState<any[]>([]);
    const [filteredData, setFilteredData] = useState<any[]>([]);
    const [filters, setFilters] = useState<{ field: string; from: string; to: string }[]>([]);
    const [editingCell, setEditingCell] = useState<{ id: string; field: string } | null>(null);
    const [editValue, setEditValue] = useState<string>('');
    const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [modalConfig, setModalConfig] = useState<{ isOpen: boolean, action: 'edit' | 'delete' | 'deleteMultiple', data: any, message: string } | null>(null);
    const [countdown, setCountdown] = useState(3);

    useEffect(() => {
        getConfig('submissionForm').then(data => setConfig(data)).catch(() => {
            setConfig({
                wet_waste_mix: true,
                dry_waste_landscape: true,
                food_waste_compost_open_air: true,
                food_waste_anaerobic_digestion: true,
                green_waste_compost_open_air: true,
                textile_waste_recycled_reused: true,
                waste_separated_collected: true,
                used_cooking_oil: true,
                aerobic_composting: true,
                anaerobic_composting: true,
                waste_composted: true,
                waste_to_landfill: true,
            });
        });
    }, []);

    useEffect(() => {
        let timer: any;
        if (modalConfig?.isOpen && countdown > 0) {
            timer = setTimeout(() => setCountdown(countdown - 1), 1000);
        }
        return () => clearTimeout(timer);
    }, [modalConfig, countdown]);

    const fetchData = useCallback(async () => {
        const result = await getAllData();
        setData(result);
        setFilteredData(result);
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    useEffect(() => {
        let result = data;
        filters.forEach(filter => {
            const fieldType = ALL_FIELDS.find(f => f.value === filter.field)?.type || 'text';
            if (fieldType === 'number') {
                if (filter.from !== '' || filter.to !== '') {
                    result = result.filter(item => {
                        const val = parseFloat(item[filter.field]);
                        if (isNaN(val)) return false;
                        const from = filter.from !== '' ? parseFloat(filter.from) : -Infinity;
                        const to = filter.to !== '' ? parseFloat(filter.to) : Infinity;
                        return val >= from && val <= to;
                    });
                }
            } else if (fieldType === 'date') {
                if (filter.from !== '' || filter.to !== '') {
                    result = result.filter(item => {
                        const val = item[filter.field];
                        if (!val) return false;
                        const from = filter.from !== '' ? filter.from : '0000-00-00';
                        const to = filter.to !== '' ? filter.to : '9999-12-31';
                        return val >= from && val <= to;
                    });
                }
            } else if (filter.from !== '') {
                result = result.filter(item => 
                    String(item[filter.field]).toLowerCase().includes(filter.from.toLowerCase())
                );
            }
        });
        setFilteredData(result);
    }, [filters, data]);

    const toggleField = async (field: string) => {
        const newConfig = { ...config, [field]: !config[field] };
        setConfig(newConfig);
        await updateConfig('submissionForm', newConfig);
    };

    const toggleSelect = (id: string) => {
        setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
    };

    const toggleSelectAll = () => {
        setSelectedIds(selectedIds.length === filteredData.length ? [] : filteredData.map(item => item.id));
    };

    const handleConfirm = async () => {
        if (!modalConfig) return;
        switch (modalConfig.action) {
            case 'edit': await updateData(modalConfig.data.id, modalConfig.data.updatedData); await fetchData(); break;
            case 'delete': await deleteData(modalConfig.data.id); await fetchData(); break;
            case 'deleteMultiple': await deleteMultipleData(modalConfig.data.ids); setSelectedIds([]); await fetchData(); break;
        }
        setModalConfig(null);
        setCountdown(3);
    };

    const handleCancel = () => { setModalConfig(null); setCountdown(3); };
    const handleDelete = (id: string) => setModalConfig({ isOpen: true, action: 'delete', data: { id }, message: `Are you sure you want to delete record ${id}?` });
    const handleDeleteSelected = () => setModalConfig({ isOpen: true, action: 'deleteMultiple', data: { ids: selectedIds }, message: `Are you sure you want to delete ${selectedIds.length} records?` });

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

    const addFilter = () => setFilters([...filters, { field: 'main_collection_area', from: '', to: '' }]);
    const updateFilter = (index: number, key: 'from' | 'to', value: string) => {
        const newFilters = [...filters];
        newFilters[index][key] = value;
        setFilters(newFilters);
    };
    const removeFilter = (index: number) => setFilters(filters.filter((_, i) => i !== index));

    const renderCellContent = (item: any, column: typeof COLUMNS[0], index: number) => {
        if (column.key === 'index') return index + 1;
        if (column.key === 'actions') return <button className="btn-action btn-reject" onClick={() => handleDelete(item.id)}>Delete</button>;
        if (editingCell?.id === item.id && editingCell?.field === column.key) return (
            <input value={editValue} onChange={(e) => setEditValue(e.target.value)} onBlur={() => handleEditSave(item.id, column.key)} onKeyDown={(e) => { if (e.key === 'Enter') handleEditSave(item.id, column.key); }} autoFocus />
        );
        return <div onDoubleClick={() => !NON_EDITABLE_FIELDS.includes(column.key) && handleCellDoubleClick(item.id, column.key, item[column.key])}>{item[column.key]}</div>;
    };

    const startResizing = (e: React.MouseEvent, key: string) => {
        const startX = e.pageX, startWidth = columnWidths[key] || 150;
        const onMouseMove = (moveEvent: MouseEvent) => setColumnWidths(prev => ({ ...prev, [key]: Math.max(50, startWidth + moveEvent.pageX - startX) }));
        const onMouseUp = () => { document.removeEventListener('mousemove', onMouseMove); document.removeEventListener('mouseup', onMouseUp); };
        document.addEventListener('mousemove', onMouseMove); document.addEventListener('mouseup', onMouseUp);
    };

    const tabStyle = (tab: 'data' | 'config') => ({
        padding: '0.75rem 1.5rem', cursor: 'pointer', borderBottom: activeTab === tab ? '3px solid var(--sidebar-primary)' : '3px solid transparent',
        color: activeTab === tab ? 'var(--sidebar-primary)' : 'var(--text)', fontWeight: activeTab === tab ? 600 : 400, backgroundColor: 'transparent',
        borderTop: 'none', borderLeft: 'none', borderRight: 'none', fontSize: '1rem', transition: 'all 0.2s ease'
    });

    return (
        <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
            {modalConfig && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div style={{ backgroundColor: 'white', padding: '2rem', borderRadius: '0.5rem', minWidth: '300px' }}>
                        <h3>Confirm Action</h3>
                        <p>{modalConfig.message}</p>
                        <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                            <button onClick={handleConfirm} disabled={countdown > 0} className="btn-action btn-reject" style={{ opacity: countdown > 0 ? 0.5 : 1 }}>
                                {countdown > 0 ? `Confirm (${countdown}s)` : 'Confirm'}
                            </button>
                            <button onClick={handleCancel} className="btn-action">Cancel</button>
                        </div>
                    </div>
                </div>
            )}
            <h2 className="green-header">Data Management</h2>
            <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border)', marginBottom: '2rem' }}>
                <button style={tabStyle('data')} onClick={() => setActiveTab('data')}>Data</button>
                <button style={tabStyle('config')} onClick={() => setActiveTab('config')}>Form Configuration</button>
            </div>
            {activeTab === 'config' && (
                <div style={{ padding: '1rem' }}>
                    <h3 className="green-header">Select Fields for Submission Form</h3>
                    <ul style={{ listStyle: 'none', padding: 0 }}>
                        {Object.entries(config).map(([field, enabled]) => (
                            <li key={field} style={{ padding: '0.5rem 0', borderBottom: '1px solid var(--border)' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                                    <input type="checkbox" checked={enabled} onChange={() => toggleField(field)} />
                                    {field.replace(/_/g, ' ').toUpperCase()}
                                </label>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {activeTab === 'data' && (
                <>
                    <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <button onClick={addFilter} className="btn-action btn-approve">Add Filter</button>
                        <button onClick={handleDeleteSelected} className="btn-action btn-reject" disabled={selectedIds.length === 0} style={{ opacity: selectedIds.length === 0 ? 0.5 : 1 }}>Delete Selected ({selectedIds.length})</button>
                    </div>
                    {filters.map((filter, index) => (
                        <div key={index} style={{ marginBottom: '0.5rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <select value={filter.field} onChange={(e) => { const newFilters = [...filters]; newFilters[index].field = e.target.value; newFilters[index].from = ''; newFilters[index].to = ''; setFilters(newFilters); }} style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', boxSizing: 'border-box', height: '2.5rem', fontSize: '1rem' }}>
                                {ALL_FIELDS.map(f => (<option key={f.value} value={f.value}>{f.label}</option>))}
                            </select>
                            {(ALL_FIELDS.find(f => f.value === filter.field)?.type === 'text') ? (
                                <input type="text" value={filter.from} onChange={(e) => updateFilter(index, 'from', e.target.value)} placeholder="Value" style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', boxSizing: 'border-box', height: '2.5rem', fontSize: '1rem' }} />
                            ) : (
                                <>
                                    <input type={ALL_FIELDS.find(f => f.value === filter.field)?.type} value={filter.from} onChange={(e) => updateFilter(index, 'from', e.target.value)} placeholder="From" style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', boxSizing: 'border-box', height: '2.5rem', fontSize: '1rem' }} />
                                    <input type={ALL_FIELDS.find(f => f.value === filter.field)?.type} value={filter.to} onChange={(e) => updateFilter(index, 'to', e.target.value)} placeholder="To" style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', boxSizing: 'border-box', height: '2.5rem', fontSize: '1rem' }} />
                                </>
                            )}
                            <img src="/circle-minus.png" alt="Remove" onClick={() => removeFilter(index)} style={{ width: '1.5rem', height: '1.5rem', cursor: 'pointer', transition: 'filter 0.2s' }} />
                        </div>
                    ))}
                    <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
                        <table className="data-table" style={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: '100%' }}>
                            <thead>
                                <tr>
                                    <th style={{ width: '50px' }}><input type="checkbox" onChange={toggleSelectAll} checked={selectedIds.length === filteredData.length && filteredData.length > 0} /></th>
                                    {COLUMNS.map(column => (
                                        <th key={column.key} style={{ width: columnWidths[column.key] || '150px', position: 'relative' }}>
                                            {column.label}
                                            <div onMouseDown={(e) => startResizing(e, column.key)} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '5px', cursor: 'col-resize', background: 'transparent' }} />
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {filteredData.map((item, index) => (
                                    <tr key={item.id}>
                                        <td><input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} /></td>
                                        {COLUMNS.map(column => (
                                            <td key={column.key} style={{ width: columnWidths[column.key] || '150px', overflowWrap: 'break-word', wordWrap: 'break-word', whiteSpace: 'normal', padding: '0.5rem', border: '1px solid var(--border)' }}>
                                                {renderCellContent(item, column, index)}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
};