import type { ReactNode, RefObject } from 'react';
import ActionButton from './ActionButton';

type FormModalProps = {
    title: string;
    children: ReactNode;
    formRef: RefObject<HTMLFormElement | null>;
    busy: boolean;
    onSubmit: () => void | boolean | Promise<void | boolean>;
    onCancel: () => void;
    submitLabel?: string;
    submitActionName: string;
};

export default function FormModal({
    title, children, formRef, busy, onSubmit, onCancel, submitLabel = "Submit", submitActionName,
}: Readonly<FormModalProps>) {
    return <div role="dialog" aria-modal="true" aria-label={title} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', display: 'grid', placeItems: 'center', zIndex: 1000 }}>
        <form ref={formRef} onSubmit={event => event.preventDefault()} className="dashboard-card collection-point-form" style={{ background: 'white', padding: '2rem', width: 'min(90vw, 480px)', maxHeight: '85vh', overflowY: 'auto' }}>
            <h3 style={{ marginBottom: '0.75rem' }}>{title}</h3>
            {children}
            <div style={{ display: 'flex', gap: '.5rem' }}>
                <ActionButton type="submit" actionType="approve" disabled={busy} actionName={submitActionName} showSuccess action={() => formRef.current?.reportValidity() ? onSubmit() : false}>{submitLabel}</ActionButton>
                <ActionButton disabled={busy} actionName="Close collection point form" action={onCancel}>Cancel</ActionButton>
            </div>
        </form>
    </div>;
}
