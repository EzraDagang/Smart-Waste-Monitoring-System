import { useState, useEffect, useCallback } from 'react';
import { getAuditLogs, restoreRecords } from '../services/auditService';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';

export const AuditLogs = () => {
    const { user } = useAuth();
    const { showToast, showModal } = useNotification();
    const [logs, setLogs] = useState([]);
    const [totalItems, setTotalItems] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [filters, setFilters] = useState<{ field: string; operator: string; value: string }[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});

    const totalPages = Math.ceil(totalItems / pageSize);

    const startResizing = (e: React.MouseEvent, key: string) => {
        const startX = e.pageX, startWidth = columnWidths[key] || 150;
        const onMouseMove = (moveEvent: MouseEvent) => setColumnWidths(prev => ({ ...prev, [key]: Math.max(50, startWidth + moveEvent.pageX - startX) }));
        const onMouseUp = () => { document.removeEventListener('mousemove', onMouseMove); document.removeEventListener('mouseup', onMouseUp); };
        document.addEventListener('mousemove', onMouseMove); document.addEventListener('mouseup', onMouseUp);
    };

    const fetchLogs = useCallback(async () => {
        try {
            const result = await getAuditLogs(currentPage, pageSize, filters);
            console.log(result);
            setLogs(result.data);
            setTotalItems(result.total);
        } catch (error) {
            console.error('Error fetching audit logs:', error);
        }
    }, [currentPage, pageSize, filters]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    const handleRestore = async (ids: string[], deleteLogId: string) => {
        if (isSubmitting) return;
        
        const count = ids.length;
        const message = count === 1 ? `restore record ${ids[0]}` : `restore ${count} records`;
        
        showModal({
            title: 'Confirm Restore',
            message: `Are you sure you want to ${message}?`,
            onConfirm: async () => {
                setIsSubmitting(true);
                try {
                    await restoreRecords(ids, deleteLogId, user?.email || 'System');
                    showToast('Records restored successfully!');
                    await fetchLogs(); // Refresh logs to show the RESTORE action
                } catch (error: any) {
                    console.error('Error restoring records:', error);
                    showModal({
                        title: 'Restore Failed',
                        message: `Failed to restore records: ${error.message}`,
                        type: 'error'
                    });
                } finally {
                    setIsSubmitting(false);
                }
            }
        });
    };

    const addFilter = () => setFilters([...filters, { field: '', operator: '', value: '' }]);
    const updateFilter = (index: number, key: string, value: string) => {
        const newFilters = [...filters];
        (newFilters[index] as any)[key] = value;
        setFilters(newFilters);
    };
    const removeFilter = (index: number) => setFilters(filters.filter((_, i) => i !== index));

    const formatData = (data: any) => {
        if (!data || typeof data !== 'object') return null;
        // Hide the internal 'restore' marker from the UI
        console.log(data)
        const filteredData = Object.entries(data).filter(([key]) => key !== 'restore' && key !== 'restored');
        console.log("Filtered: " + filteredData);
        if (filteredData.length === 0) return null;
        return filteredData.map(([key, value]) => (
            <div key={key}>
                {key}: {String(value)}
            </div>
        ));
    };

    const formatRecordId = (recordId: any) => {
        let ids: string[] = [];
        
        if (Array.isArray(recordId)) {
            ids = recordId;
        } else if (typeof recordId === 'string') {
            try {
                if (recordId.startsWith('[') && recordId.endsWith(']')) {
                    ids = JSON.parse(recordId);
                } else {
                    ids = [recordId];
                }
            } catch {
                ids = [recordId.replace(/[\[\]"]/g, '')];
            }
        } else if (recordId) {
            ids = [String(recordId)];
        }

        return ids;
    };

    return (
        <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
            <h2 className="green-header">Audit Logs</h2>
            <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <button onClick={addFilter} className="btn-action btn-approve">Add Filter</button>
            </div>
            {filters.map((filter, index) => {
                const isDate = filter.field === 'date';
                return (
                    <div key={index} style={{ marginBottom: '0.5rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <select 
                            value={filter.field} 
                            onChange={(e) => updateFilter(index, 'field', e.target.value)} 
                            style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                        >
                            <option value="">Select Column</option>
                            <option value="action_type">Action Type</option>
                            <option value="performed_by">User</option>
                            <option value="date">Date</option>
                        </select>

                        {filter.field && isDate && (
                            <select 
                                value={filter.operator} 
                                onChange={(e) => updateFilter(index, 'operator', e.target.value)}
                                style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                            >
                                <option value="">Select Operation</option>
                                <option value=">">After</option>
                                <option value="<">Before</option>
                                <option value="=">On</option>
                            </select>
                        )}

                        {filter.field && (!isDate || filter.operator) && (
                            <input 
                                type={isDate ? 'date' : 'text'} 
                                value={filter.value} 
                                onChange={(e) => updateFilter(index, 'value', e.target.value)} 
                                placeholder="Value" 
                                style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }} 
                            />
                        )}
                        <img src="/circle-minus.png" alt="Remove" onClick={() => removeFilter(index)} style={{ width: '1.5rem', height: '1.5rem', cursor: 'pointer', transition: 'filter 0.2s' }} />
                    </div>
                );
            })}
            <div style={{ overflowX: 'auto', maxHeight: '600px', position: 'relative' }}>
                <table className="data-table" style={{ tableLayout: 'fixed', width: '100%' }}>
                    <thead>
                        <tr>
                            { [
                                { key: 'time', label: 'Time' },
                                { key: 'user', label: 'User' },
                                { key: 'action_type', label: 'Action Type' },
                                { key: 'record_id', label: 'Record ID' },
                                { key: 'old_data', label: 'Old Data' },
                                { key: 'new_data', label: 'New Data' },
                                { key: 'status', label: 'Status' },
                                { key: 'actions', label: 'Actions' }
                            ].map(col => (
                                <th key={col.key} style={{ width: columnWidths[col.key] || '150px', minWidth: col.key === 'action_type' ? '150px' : undefined, position: 'relative' }}>
                                    {col.label}
                                    <div onMouseDown={(e) => startResizing(e, col.key)} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '5px', cursor: 'col-resize', background: 'transparent' }} />
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {logs.map((log: any) => {
                            const ids = formatRecordId(log.record_id);
                            const alreadyRestored = log.old_data?.restore === true || log.old_data?.restored === true;

                            return (
                                <tr key={log.id}>
                                    <td style={{ width: columnWidths['time'] || '150px' }}>{new Date(log.created_at).toLocaleString()}</td>
                                    <td style={{ width: columnWidths['user'] || '150px', wordBreak: 'break-all' }}>{log.performed_by}</td>
                                    <td style={{ width: columnWidths['action_type'] || '150px', minWidth: '150px' }}>
                                        <span style={{ padding: '0.25rem 0.5rem', borderRadius: '0.25rem', backgroundColor: log.action_type === 'DELETE' ? '#fee2e2' : '#f3f4f6', fontWeight: 600, fontSize: '0.75rem' }}>
                                            {log.action_type}
                                        </span>
                                    </td>
                                    <td style={{ width: columnWidths['record_id'] || '200px', wordBreak: 'break-all' }}>{ids.map((id, index) => <div key={index}>{id}</div>)}</td>
                                    <td style={{ width: columnWidths['old_data'] || '200px', wordBreak: 'break-all' }}>{formatData(log.old_data)}</td>
                                    <td style={{ width: columnWidths['new_data'] || '200px', wordBreak: 'break-all' }}>{formatData(log.new_data)}</td>
                                    <td style={{ width: columnWidths['status'] || '200px', wordBreak: 'break-all' }}>{log.status}</td>
                                    <td style={{ width: columnWidths['actions'] || '100px' }}>
                                        {log.action_type === 'DELETE' && ids.length >= 1 && !alreadyRestored && (
                                            <button className="btn-action btn-approve" onClick={() => handleRestore(ids, log.id)} disabled={isSubmitting} style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}>
                                                {isSubmitting ? 'Restoring...' : 'Restore'}
                                            </button>
                                        )}
                                        {alreadyRestored && (
                                            <span style={{ fontSize: '0.75rem', color: '#166534', fontWeight: 500 }}>Restored</span>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            
            {/* Pagination Controls */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.5rem', padding: '0 1rem' }}>
                <div style={{ opacity: 0.7 }}>Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, totalItems)} of {totalItems} entries</div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="btn-action">Previous</button>
                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                        {[...Array(totalPages)].map((_, i) => {
                            const pageNum = i + 1;
                            if (pageNum === 1 || pageNum === totalPages || (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)) {
                                return <button key={pageNum} onClick={() => setCurrentPage(pageNum)} className={`btn-action ${currentPage === pageNum ? 'btn-approve' : ''}`} style={{ minWidth: '2.5rem' }}>{pageNum}</button>;
                            } else if (pageNum === currentPage - 2 || pageNum === currentPage + 2) {
                                return <span key={pageNum} style={{ padding: '0 0.5rem' }}>...</span>;
                            }
                            return null;
                        })}
                    </div>
                    <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage >= totalPages || totalPages === 0} className="btn-action">Next</button>
                    <select value={pageSize} onChange={(e) => { setPageSize(parseInt(e.target.value)); setCurrentPage(1); }} style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem' }}>
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                    </select>
                </div>
            </div>
        </div>
    );
};

export default AuditLogs;
