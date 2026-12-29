import { useCallback, useEffect, useRef, useState } from 'react';
import ActionButton from '../components/ActionButton';
import DataContainer from '../components/DataContainer';
import FormInput from '../components/form/FormInput.tsx';
import FormModal from '../components/form/FormModal.tsx';
import FormSearch, { type FormSearchOption } from '../components/form/FormSearch.tsx';
import SelectedList from '../components/form/SelectedList.tsx';
import { useAuth } from '../context/AuthContext';
import { useCollectionPoints } from '../hooks/useCollectionPoint.ts';
import {
    activateCollectionPoint, createCollectionPoint, deactivateCollectionPoint, getAllPointAssignments, getCollectionPoints,
    getDeactivationKpiTargets, getPointAssignments,
    searchAssignableUsers, updateCollectionPointData,
    type AssignableUser, type CollectionPoint, type NewCollectionPoint, type PointAssignment,
} from '../services/collectionService';

const initialForm: NewCollectionPoint = { name: '', label: '', capacityLitres: 660, fillLevel: 0 };
const searchPtjUsers = async (query: string): Promise<FormSearchOption[]> =>
    (await searchAssignableUsers(query)).map(user => ({ id: user.id, label: user.email }));

export default function CollectionPoint() {
    const { sync } = useCollectionPoints();
    const { role } = useAuth();
    const canManageAssignments = role === 'super_admin';
    const [points, setPoints] = useState<CollectionPoint[]>([]);
    const [activeTab, setActiveTab] = useState<'active' | 'deactivated'>('active');
    const [assignments, setAssignments] = useState<PointAssignment[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [modalError, setModalError] = useState('');
    const [editing, setEditing] = useState<CollectionPoint | null>(null);
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState<NewCollectionPoint>(initialForm);
    const [selectedUsers, setSelectedUsers] = useState<AssignableUser[]>([]);
    const [assignmentsLoaded, setAssignmentsLoaded] = useState(true);
    const formRef = useRef<HTMLFormElement>(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            const [allPoints, allAssignments] = await Promise.all([
                getCollectionPoints(),
                canManageAssignments ? getAllPointAssignments() : Promise.resolve([]),
            ]);
            setPoints(allPoints);
            setAssignments(allAssignments);
            setError('');
        }
        catch (err) { setError((err as Error).message); }
        finally { setLoading(false); }
    }, [canManageAssignments]);
    useEffect(() => {
        const doRefresh = () => {
            void refresh()
        }
        doRefresh()
    }, [refresh]);

    const clearModal = () => {
        setEditing(null);
        setCreating(false);
        setSelectedUsers([]);
        setModalError('');
        setAssignmentsLoaded(true);
    };

    const openCreate = () => {
        clearModal();
        setForm(initialForm);
        setCreating(true);
    };

    const openEdit = async (point: CollectionPoint) => {
        clearModal();
        setEditing(point);
        setAssignmentsLoaded(false);
        setForm({ name: point.name, label: point.label, capacityLitres: point.capacityLitres ?? 660, fillLevel: point.fillLevel });
        setBusy(true);
        try { setSelectedUsers(await getPointAssignments(point.id)); setAssignmentsLoaded(true); }
        catch (err) { setModalError((err as Error).message); }
        finally { setBusy(false); }
    };

    const save = async () => {
        if (busy || !assignmentsLoaded) return false;
        setBusy(true);
        setModalError('');
        try {
            if (editing) {
                await updateCollectionPointData(editing.id, { name: form.name, label: form.label, capacityLitres: form.capacityLitres, userIds: selectedUsers.map(user => user.id) });
            } else {
                await createCollectionPoint({ ...form, userIds: selectedUsers.map(user => user.id) });
            }
            sync();
            clearModal();
            await refresh();
        } catch (err) {
            setModalError((err as Error).message);
            return false;
        } finally { setBusy(false); }
    };

    const changeActiveState = async (point: CollectionPoint) => {
        setBusy(true);
        try {
            await (point.isActive ? deactivateCollectionPoint(point.id) : activateCollectionPoint(point.id));
            sync();
            await refresh();
        } finally { setBusy(false); }
    };

    const prepareDeactivation = async (point: CollectionPoint) => {
        const targets = await getDeactivationKpiTargets(point.id);
        if (!targets.length) return null;
        return <>
            <h4 style={{ margin: '0 0 0.5rem', fontSize: '1rem', fontWeight: 600 }}>KPI targets that will be archived</h4>
            <ul style={{ margin: 0, paddingInlineStart: '1.25rem' }}>
                {targets.map(target => <li key={target.id}>{target.title}</li>)}
            </ul>
        </>;
    };

    const tabStyle = (tab: 'active' | 'deactivated') => ({
        padding: '0.75rem 1.5rem', cursor: 'pointer', borderBottom: activeTab === tab ? '3px solid var(--sidebar-primary)' : '3px solid transparent',
        color: activeTab === tab ? 'var(--sidebar-primary)' : 'var(--text)', fontWeight: activeTab === tab ? 600 : 400, backgroundColor: 'transparent',
        borderTop: 'none', borderLeft: 'none', borderRight: 'none', fontSize: '1rem', transition: 'all 0.2s ease'
    });
    const visiblePoints = points.filter(point => point.isActive === (activeTab === 'active'));

    return <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
        <h2 className="green-header">Collection Points</h2>
        <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border)', marginBottom: '2rem' }}>
            <button style={tabStyle('active')} onClick={() => setActiveTab('active')}>Active</button>
            <button style={tabStyle('deactivated')} onClick={() => setActiveTab('deactivated')}>Deactivated</button>
        </div>
        {activeTab === 'active' && <div style={{ marginBottom: '1rem' }}>
            <ActionButton actionType="approve" actionName="Open collection point form" action={openCreate}>Add Collection Point</ActionButton>
        </div>}
        {error && <p role="alert">{error} <ActionButton actionName="Refresh collection points" action={refresh}>Retry</ActionButton></p>}
        {loading ? <p>Loading collection points...</p> : !error && (visiblePoints.length ? <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%' }}>
                <thead><tr><th>#</th><th>Collection point</th><th>Capacity (litres)</th><th>Fill level</th><th>Status</th><th>Readiness</th>{canManageAssignments && <th>Assigned PTJs</th>}<th>Actions</th></tr></thead>
                <tbody>{visiblePoints.map((point, index) => <tr key={point.id}>
                    <td>{index + 1}</td><td>{point.name}</td><td>{point.capacityLitres ?? '—'}</td>
                    <td><progress value={point.fillLevel} max={100} aria-label={`${point.name} fill level`} /> {point.fillLevel}%</td>
                    <td>{point.status}</td><td>{point.readyForCollection ? 'Ready' : point.notReadyReason ? `Not ready — ${point.notReadyReason}` : 'Not ready'}</td>
                    {canManageAssignments && <td>
                        {assignments.filter(item => String(item.collectionPointId) === point.id).length ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '.4rem', alignItems: 'flex-start' }}>
                                {assignments.filter(item => String(item.collectionPointId) === point.id).map(item => (
                                    <DataContainer key={item.id}>{item.email}</DataContainer>
                                ))}
                            </div>
                        ) : '—'}
                    </td>}
                    <td><div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
                        {point.isActive ? <>
                            <ActionButton size="small" disabled={busy} actionName={`Edit ${point.name}`} action={() => openEdit(point)}>Edit</ActionButton>
                            <ActionButton actionType="reject" size="small" disabled={busy} actionName={`Deactivate ${point.name}`} action={() => changeActiveState(point)}
                                pendingLabel="Checking KPI targets…" prepareConfirmation={() => prepareDeactivation(point)}
                                confirmationMessage={`Deactivate this collection point: ${point.name}?`}>Deactivate</ActionButton>
                        </> : <ActionButton actionType="approve" size="small" disabled={busy} actionName={`Activate ${point.name}`}
                            action={() => changeActiveState(point)}>Activate</ActionButton>}
                    </div></td>
                </tr>)}</tbody>
            </table>
        </div> : <p>No {activeTab === 'active' ? 'active' : 'deactivated'} collection points available.</p>)}
        {(creating || editing) && <FormModal title={editing ? `Edit ${editing.name}` : 'Add Collection Point'} formRef={formRef}
            busy={busy || !assignmentsLoaded} submitActionName={editing ? 'Save collection point' : 'Create collection point'}
            submitLabel={editing ? 'Save changes' : 'Create'} onSubmit={save} onCancel={clearModal}>
            {modalError && <p role="alert">{modalError}</p>}
            <FormInput id="collection-name" label="Collection Point Name" required type="text" value={form.name}
                onChange={event => setForm(previous => ({ ...previous, name: event.target.value }))} />
            <FormInput id="collection-label" label="Collection Point Label" required type="text" value={form.label}
                onChange={event => setForm(previous => ({ ...previous, label: event.target.value }))} />
            <FormInput id="collection-capacity" label="Capacity (litres)" required type="number" min={1} value={form.capacityLitres}
                onChange={event => setForm(previous => ({ ...previous, capacityLitres: Number(event.target.value) }))} />
            {!editing && <FormInput id="collection-fill" label="Initial fill level (%)" required type="number" min={0} max={100} value={form.fillLevel}
                onChange={event => setForm(previous => ({ ...previous, fillLevel: Number(event.target.value) }))} />}
            <FormSearch key={editing?.id ?? 'new'} id="collection-ptj-search" label="Search PTJ" singleOption={false}
                disabled={!assignmentsLoaded || busy}
                placeholder="Search PTJ users" disabledMessage="Loading assigned PTJ users..."
                loadingMessage="Loading PTJ users..." emptyMessage="No unselected PTJ users found."
                addActionName="Add PTJ user"
                selectedOptions={selectedUsers.map(user => ({ id: user.id, label: user.email }))}
                searchFunction={searchPtjUsers}
                onAdd={option => setSelectedUsers(previous => [...previous, { id: option.id, email: option.label }])} />
            <SelectedList id="collection-ptj-selected" label="Assigned PTJ users"
                loading={!assignmentsLoaded}
                loadingMessage="Loading assigned PTJ users..." emptyMessage="No PTJ users selected."
                selectedOptions={selectedUsers.map(user => ({ id: user.id, label: user.email }))}
                onRemove={option => setSelectedUsers(previous => previous.filter(user => user.id !== option.id))} />
        </FormModal>}
    </div>;
}
