import { useState, type ReactNode } from 'react';
import ConfirmationDialog from './ConfirmationDialog';
import { useNotification } from '../context/NotificationContext';

export const DEFAULT_ERROR_MESSAGE = 'An unexpected error occurred.';
const MAX_ERROR_MESSAGE_LENGTH = 200;

type ActionButtonProps = {
    children: ReactNode;
    action: () => void | boolean | Promise<void | boolean>;
    actionName?: string;
    showSuccess?: boolean;
    confirmationMessage?: string;
    countdownSeconds?: number;
    size?: 'small' | 'normal';
    type?: 'button' | 'submit';
    actionType?: 'default' | 'approve' | 'reject';
    className?: string;
    ariaLabel?: string;
    disabled?: boolean;
    pendingLabel?: string;
};

export default function ActionButton({
    children, action, actionName = 'Action', showSuccess = false, confirmationMessage, countdownSeconds = 0,
    className, ariaLabel, size = 'normal', type = 'button', actionType = 'default', disabled = false, pendingLabel,
}: Readonly<ActionButtonProps>) {
    const { showModal, showToast } = useNotification();
    const [confirming, setConfirming] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const showPending = submitting && pendingLabel !== undefined;

    const runAction = async () => {
        if (submitting || disabled) return;
        setSubmitting(true);
        try {
            const result = await action();
            if (result !== false && showSuccess) showToast(`${actionName} completed successfully.`);
            setConfirming(false);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message.trim() : '';
            const message = errorMessage
                && errorMessage.length <= MAX_ERROR_MESSAGE_LENGTH
                && !/[\r\n]/.test(errorMessage)
                ? errorMessage
                : DEFAULT_ERROR_MESSAGE;
            showModal({ title: `${actionName} failed`, message, type: 'error' });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <>
            <button
                type={type}
                aria-label={showPending ? pendingLabel : ariaLabel}
                aria-busy={showPending || undefined}
                className={['btn-action', actionType !== 'default' && `btn-${actionType}`, showPending && 'btn-action--pending', className].filter(Boolean).join(' ')}
                style={size === 'small' ? { fontSize: '0.75rem', padding: '0.25rem 0.5rem' } : undefined}
                disabled={disabled || submitting}
                onClick={() => {
                if (confirmationMessage) setConfirming(true);
                else void runAction();
                }}
            >
                {showPending ? pendingLabel : children}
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
