import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../config/supabaseClient';
import '../styles/App.css';

export default function ForgotPassword() {
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const navigate = useNavigate();

    const handleResetRequest = async (e: React.FormEvent) => {
        e.preventDefault();
        setMessage('');
        setErrorMsg('');
        setIsLoading(true);

        try {
            // Send reset email. 
            // The redirect URL should point to your app's password reset page.
            // When the user clicks the link, they will be redirected there with a session.
            const { error } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/reset-password`,
            });

            if (error) throw error;

            setMessage('Password reset link has been sent to your email.');
        } catch (error: any) {
            setErrorMsg(error.message || 'An error occurred while sending reset email.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="login-container">
            <div className="login-card">
                <div className="login-header">
                    <div className="login-logo" style={{ backgroundColor: '#16a34a' }}>
                        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                  d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"></path>
                        </svg>
                    </div>
                    <h2 className="login-title">Reset Your Password</h2>
                    <p className="login-subtitle">Enter your email to receive a recovery link</p>
                </div>

                {message && (
                    <div style={{ padding: '0.75rem', marginBottom: '1.5rem', fontSize: '0.875rem', color: '#16a34a', backgroundColor: '#f0fdf4', border: '1px solid #dcfce7', borderRadius: '0.5rem' }}>
                        {message}
                    </div>
                )}

                {errorMsg && (
                    <div className="login-error">
                        {errorMsg}
                    </div>
                )}

                {!message ? (
                    <form onSubmit={handleResetRequest} className="login-form">
                        <div className="form-group">
                            <label className="form-label">Email Address</label>
                            <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="e.g. user@organization.edu.my"
                                className="form-input"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={isLoading}
                            className="login-button"
                            style={{ backgroundColor: '#16a34a' }}
                        >
                            {isLoading ? 'Sending...' : 'Send Recovery Link'}
                        </button>
                    </form>
                ) : (
                    <button
                        onClick={() => navigate('/login')}
                        className="login-button"
                        style={{ backgroundColor: '#16a34a' }}
                    >
                        Return to Login
                    </button>
                )}

                <div style={{ marginTop: '1.5rem', textAlign: 'center' }}>
                    <button 
                        onClick={() => navigate('/login')}
                        style={{ background: 'none', border: 'none', color: '#6b7280', fontSize: '0.875rem', cursor: 'pointer' }}
                    >
                        Back to Login
                    </button>
                </div>
            </div>
        </div>
    );
}
