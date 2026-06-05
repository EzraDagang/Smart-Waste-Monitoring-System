import { useState, useEffect } from 'react';
import { getAuditLogs } from '../services/auditService';

export const AuditLogs = () => {
    const [logs, setLogs] = useState([]);

    useEffect(() => {
        const fetchLogs = async () => {
            try {
                const data = await getAuditLogs();
                setLogs(data);
            } catch (error) {
                console.error('Error fetching audit logs:', error);
            }
        };
        fetchLogs();
    }, []);

    const formatData = (data: any) => {
        if (!data || typeof data !== 'object') return null;
        return Object.entries(data).map(([key, value]) => (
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
                // Try parsing as JSON if it looks like an array string
                if (recordId.startsWith('[') && recordId.endsWith(']')) {
                    ids = JSON.parse(recordId);
                } else {
                    ids = [recordId];
                }
            } catch {
                // If parsing fails, treat the whole string as a single ID
                ids = [recordId.replace(/[\[\]"]/g, '')];
            }
        } else if (recordId) {
            ids = [String(recordId)];
        }

        return ids.map((id, index) => <div key={index}>{id}</div>);
    };

    return (
        <div className="page-content">
            <h1>Audit Logs</h1>
            <table className="data-table">
                <thead>
                    <tr>
                        <th>Time</th>
                        <th>User</th>
                        <th>Action</th>
                        <th>Record ID</th>
                        <th>Old Data</th>
                        <th>New Data</th>
                    </tr>
                </thead>
                <tbody>
                    {logs.map((log: any) => (
                        <tr key={log.id}>
                            <td>{new Date(log.created_at).toLocaleString()}</td>
                            <td>{log.performed_by}</td>
                            <td>{log.action_type}</td>
                            <td>{formatRecordId(log.record_id)}</td>
                            <td>{formatData(log.old_data)}</td>
                            <td>{formatData(log.new_data)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

export default AuditLogs;
