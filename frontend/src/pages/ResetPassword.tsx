import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../context/AuthContext';
import '../styles/App.css';

export default function ResetPassword() {
    const { user, isLoading } = useAuth();
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const [isUpdating, setIsUpdating] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        // If not loading and no user is present, they shouldn't be here
        if (!isLoading && !user) {
            navigate('/login');
        }
    }, [user, isLoading, navigate]);

    const handleUpdatePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isUpdating) return;
        setErrorMsg('');

        if (password.length < 8) {
            setErrorMsg('Password must be at least 8 characters long.');
            return;
        }

        if (password !== confirmPassword) {
            setErrorMsg('Passwords do not match.');
            return;
        }

        setIsUpdating(true);
        try {
            // 1. Update the password
            // 2. Update user metadata to clear the 'requires_password_change' flag
            const { error } = await supabase.auth.updateUser({
                password: password,
                data: { requires_password_change: false }
            });

            if (error) throw error;

            navigate('/');

        } catch (error: any) {
            setErrorMsg(error.message || 'Failed to update password.');
            setIsUpdating(false);
        }
    };

    if (isLoading) {
        return <div className="flex h-screen items-center justify-center">Verifying session...</div>;
    }

    return (
        <div className="login-container">
            <div className="login-card">
                <div className="login-header">
                    <div className="login-logo" style={{ backgroundColor: '#16a34a' }}>
                        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path>
                        </svg>
                    </div>
                    <h2 className="login-title">Secure Your Account</h2>
                    <p className="login-subtitle">Please set a new password to secure your account</p>
                </div>

                {errorMsg && (
                    <div className="login-error">
                        {errorMsg}
                    </div>
                )}

                <form onSubmit={handleUpdatePassword} className="login-form">
                    <div className="form-group">
                        <label className="form-label">New Password</label>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Minimum 8 characters"
                            className="form-input"
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Confirm New Password</label>
                        <input
                            type="password"
                            required
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Confirm your password"
                            className="form-input"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={isUpdating}
                        aria-busy={isUpdating}
                        className="login-button reset-password-button"
                    >
                        {isUpdating && <FontAwesomeIcon icon={faSpinner} spin aria-hidden="true" />}
                        {isUpdating ? 'Updating...' : 'Update & Access Dashboard'}
                    </button>
                </form>
            </div>
        </div>
    );
}
