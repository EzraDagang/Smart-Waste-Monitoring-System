import { useState, type ReactNode } from 'react';
import ConfirmationDialog from './ConfirmationDialog';
import { useNotification } from '../context/NotificationContext';

type ActionButtonProps = {
    children: ReactNode;
    action: () => void | Promise<void>;
    confirmationMessage?: string;
    countdownSeconds?: number;
    size?: 'small' | 'normal';
    buttonType?: 'default' | 'approve' | 'reject';
    className?: string;
    disabled?: boolean;
    errorTitle: string;
    defaultErrorMessage: string;
};

export default function ActionButton({
    children, action, confirmationMessage, countdownSeconds = 0,
    className, size = 'normal', buttonType = 'default', disabled = false, errorTitle, defaultErrorMessage,
}: Readonly<ActionButtonProps>) {
    const { showModal } = useNotification();
    const [confirming, setConfirming] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const runAction = async () => {
        if (submitting || disabled) return;
        setSubmitting(true);
        try {
            await action();
            setConfirming(false);
        } catch (error) {
            const message = error instanceof Error && error.message.trim() ? error.message : defaultErrorMessage;
            showModal({ title: errorTitle, message, type: 'error' });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <>
            <button
                type="button"
                className={['btn-action', buttonType !== 'default' && `btn-${buttonType}`, className].filter(Boolean).join(' ')}
                style={size === 'small' ? { fontSize: '0.75rem', padding: '0.25rem 0.5rem' } : undefined}
                disabled={disabled || submitting}
                onClick={() => {
                if (confirmationMessage) setConfirming(true);
                else void runAction();
                }}
            >
                {children}
            </button>
            {confirming && confirmationMessage && (
                <ConfirmationDialog
                    key={confirming ? 'open' : 'closed'}
                    message={confirmationMessage}
                    countdownSeconds={countdownSeconds}
                    isSubmitting={submitting}
                    onConfirm={() => void runAction()}
                    onCancel={() => setConfirming(false)}
                />
            )}
        </>
    );
}
