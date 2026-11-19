import { useEffect, useState } from 'react';

type ConfirmationDialogProps = {
    message: string;
    countdownSeconds?: number;
    isSubmitting: boolean;
    onConfirm: () => void;
    onCancel: () => void;
};

export default function ConfirmationDialog({
    message, countdownSeconds = 0, isSubmitting, onConfirm, onCancel,
}: ConfirmationDialogProps) {
    const [secondsLeft, setSecondsLeft] = useState(Math.max(0, Math.ceil(countdownSeconds)));

    useEffect(() => {
        if (secondsLeft <= 0) return;
        const timer = window.setTimeout(() => setSecondsLeft(value => value - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [secondsLeft]);

    return (
        <div role="presentation" style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000 }}>
            <div role="dialog" aria-modal="true" aria-labelledby="confirmation-title" aria-describedby="confirmation-message" style={{ backgroundColor: 'white', padding: '2rem', borderRadius: '0.5rem', width: 'min(90vw, 400px)', boxSizing: 'border-box', whiteSpace: 'normal' }}>
                <h3 id="confirmation-title">Confirm Action</h3>
                <p id="confirmation-message" style={{ overflowWrap: 'anywhere' }}>{message}</p>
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
