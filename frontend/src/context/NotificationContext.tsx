import React, { createContext, useContext, useState, useCallback } from 'react';

type NotificationType = 'success' | 'error' | 'info' | 'warning';

interface ModalOptions {
    title: string;
    message: string;
    type?: NotificationType;
    confirmText?: string;
    onConfirm?: () => void;
}

interface ToastOptions {
    message: string;
    type?: NotificationType;
    duration?: number;
}

interface NotificationContextType {
    showToast: (options: ToastOptions | string) => void;
    showModal: (options: ModalOptions) => void;
    hideModal: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const useNotification = () => {
    const context = useContext(NotificationContext);
    if (!context) {
        throw new Error('useNotification must be used within a NotificationProvider');
    }
    return context;
};

interface NotificationProviderProps {
    children: React.ReactNode;
}

export const NotificationProvider = ({ children } : NotificationProviderProps) => {
    const [toast, setToast] = useState<{ message: string; type: NotificationType } | null>(null);
    const [modal, setModal] = useState<ModalOptions | null>(null);

    const showToast = useCallback((options: ToastOptions | string) => {
        const { message, type = 'success', duration = 3000 } = 
            typeof options === 'string' ? { message: options } : options;
        
        setToast({ message, type });
        setTimeout(() => setToast(null), duration);
    }, []);

    const showModal = useCallback((options: ModalOptions) => {
        setModal(options);
    }, []);

    const hideModal = useCallback(() => {
        setModal(null);
    }, []);

    return (
        <NotificationContext.Provider value={{ showToast, showModal, hideModal }}>
            {children}
            {/* Toast UI */}
            {toast && (
                <div style={{
                    position: 'fixed',
                    bottom: '2rem',
                    right: '2rem',
                    padding: '1rem 1.5rem',
                    backgroundColor: toast.type === 'success' ? '#16a34a' : toast.type === 'error' ? '#dc2626' : '#2563eb',
                    color: 'white',
                    borderRadius: '0.5rem',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
                    zIndex: 9999,
                    animation: 'slideIn 0.3s ease-out'
                }}>
                    {toast.message}
                </div>
            )}

            {/* Modal UI */}
            {modal && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    backgroundColor: 'rgba(0, 0, 0, 0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 10000,
                    animation: 'fadeIn 0.2s ease-out'
                }}>
                    <div style={{
                        backgroundColor: 'white',
                        padding: '2rem',
                        borderRadius: '1rem',
                        maxWidth: '400px',
                        width: '90%',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
                    }}>
                        <h3 style={{ marginTop: 0, marginBottom: '1rem', color: modal.type === 'error' ? '#dc2626' : '#111827' }}>
                            {modal.title}
                        </h3>
                        <p style={{ marginBottom: '2rem', color: '#4b5563' }}>
                            {modal.message}
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                            <button
                                onClick={hideModal}
                                style={{
                                    padding: '0.5rem 1rem',
                                    borderRadius: '0.5rem',
                                    border: '1px solid #d1d5db',
                                    backgroundColor: 'white',
                                    cursor: 'pointer'
                                }}
                            >
                                Close
                            </button>
                            {modal.onConfirm && (
                                <button
                                    onClick={() => {
                                        modal.onConfirm?.();
                                        hideModal();
                                    }}
                                    style={{
                                        padding: '0.5rem 1rem',
                                        borderRadius: '0.5rem',
                                        border: 'none',
                                        backgroundColor: modal.type === 'error' ? '#dc2626' : '#16a34a',
                                        color: 'white',
                                        cursor: 'pointer'
                                    }}
                                >
                                    {modal.confirmText || 'Confirm'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                @keyframes slideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
                @keyframes fadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
            `}</style>
        </NotificationContext.Provider>
    );
};
