import { useId } from 'react';

type Props = {
    title: string;
    message: string;
    saving: boolean;
    onSave: () => void;
    onDiscard: () => void;
    onCancel: () => void;
};

export default function UnsavedChangesDialog({ title, message, saving, onSave, onDiscard, onCancel }: Props) {
    const titleId = useId();
    const messageId = useId();
    const buttonStyle = { justifyContent: 'center', fontWeight: 600, padding: '0.6rem' };

    return (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001 }}>
            <div role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={messageId}
                style={{ backgroundColor: 'white', padding: '2rem', borderRadius: '1rem', maxWidth: '400px', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)' }}>
                <h3 id={titleId} style={{ marginTop: 0, marginBottom: '0.5rem', color: '#111827' }}>{title}</h3>
                <p id={messageId} style={{ color: '#6b7280', marginBottom: '1.5rem', fontSize: '0.95rem' }}>{message}</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <button type="button" onClick={onSave} disabled={saving} className="nav-button"
                        style={{ ...buttonStyle, backgroundColor: 'var(--sidebar-primary)', color: 'white' }}>
                        {saving ? 'Saving...' : 'Save & Leave'}
                    </button>
                    <button type="button" onClick={onDiscard} disabled={saving} className="nav-button"
                        style={{ ...buttonStyle, backgroundColor: '#fee2e2', color: '#b91c1c' }}>
                        Leave Without Saving
                    </button>
                    <button type="button" onClick={onCancel} disabled={saving} className="nav-button"
                        style={{ ...buttonStyle, backgroundColor: 'white', color: '#4b5563', border: '1px solid #d1d5db' }}>
                        Cancel & Return
                    </button>
                </div>
            </div>
        </div>
    );
}
