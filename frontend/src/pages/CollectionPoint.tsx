import { useCallback, useEffect, useRef, useState } from 'react';
import ActionButton from '../components/ActionButton';
import DataContainer from '../components/DataContainer';
import FormInput from '../components/form/FormInput.tsx';
import FormModal from '../components/form/FormModal.tsx';
import FormSearch, { type FormSearchOption } from '../components/form/FormSearch.tsx';
import SelectedList from '../components/form/SelectedList.tsx';
import { useAuth } from '../context/AuthContext';
import {
    createCollectionPoint, deleteCollectionPoint, getAllPointAssignments, getCollectionPoints, getPointAssignments,
    searchAssignableUsers, updateCollectionPointData,
    type AssignableUser, type CollectionPoint, type NewCollectionPoint, type PointAssignment,
} from '../services/collectionService';

const initialForm: NewCollectionPoint = { name: '', capacityLitres: 660, fillLevel: 0 };
const searchPtjUsers = async (query: string): Promise<FormSearchOption[]> =>
    (await searchAssignableUsers(query)).map(user => ({ id: user.id, label: user.email }));

export default function CollectionPoint() {
    const { role } = useAuth();
    const canManageAssignments = role === 'super_admin';
    const [points, setPoints] = useState<CollectionPoint[]>([]);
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
        setForm({ name: point.name, capacityLitres: point.capacityLitres ?? 660, fillLevel: point.fillLevel });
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
                await updateCollectionPointData(editing.id, { name: form.name, capacityLitres: form.capacityLitres, userIds: selectedUsers.map(user => user.id) });
            } else {
                await createCollectionPoint({ ...form, userIds: selectedUsers.map(user => user.id) });
            }
            clearModal();
            await refresh();
        } catch (err) {
            setModalError((err as Error).message);
            return false;
        } finally { setBusy(false); }
    };

    const remove = async (point: CollectionPoint) => {
        await deleteCollectionPoint(point.id);
        await refresh();
    };

    return <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
        <h2 className="green-header">Collection Points</h2>
        <div style={{ marginBottom: '1rem' }}>
            <ActionButton actionType="approve" actionName="Open collection point form" action={openCreate}>Add Collection Point</ActionButton>
        </div>
        {error && <p role="alert">{error} <ActionButton actionName="Refresh collection points" action={refresh}>Retry</ActionButton></p>}
        {loading ? <p>Loading collection points...</p> : !error && (points.length ? <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%' }}>
                <thead><tr><th>Collection point</th><th>Capacity (litres)</th><th>Fill level</th><th>Status</th><th>Readiness</th>{canManageAssignments && <th>Assigned PTJs</th>}<th>Actions</th></tr></thead>
                <tbody>{points.map(point => <tr key={point.id}>
                    <td>{point.name}</td><td>{point.capacityLitres ?? '—'}</td>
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
                        <ActionButton size="small" actionName={`Edit ${point.name}`} action={() => openEdit(point)}>Edit</ActionButton>
                        <ActionButton actionType="reject" size="small" disabled={busy} actionName={`Delete ${point.name}`} action={() => remove(point)}
                            confirmationMessage={`Delete this collection point permanently: ${point.name}`} countdownSeconds={3}>Delete</ActionButton>
                    </div></td>
                </tr>)}</tbody>
            </table>
        </div> : <p>No collection points available.</p>)}
        {(creating || editing) && <FormModal title={editing ? `Edit ${editing.name}` : 'Add Collection Point'} formRef={formRef}
            busy={busy || !assignmentsLoaded} submitActionName={editing ? 'Save collection point' : 'Create collection point'}
            submitLabel={editing ? 'Save changes' : 'Create'} onSubmit={save} onCancel={clearModal}>
            {modalError && <p role="alert">{modalError}</p>}
            <FormInput id="collection-name" label="Collection Point Name" required type="text" value={form.name}
                onChange={event => setForm(previous => ({ ...previous, name: event.target.value }))} />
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
