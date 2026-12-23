import { useEffect, useState, type ReactNode } from 'react';

type ConfirmationDialogProps = {
    message: string;
    details?: ReactNode;
    countdownSeconds?: number;
    isSubmitting: boolean;
    onConfirm: () => void;
    onCancel: () => void;
};

export default function ConfirmationDialog({
    message, details, countdownSeconds = 0, isSubmitting, onConfirm, onCancel,
}: ConfirmationDialogProps) {
    const [secondsLeft, setSecondsLeft] = useState(Math.max(0, Math.ceil(countdownSeconds)));

    useEffect(() => {
        if (secondsLeft <= 0) return;
        const timer = window.setTimeout(() => setSecondsLeft(value => value - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [secondsLeft]);

    return (
        <div role="presentation" style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000 }}>
            <div role="dialog" aria-modal="true" aria-labelledby="confirmation-title" aria-describedby={details ? 'confirmation-message confirmation-details' : 'confirmation-message'} style={{ backgroundColor: 'white', padding: '2rem', borderRadius: '0.5rem', width: 'min(90vw, 400px)', boxSizing: 'border-box', whiteSpace: 'normal' }}>
                <h3 id="confirmation-title">Confirm Action</h3>
                <p id="confirmation-message" style={{ overflowWrap: 'anywhere' }}>{message}</p>
                {details && (
                    <div id="confirmation-details" style={{
                        marginTop: '1.25rem',
                        padding: '0.875rem 1rem',
                        border: '1px solid var(--border)',
                        borderRadius: '0.5rem',
                        backgroundColor: 'var(--sidebar-accent)',
                        color: 'var(--sidebar-accent-foreground)',
                        maxHeight: '35vh',
                        overflowY: 'auto',
                        overflowWrap: 'anywhere',
                    }}>
                        {details}
                    </div>
                )}
                <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                    <button type="button" className="btn-action btn-approve" onClick={onConfirm} disabled={secondsLeft > 0 || isSubmitting}>
                        {isSubmitting ? 'Processing...' : secondsLeft > 0 ? `Wait (${secondsLeft}s)` : 'Confirm'}
                    </button>
                    <button type="button" className="btn-action" onClick={onCancel} disabled={isSubmitting}>Cancel</button>
                </div>
            </div>
        </div>
    );
}
