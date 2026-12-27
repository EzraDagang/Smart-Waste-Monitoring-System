import React, { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { useSessionStorageState } from '../hooks/useSessionStorageState';
import { ApiError } from '../services/apiFetch';
import * as userApiService from '../services/userService';
import * as configService from '../services/configService';
import { useNotification } from '../context/NotificationContext';
import { getRolePages } from '../constants/navigation';
import { DEFAULT_ROLE_PERMISSIONS } from '../constants/permissions.ts';
import FilterDropdown from '../components/filter/FilterDropdown';
import FilterValueInput from '../components/filter/FilterValueInput';
import UnsavedChangesDialog from '../components/UnsavedChangesDialog';

type Account = { id: string; email: string; role: string };
type Role = { name: string; value: string; permissions: string[] };
const adminRoleNames = { super_admin: 'UMZWC Super Admin', admin: 'UMZWC Admin' } as const;
const defaultRoles: Role[] = [
    { name: adminRoleNames.super_admin, value: 'super_admin', permissions: [...DEFAULT_ROLE_PERMISSIONS.super_admin] },
    { name: adminRoleNames.admin, value: 'admin', permissions: [...DEFAULT_ROLE_PERMISSIONS.admin] },
    { name: 'PTJ', value: 'ptj', permissions: [...DEFAULT_ROLE_PERMISSIONS.ptj] }
];

async function loadRoles(): Promise<Role[]> {
    try {
        const data = await configService.getConfig('role_permissions');
        return Array.isArray(data) ? data : defaultRoles;
    } catch (error) {
        if (error instanceof ApiError && error.statusCode === 404) return defaultRoles;
        throw error;
    }
}

export const ManageAccounts: React.FC = () => {
    const { showToast, showModal } = useNotification();
    const { user, role } = useAuth();
    const client = useQueryClient();
    const viewKey = `account-settings.view.${user?.id}`;
    const [activeTab, setActiveTab] = useSessionStorageState<'accounts' | 'roles'>(viewKey + '.tab', 'accounts');
    const [accountSearch, setAccountSearch] = useSessionStorageState(viewKey + '.search', '');
    const [roleFilter, setRoleFilter] = useSessionStorageState(viewKey + '.role', '');
    const queryOptions = { staleTime: 60_000, retry: false, enabled: Boolean(user && role) };
    const accountsQuery = useQuery<Account[]>({
        ...queryOptions,
        queryKey: ['account-settings', 'accounts', user?.id, role],
        queryFn: userApiService.fetchAllAccounts,
        enabled: queryOptions.enabled && activeTab === 'accounts',
    });
    const rolesQuery = useQuery({
        ...queryOptions,
        queryKey: ['account-settings', 'roles', user?.id, role],
        queryFn: loadRoles,
    });
    const accounts = accountsQuery.data ?? [];
    const [roleDraft, setRoleDraft] = useState<Role[] | null>(null);
    const rolesData = roleDraft ?? rolesQuery.data ?? defaultRoles;
    const [pendingAction, setPendingAction] = useState<'permissions' | 'create' | 'update' | 'delete' | null>(null);
    const isLoading = pendingAction !== null;
    const [actionError, setErrorMessage] = useState<string | null>(null);
    const errorMessage = actionError ?? rolesQuery.error?.message ??
        (activeTab === 'accounts' ? accountsQuery.error?.message : null);

    // State for Permissions (Roles Tab)
    const [selectedRoleForPerms, setSelectedRoleForPerms] = useState<string | null>(null);
    const [isPermissionsOpen, setIsPermissionsOpen] = useState(false);

    // State for Creating Account
    const [isCreateAccountOpen, setIsCreateAccountOpen] = useState(false);
    const [newAccount, setNewAccount] = useState({ email: '', role: 'ptj' });
    const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);
    const [copySuccess, setCopySuccess] = useState(false);

    // State for Managing Existing Account
    const [isManageAccountOpen, setIsManageAccountOpen] = useState(false);
    const [selectedAccount, setSelectedAccount] = useState<any>(null);
    const [originalAccount, setOriginalAccount] = useState<Account | null>(null);
    const [showUnsavedChanges, setShowUnsavedChanges] = useState(false);
    const accountForm = useRef<HTMLFormElement>(null);
    const hasAccountChanges = Boolean(selectedAccount && originalAccount && (
        selectedAccount.email !== originalAccount.email || selectedAccount.role !== originalAccount.role
    ));

    const togglePermission = (roleValue: string, perm: string) => {
        setRoleDraft(prev => (prev ?? rolesData).map(role => {
            if (role.value === roleValue) {
                const hasPerm = role.permissions.includes(perm);
                const newPerms = hasPerm 
                    ? role.permissions.filter((p: string) => p !== perm)
                    : [...role.permissions, perm];
                return { ...role, permissions: newPerms };
            }
            return role;
        }));
    };

    const handleSavePermissions = async () => {
        setPendingAction('permissions');
        try {
            await configService.updateConfig('role_permissions', rolesData);
            await client.cancelQueries({ queryKey: ['account-settings', 'roles'] });
            client.setQueriesData({ queryKey: ['account-settings', 'roles'] }, rolesData);
            showToast('Permissions saved successfully!');
            closePermissions();
        } catch (error: any) {
            setErrorMessage(error.message);
        } finally {
            setPendingAction(null);
        }
    };

    const openPermissions = (roleValue: string) => {
        setRoleDraft(rolesData);
        setSelectedRoleForPerms(roleValue);
        setIsPermissionsOpen(true);
    };

    const closePermissions = () => {
        setIsPermissionsOpen(false);
        setSelectedRoleForPerms(null);
        setRoleDraft(null);
    };

    const closeCreateAccount = () => {
        setIsCreateAccountOpen(false);
        setGeneratedPassword(null);
        setNewAccount({ email: '', role: 'ptj' });
        setCopySuccess(false);
    };

    const openManageAccount = (account: Account) => {
        setErrorMessage(null);
        setOriginalAccount({ ...account });
        setSelectedAccount({ ...account });
        setIsManageAccountOpen(true);
    };

    const closeManageAccount = () => {
        setShowUnsavedChanges(false);
        setIsManageAccountOpen(false);
    };

    const requestCloseManageAccount = () => {
        if (isLoading) return;
        if (hasAccountChanges) {
            setShowUnsavedChanges(true);
        } else {
            closeManageAccount();
        }
    };

    const handleCreateAccount = async (e: React.FormEvent) => {
        e.preventDefault();
        setPendingAction('create');
        setErrorMessage(null);
        
        try {
            const { temporaryPassword } = await userApiService.provisionAccount(newAccount);
            setGeneratedPassword(temporaryPassword);
        } catch (error: any) {
            setErrorMessage(error.message);
        } finally {
            setPendingAction(null);
        }
    };

    const handleAccountError = (error: Error) => {
        if (error instanceof ApiError && error.errorType === 'LAST_SUPER_ADMIN') {
            showModal({ title: 'UMZWC Super Admin required', message: error.message, type: 'warning' });
            return;
        }
        setErrorMessage(error.message);
    };

    const handleUpdateAccount = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!hasAccountChanges || isLoading) return;
        setPendingAction('update');
        setErrorMessage(null);
        try {
            await userApiService.updateAccount(selectedAccount.id, { 
                email: selectedAccount.email, 
                role: selectedAccount.role 
            });
            closeManageAccount();
        } catch (error: any) {
            setShowUnsavedChanges(false);
            handleAccountError(error);
        } finally {
            setPendingAction(null);
        }
    };

    const handleDeleteAccount = async () => {
        if (!selectedAccount) return;
        
        showModal({
            title: 'Confirm Delete',
            message: `Are you sure you want to delete account: ${selectedAccount.email}?`,
            type: 'warning',
            confirmText: 'Delete Account',
            onConfirm: async () => {
                setPendingAction('delete');
                setErrorMessage(null);
                try {
                    await userApiService.deleteAccount(selectedAccount.id);
                    setIsManageAccountOpen(false);
                } catch (error: any) {
                    handleAccountError(error);
                } finally {
                    setPendingAction(null);
                }
            }
        });
    };

    const copyToClipboard = () => {
        if (generatedPassword) {
            navigator.clipboard.writeText(generatedPassword);
            setCopySuccess(true);
            setTimeout(() => setCopySuccess(false), 2000);
        }
    };

    const formatRole = (roleValue: string) => {
        if (roleValue === 'super_admin' || roleValue === 'admin') return adminRoleNames[roleValue];
        return rolesData.find(r => r.value === roleValue)?.name || roleValue;
    };

    const roleValues = new Set<string>([
        ...rolesData.map(role => role.value),
        ...accounts.map(account => account.role),
        roleFilter,
    ]);
    const roleOptions = [
        { value: '', label: 'All roles' },
        ...Array.from(roleValues).filter(Boolean).map(value => ({ value, label: formatRole(value) })),
    ];
    const searchTerm = accountSearch.trim().toLowerCase();
    const filteredAccounts = accounts.filter(account =>
        (!roleFilter || account.role === roleFilter) &&
        account.email.toLowerCase().includes(searchTerm)
    );

    const tabStyle = (tab: 'accounts' | 'roles') => ({
        padding: '0.75rem 1.5rem',
        cursor: 'pointer',
        borderBottom: activeTab === tab ? '3px solid var(--sidebar-primary)' : '3px solid transparent',
        color: activeTab === tab ? 'var(--sidebar-primary)' : 'var(--text)',
        fontWeight: activeTab === tab ? 600 : 400,
        backgroundColor: 'transparent',
        borderTop: 'none',
        borderLeft: 'none',
        borderRight: 'none',
        fontSize: '1rem',
        transition: 'all 0.2s ease'
    });

    const permissionRole = rolesData.find(role => role.value === selectedRoleForPerms);

    return (
        <div className="dashboard-card" style={{ position: 'relative' }}>
            {/* Error Message Display */}
            {errorMessage && !isManageAccountOpen && (
                <div style={{ padding: '1rem', marginBottom: '1rem', backgroundColor: '#fee2e2', color: '#b91c1c', borderRadius: '0.5rem', border: '1px solid #fecaca' }}>
                    Error: {errorMessage}
                </div>
            )}

            {/* Tab Navigation */}
            <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border)', marginBottom: '2rem' }}>
                <button style={tabStyle('accounts')} onClick={() => setActiveTab('accounts')}>Accounts</button>
                <button style={tabStyle('roles')} onClick={() => setActiveTab('roles')}>Roles</button>
            </div>

            {/* Tab Content */}
            <div className="tab-content">
                {activeTab === 'accounts' && (
                    <div id="accounts-section">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <h3 className="green-header" style={{ margin: 0 }}>Account Management</h3>
                            <button className="btn-action btn-approve" style={{ border: 'none' }} onClick={() => setIsCreateAccountOpen(true)}>
                                + Create Account
                            </button>
                        </div>
                        
                        {(isLoading || accountsQuery.isPending) && !isManageAccountOpen && !isCreateAccountOpen ? (
                            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text)', opacity: 0.5 }}>Loading accounts...</div>
                        ) : (
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                <span>Account</span>
                                                <FilterValueInput
                                                    type="search"
                                                    value={accountSearch}
                                                    onChange={event => setAccountSearch(event.target.value)}
                                                    placeholder="Search accounts"
                                                    aria-label="Search accounts by email"
                                                    style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', fontSize: '0.8125rem', color: 'var(--text)', backgroundColor: 'var(--card)' }}
                                                />
                                            </div>
                                        </th>
                                        <th>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                <span>Role</span>
                                                <FilterDropdown
                                                    options={roleOptions}
                                                    value={roleFilter}
                                                    onChange={setRoleFilter}
                                                    ariaLabel="Filter accounts by role"
                                                    style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', fontSize: '0.8125rem' }}
                                                />
                                            </div>
                                        </th>
                                        <th style={{ textAlign: 'right' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredAccounts.map(acc => (
                                        <tr key={acc.id}>
                                            <td style={{ fontWeight: 500 }}>{acc.email}</td>
                                            <td>{formatRole(acc.role)}</td>
                                            <td style={{ textAlign: 'right' }}>
                                                <button className="btn-action" onClick={() => openManageAccount(acc)}>
                                                    Manage Account
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                    {filteredAccounts.length === 0 && (
                                        <tr>
                                            <td colSpan={3} style={{ textAlign: 'center', padding: '2rem', opacity: 0.5 }}>
                                                {roleFilter || searchTerm ? 'No accounts match your filters.' : 'No accounts found.'}
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        )}
                    </div>
                )}

                {activeTab === 'roles' && (
                    <div id="roles-section">
                        <h3 className="green-header">Role Configuration</h3>
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Role</th>
                                    <th style={{ textAlign: 'right' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rolesData.map(role => (
                                    <tr key={role.value}>
                                        <td style={{ fontWeight: 600 }}>{formatRole(role.value)}</td>
                                        <td style={{ textAlign: 'right' }}>
                                            <button className="btn-action" disabled={!rolesQuery.data} onClick={() => openPermissions(role.value)}>
                                                Manage Permissions
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Common Styles for Panels */}
            <style>{`
                @keyframes slideIn {
                    from { transform: translateX(100%); }
                    to { transform: translateX(0); }
                }
                .slide-panel {
                    position: fixed;
                    top: 0;
                    right: 0;
                    bottom: 0;
                    width: 400px;
                    background-color: var(--card);
                    box-shadow: -4px 0 15px rgba(0,0,0,0.1);
                    z-index: 1000;
                    padding: 2rem;
                    display: flex;
                    flex-direction: column;
                    border-left: 1px solid var(--border);
                    animation: slideIn 0.3s ease-out;
                }
                .overlay {
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background-color: rgba(0,0,0,0.3);
                    z-index: 999;
                }
            `}</style>

            {/* Manage Account Panel */}
            {isManageAccountOpen && (
                <>
                    <div className="overlay" onClick={requestCloseManageAccount} />
                    <div className="slide-panel">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                            <h2 className="green-header" style={{ margin: 0 }}>Manage Account</h2>
                            <button onClick={requestCloseManageAccount} disabled={isLoading} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer', color: 'var(--text)' }}>✕</button>
                        </div>
                        {actionError && <p role="alert">{actionError}</p>}
                        <form ref={accountForm} onSubmit={handleUpdateAccount} onInvalid={() => setShowUnsavedChanges(false)} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                            <div className="form-group">
                                <label className="form-label">Account (Email)</label>
                                <input 
                                    type="email" required className="form-input"
                                    value={selectedAccount?.email || ''}
                                    onChange={(e) => setSelectedAccount({ ...selectedAccount, email: e.target.value })}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Assign Role</label>
                                <select 
                                    className="form-input" value={selectedAccount?.role || ''}
                                    onChange={(e) => setSelectedAccount({ ...selectedAccount, role: e.target.value })}
                                    style={{ appearance: 'auto' }}
                                >
                                    <option value="ptj">PTJ</option>
                                    <option value="admin">{formatRole('admin')}</option>
                                    <option value="super_admin">{formatRole('super_admin')}</option>
                                </select>
                            </div>
                            <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <button type="submit" disabled={isLoading || !hasAccountChanges} className="btn-action btn-approve" style={{ width: '100%', border: 'none', padding: '12px' }}>
                                    {pendingAction === 'update' ? 'Updating...' : 'Update Role'}
                                </button>
                                <button type="button" disabled={isLoading} onClick={handleDeleteAccount} className="btn-action btn-reject" style={{ width: '100%', border: 'none', padding: '12px' }}>
                                    {pendingAction === 'delete' ? 'Deleting...' : 'Delete Account'}
                                </button>
                            </div>
                        </form>
                    </div>
                    {showUnsavedChanges && (
                        <UnsavedChangesDialog
                            title="Save Account Changes?"
                            message="You have unsaved changes to this account. What would you like to do before leaving?"
                            saving={pendingAction === 'update'}
                            onSave={() => accountForm.current?.requestSubmit()}
                            onDiscard={closeManageAccount}
                            onCancel={() => setShowUnsavedChanges(false)}
                        />
                    )}
                </>
            )}

            {/* Create Account Panel */}
            {isCreateAccountOpen && (
                <>
                    <div className="overlay" onClick={closeCreateAccount} />
                    <div className="slide-panel">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                            <h2 className="green-header" style={{ margin: 0 }}>
                                {generatedPassword ? 'Account Provisioned' : 'Create New Account'}
                            </h2>
                            <button onClick={closeCreateAccount} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer', color: 'var(--text)' }}>✕</button>
                        </div>

                        {generatedPassword ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                                <div style={{ padding: '1.5rem', backgroundColor: 'var(--accent-bg)', borderRadius: '0.5rem', border: '1px solid var(--accent-border)' }}>
                                    <p style={{ margin: '0 0 1rem 0', fontWeight: 600, color: 'var(--accent)' }}>Success! Please share these credentials:</p>
                                    
                                    <label className="form-label" style={{ fontSize: '0.75rem', opacity: 0.6 }}>Email</label>
                                    <p style={{ margin: '0 0 1rem 0', fontWeight: 500 }}>{newAccount.email}</p>

                                    <label className="form-label" style={{ fontSize: '0.75rem', opacity: 0.6 }}>Temporary Password</label>
                                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                        <code style={{ flex: 1, padding: '0.5rem', backgroundColor: 'white', borderRadius: '0.25rem', border: '1px solid var(--border)', fontSize: '1rem' }}>
                                            {generatedPassword}
                                        </code>
                                        <button 
                                            onClick={copyToClipboard}
                                            style={{ padding: '0.5rem', borderRadius: '0.25rem', border: '1px solid var(--accent)', backgroundColor: 'transparent', cursor: 'pointer', color: 'var(--accent)' }}
                                        >
                                            {copySuccess ? 'Copied!' : 'Copy'}
                                        </button>
                                    </div>
                                </div>
                                <p style={{ fontSize: '0.875rem', opacity: 0.7 }}>The user will be prompted to change their password upon first login (if configured in Supabase).</p>
                                <button className="btn-action btn-approve" style={{ width: '100%', border: 'none', padding: '12px' }} onClick={closeCreateAccount}>
                                    Done
                                </button>
                            </div>
                        ) : (
                            <form onSubmit={handleCreateAccount} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                                <div className="form-group">
                                    <label className="form-label">Email Address</label>
                                    <input 
                                        type="email" required className="form-input" placeholder="e.g. user@um.edu.my"
                                        value={newAccount.email}
                                        onChange={(e) => setNewAccount({ ...newAccount, email: e.target.value })}
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Assign Role</label>
                                    <select 
                                        className="form-input" value={newAccount.role}
                                        onChange={(e) => setNewAccount({ ...newAccount, role: e.target.value })}
                                        style={{ appearance: 'auto' }}
                                    >
                                        <option value="ptj">PTJ</option>
                                        <option value="admin">{formatRole('admin')}</option>
                                        <option value="super_admin">{formatRole('super_admin')}</option>
                                    </select>
                                </div>
                                <button type="submit" disabled={isLoading} className="btn-action btn-approve" style={{ marginTop: '1rem', width: '100%', border: 'none', padding: '12px' }}>
                                    {pendingAction === 'create' ? 'Provisioning...' : 'Provision Account'}
                                </button>
                            </form>
                        )}
                    </div>
                </>
            )}

            {/* Permissions Panel */}
            {isPermissionsOpen && (
                <>
                    <div className="overlay" onClick={closePermissions} />
                    <div className="slide-panel">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                            <h2 className="green-header" style={{ margin: 0 }}>{selectedRoleForPerms && formatRole(selectedRoleForPerms)} Permissions</h2>
                            <button onClick={closePermissions} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer', color: 'var(--text)' }}>✕</button>
                        </div>
                        <div style={{ flex: 1, overflowY: 'auto' }}>
                            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
                                Select the pages this role can open.
                            </p>
                            <ul style={{ listStyle: 'none', padding: 0 }}>
                                {getRolePages(selectedRoleForPerms).map(({ permission, name }) => {
                                    return (
                                        <li key={permission} style={{ padding: '0.75rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text)' }}>
                                            <input
                                                id={`page-permission-${permission.replaceAll(' ', '-')}`}
                                                type="checkbox" 
                                                checked={permissionRole?.permissions.includes(permission) ?? false}
                                                onChange={() => permissionRole && togglePermission(permissionRole.value, permission)}
                                                style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                                            />
                                            <label htmlFor={`page-permission-${permission.replaceAll(' ', '-')}`} style={{ fontSize: '0.95rem' }}>
                                                {name}
                                            </label>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                        <button 
                            className="btn-action btn-approve" 
                            style={{ marginTop: '1rem', width: '100%', border: 'none', padding: '12px' }} 
                            onClick={handleSavePermissions}
                            disabled={isLoading}
                        >
                            {pendingAction === 'permissions' ? 'Saving...' : 'Save Configuration'}
                        </button>
                    </div>
                </>
            )}
        </div>
    );
};
