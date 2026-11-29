import { useCallback, useEffect, useRef, useState } from 'react';
import ActionButton from '../components/ActionButton';
import FormInput from '../components/form/FormInput.tsx';
import FormDropdown from '../components/form/FormDropdown.tsx';
import FormModal from '../components/form/FormModal.tsx';
import {
    createCollectionPoint, deleteCollectionPoint, getCollectionPoints, getPointAssignments,
    searchAssignableUsers, updateCollectionPointData,
    type AssignableUser, type CollectionPoint, type NewCollectionPoint,
} from '../services/collectionService';

const initialForm: NewCollectionPoint = { name: '', capacityLitres: 660, fillLevel: 0 };

export default function CollectionPoint() {
    const [points, setPoints] = useState<CollectionPoint[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [modalError, setModalError] = useState('');
    const [editing, setEditing] = useState<CollectionPoint | null>(null);
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState<NewCollectionPoint>(initialForm);
    const [selectedUsers, setSelectedUsers] = useState<AssignableUser[]>([]);
    const [matches, setMatches] = useState<AssignableUser[]>([]);
    const [query, setQuery] = useState('');
    const [chosenId, setChosenId] = useState('');
    const [searching, setSearching] = useState(false);
    const [assignmentsLoaded, setAssignmentsLoaded] = useState(true);
    const formRef = useRef<HTMLFormElement>(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        try { setPoints(await getCollectionPoints()); setError(''); }
        catch (err) { setError((err as Error).message); }
        finally { setLoading(false); }
    }, []);
    useEffect(() => { void refresh(); }, [refresh]);

    const clearModal = () => {
        setEditing(null);
        setCreating(false);
        setSelectedUsers([]);
        setQuery('');
        setMatches([]);
        setChosenId('');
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

    useEffect(() => {
        if ((!creating && !editing) || query.trim().length < 2) return;
        let active = true;
        setSearching(true);
        const timer = window.setTimeout(() => {
            void searchAssignableUsers(query.trim())
                .then(users => { if (active) { setMatches(users); setChosenId(''); setModalError(''); } })
                .catch((err: Error) => { if (active) setModalError(err.message); })
                .finally(() => { if (active) setSearching(false); });
        }, 300);
        return () => { active = false; window.clearTimeout(timer); };
    }, [creating, editing, query]);

    const available = matches.filter(user => !selectedUsers.some(selected => selected.id === user.id));

    const save = async () => {
        if (busy || !assignmentsLoaded) return false;
        setBusy(true);
        setModalError('');
        try {
            const userIds = selectedUsers.map(user => user.id);
            if (editing) {
                await updateCollectionPointData(editing.id, { name: form.name, capacityLitres: form.capacityLitres, userIds });
            } else {
                await createCollectionPoint({ ...form, userIds });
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
                <thead><tr><th>Collection point</th><th>Capacity (litres)</th><th>Fill level</th><th>Status</th><th>Readiness</th><th>Actions</th></tr></thead>
                <tbody>{points.map(point => <tr key={point.id}>
                    <td>{point.name}</td><td>{point.capacityLitres ?? '—'}</td>
                    <td><progress value={point.fillLevel} max={100} aria-label={`${point.name} fill level`} /> {point.fillLevel}%</td>
                    <td>{point.status}</td><td>{point.readyForCollection ? 'Ready' : point.notReadyReason ? `Not ready — ${point.notReadyReason}` : 'Not ready'}</td>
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
            <h4>Assigned PTJ users</h4>
            {selectedUsers.length ? <ul className="collection-selected-users">{selectedUsers.map(user => <li key={user.id} className="collection-assignment-row">
                <span>{user.email} <small>({user.id})</small></span>
                <button type="button" disabled={busy} onClick={() => setSelectedUsers(previous => previous.filter(item => item.id !== user.id))}>Remove</button>
            </li>)}</ul> : <p>No PTJ users selected.</p>}
            <FormInput id="ptj-search" label="Search PTJ users by email or ID" type="search" value={query}
                onChange={event => { setQuery(event.target.value); setMatches([]); setChosenId(''); }}
                placeholder="Enter at least 2 characters" />
            {searching && <p>Searching...</p>}
            {query.trim().length >= 2 && !searching && (available.length ? <>
                <FormDropdown id="ptj-result" label="Search results" value={chosenId} onChange={event => setChosenId(event.target.value)}
                    options={[{ value: '', label: 'Select a PTJ user' }, ...available.map(user => ({ value: user.id, label: `${user.email} (${user.id})` }))]} />
                <button type="button" disabled={busy || !chosenId} onClick={() => {
                    const user = available.find(item => item.id === chosenId);
                    if (user) setSelectedUsers(previous => [...previous, user]);
                    setChosenId('');
                }}>Add PTJ user</button>
            </> : <p>No unselected PTJ users found.</p>)}
            <p>Assignment changes are saved when you {editing ? 'save changes' : 'create the point'}.</p>
        </FormModal>}
    </div>;
}
