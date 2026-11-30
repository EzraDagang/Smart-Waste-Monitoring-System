import { useState, useEffect, useCallback } from 'react';
import { getAuditLogs, restoreRecords, restoreColumn, deleteRecordsPermanently, deleteColumnPermanently } from '../services/auditService';
import { useNotification } from '../context/NotificationContext';
import {
    type AuditLog,
    type AuditLogActionType,
    auditLogAPIResponseListToAuditLogList,
    type AuditLogStatus
} from "../types/AuditLog.ts";
import type {Filter} from "../types/Filter.ts";
import { useSessionStorageState } from '../hooks/useSessionStorageState';
import DataContainer from '../components/DataContainer';

const FILTERS_STORAGE_KEY = 'auditLogs.filters';

export const AuditLogs = () => {
    const { showToast, showModal } = useNotification();
    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [totalItems, setTotalItems] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [filters, setFilters] = useSessionStorageState<Filter[]>(FILTERS_STORAGE_KEY, []);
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
            setLogs(auditLogAPIResponseListToAuditLogList(result.data));
            setTotalItems(result.total);
        } catch (error) {
            console.error('Error fetching audit logs:', error);
        }
    }, [currentPage, pageSize, filters]);

    useEffect(() => {
        const doFetchLogs = ()=> {
            fetchLogs()
        }
        doFetchLogs()
    }, [fetchLogs]);

    const handleRestoreRecord = async (ids: string[], deleteLogId: string) => {
        if (isSubmitting) return;
        
        const count = ids.length;
        const message = count === 1 ? `restore record ${ids[0]}` : `restore ${count} records`;
        
        showModal({
            title: 'Confirm Restore',
            message: `Are you sure you want to ${message}?`,
            onConfirm: async () => {
                setIsSubmitting(true);
                try {
                    await restoreRecords(ids, deleteLogId);
                    showToast('Records restored successfully!');
                    await fetchLogs(); // Refresh logs to show the RESTORE action
                } catch (error) {
                    console.error('Error restoring records:', error);
                    showModal({
                        title: 'Restore Failed',
                        message: `Failed to restore records: ${(error as Error).message}`,
                        type: 'error'
                    });
                } finally {
                    setIsSubmitting(false);
                }
            }
        });
    };

    const handleRestoreColumn = async (columnName: string | undefined, deleteLogId: string) => {
        if (isSubmitting) return;
        if(columnName === undefined) {
            showModal({
                title: "Restore Failed",
                message: "Column name is missing",
                type: "error"
            })
            return
        }


        showModal({
            title: 'Confirm Restore',
            message: `Are you sure you want to restore column: ${columnName}?`,
            onConfirm: async () => {
                setIsSubmitting(true);
                try {
                    await restoreColumn(columnName, deleteLogId);
                    showToast('Records restored successfully!');
                    await fetchLogs(); // Refresh logs to show the RESTORE action
                } catch (error) {
                    console.error('Error restoring records:', error);
                    showModal({
                        title: 'Restore Failed',
                        message: `Failed to restore records: ${(error as Error).message}`,
                        type: 'error'
                    });
                } finally {
                    setIsSubmitting(false);
                }
            }
        });
    }

    const handleDelete = async (log: AuditLog) => {
        if (isSubmitting) return;

        const isRecord = log.actionType === 'DELETE';
        const target = isRecord ? 'records' : `column "${log.recordId}"`;

        showModal({
            title: 'Confirm Permanent Deletion',
            message: `Are you sure you want to permanently delete ${target}? This action cannot be undone.`,
            onConfirm: async () => {
                setIsSubmitting(true);
                try {
                    if (isRecord) {
                        await deleteRecordsPermanently(log.id);
                    } else {
                        await deleteColumnPermanently(log.id);
                    }
                    showToast(`${isRecord ? 'Records' : 'Column'} permanently deleted!`);
                    await fetchLogs();
                } catch (error) {
                    console.error('Error deleting permanently:', error);
                    showModal({
                        title: 'Delete Failed',
                        message: `Failed to delete permanently: ${(error as Error).message}`,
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
        console.log(newFilters)
        if(key == "value"){
            setCurrentPage(1);
        }
    };
    const removeFilter = (index: number) => setFilters(filters.filter((_, i) => i !== index));

    const formatData = (data: any) => {
        if (!data || typeof data !== 'object') return null;
        // Hide the internal 'restore' marker from the UI
        const filteredData = Object.entries(data).filter(([key]) => key !== 'restore' && key !== 'restored');
        if (filteredData.length === 0) return null;
        return filteredData.map(([key, value]) => (
            <div key={key}>
                {key}: {String(value)}
            </div>
        ));
    };

    const formatRecordId = (recordId: string | string[] | undefined) => {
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
                ids = [recordId.replace(/[[\]"]/g, '')];
            }
        } else if (recordId) {
            ids = [String(recordId)];
        }

        return ids;
    };

    const auditLogsFieldOptions = () =>{
        return (<>
            <option value="">Select Column</option>
            <option value="id">ID</option>
            <option value="action_type">Action Type</option>
            <option value="performed_by">User</option>
            <option value="status">Status</option>
            <option value="date">Date</option>
         </>)
    }

    const operationOptions = () => {
        return (<>
            <option value="">Select Operation</option>
            <option value=">">After</option>
            <option value="<">Before</option>
            <option value="=">On</option>
        </>)
    }

    const actionTypeOptions = () => {
        return (<>
            <option value="">Select Action Type</option>
            <option value="INSERT">INSERT</option>
            <option value="UPDATE">UPDATE</option>
            <option value="DELETE">DELETE</option>
            <option value="DROP COLUMN">DROP COLUMN</option>
            <option value="ADD COLUMN">ADD COLUMN</option>
            <option value="RESTORE">RESTORE</option>
        </>)
    }

    const statusOptions = () => {
        return (<>
            <option value="">Select status</option>
            <option value="INFO LOG">INFO LOG</option>
            <option value="RESTORED">RESTORED</option>
            <option value="EXPIRED">EXPIRED</option>
            <option value="PENDING RESTORE">PENDING RESTORE</option>
        </>)
    }

    const getActionTypeColor = (actionType: AuditLogActionType): string => {
        switch (actionType) {
            // Destructive actions (Light Red / Pink)
            case 'DELETE':
            case 'DROP COLUMN':
                return '#fee2e2'; // red-100

            // Additions & Restorations (Light Green)
            case 'INSERT':
            case 'ADD COLUMN':
                return '#dcfce7'; // green-100

            // Modifications (Light Yellow / Amber)
            case 'UPDATE':
                return '#fef3c7'; // amber-100

            // Recovery / Undoing (Light Blue)
            case 'RESTORE':
                return '#e0f2fe'; // sky-100

            default:
                return '#f3f4f6'; // gray-100
        }
    };

    const getStatusClass = (status: AuditLogStatus | undefined): string => {
        switch (status) {
            case 'RESTORED':
                return 'status-badge--success';
            case 'PENDING RESTORE':
                return 'status-badge--info';
            case 'EXPIRED':
                return 'status-badge--danger';
            case 'INFO LOG':
                return 'status-badge--neutral';
            default:
                return 'status-badge--neutral';
        }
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
                            {auditLogsFieldOptions()}
                        </select>

                        {filter.field && isDate && (
                            <select 
                                value={filter.operator} 
                                onChange={(e) => updateFilter(index, 'operator', e.target.value)}
                                style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                            >
                                {operationOptions()}
                            </select>
                        )}

                        {filter.field && (!isDate || filter.operator) && (
                            filter.field==="action_type" ? (
                                <select
                                    value={filter.value}
                                    onChange={(e) => updateFilter(index, 'value', e.target.value)}
                                    style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                >
                                    {actionTypeOptions()}
                                </select>
                            ) : (
                                filter.field==="status"
                            ) ? (
                                <select
                                    value={filter.value}
                                    onChange={(e) => updateFilter(index, 'value', e.target.value)}
                                    style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                >
                                    {statusOptions()}
                                </select>
                            ) : (
                                <input
                                    type={isDate ? 'date' : 'text'}
                                    value={filter.value}
                                    onChange={(e) => updateFilter(index, 'value', e.target.value)}
                                    placeholder="Value"
                                    style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                />
                            )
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
                                { key: 'id', label: 'id'},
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
                        {logs.map((log) => {
                            const ids = formatRecordId(log.recordId);
                            const isRestored = log.status === "RESTORED";
                            const isRestorable = log.status === "PENDING RESTORE"
                            const isExpired = log.status === "EXPIRED"

                            return (
                                <tr key={log.id}>
                                    <td style={{ width: columnWidths['id'] || '150px' }}>{log.id}</td>
                                    <td style={{ width: columnWidths['time'] || '150px' }}>{new Date(log.createdAt).toLocaleString()}</td>
                                    <td style={{ width: columnWidths['user'] || '150px', wordBreak: 'break-all' }}>{log.performedBy}</td>
                                    <td style={{ width: columnWidths['action_type'] || '150px', minWidth: '150px' }}>
                                        <span style={{ padding: '0.25rem 0.5rem', borderRadius: '0.25rem', backgroundColor: getActionTypeColor(log.actionType), fontWeight: 600, fontSize: '0.75rem' }}>
                                            {log.actionType}
                                        </span>
                                    </td>
                                    <td style={{ width: columnWidths['record_id'] || '200px', wordBreak: 'break-all' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '.4rem', alignItems: 'flex-start' }}>
                                            {ids.map((id, index) => <DataContainer key={`${id}-${index}`}>{id}</DataContainer>)}
                                        </div>
                                    </td>
                                    <td style={{ width: columnWidths['old_data'] || '200px', wordBreak: 'break-all' }}>{formatData(log.oldData)}</td>
                                    <td style={{ width: columnWidths['new_data'] || '200px', wordBreak: 'break-all' }}>{formatData(log.newData)}</td>
                                    <td style={{ width: columnWidths['status'] || '200px', wordBreak: 'break-all' }}>
                                         <span className={`status-badge ${getStatusClass(log.status)}`} style={{ fontWeight: 600, fontSize: '0.75rem' }}>
                                            {log.status}
                                        </span>
                                    </td>
                                    <td style={{ width: columnWidths['actions'] || '100px' }}>
                                        {(isRestorable || isExpired || isRestored) &&
                                            <button className="btn-action btn-approve"
                                                    onClick={() => {
                                                        if(log.actionType==='DELETE') {
                                                            handleRestoreRecord(ids, log.id)
                                                        } else if(log.actionType==='DROP COLUMN') {
                                                            handleRestoreColumn(log.recordId, log.id)
                                                        }
                                                    }}
                                                    disabled={isSubmitting || isExpired || isRestored}
                                                    style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}>
                                                {isSubmitting ? 'Restoring...' : 'Restore'}
                                            </button>
                                        }
                                        {isRestorable &&
                                            <button className="btn-action btn-reject"
                                                    onClick={() => handleDelete(log)}
                                                    disabled={isSubmitting}
                                                    style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem', marginLeft: '0.25rem' }}>
                                                {isSubmitting ? 'Deleting...' : 'Delete'}
                                            </button>
                                        }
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
                    <select value={pageSize} onChange={(e) => { setPageSize(Number.parseInt(e.target.value)); setCurrentPage(1); }} style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem' }}>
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
