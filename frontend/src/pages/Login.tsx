import React, {useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {supabase} from '../config/supabaseClient';
import '../styles/App.css'; // Corrected case to match the filename

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const [isLoggingIn, setIsLoggingIn] = useState(false);
    const navigate = useNavigate();

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg('');
        setIsLoggingIn(true);

        try {
            const {error} = await supabase.auth.signInWithPassword({
                email,
                password,
            });

            if (error) throw error;
            navigate('/');

        } catch (error: any) {
            setErrorMsg(error.message || 'Invalid login credentials.');
        } finally {
            setIsLoggingIn(false);
        }
    };

    return (
        <div className="login-container">
            <div className="login-card">

                <div className="login-header">
                    <div className="login-logo">
                        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                  d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path>
                        </svg>
                    </div>
                    {/* Option A: Using block spans for clean line breaks */}
                    <h2 className="login-title">
                        <span className="title-main">UMZWC Waste Monitoring System</span>
                        <span className="title-sub">Login</span>
                    </h2>
                    <p className="login-subtitle">Enter your provisioned credentials to access the system</p>
                </div>

                {errorMsg && (
                    <div className="login-error">
                        {errorMsg}
                    </div>
                )}

                <form onSubmit={handleLogin} className="login-form">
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

                    <div className="form-group">
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                            <label className="form-label">Password</label>
                            <button
                                type="button"
                                onClick={() => navigate('/forgot-password')}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    color: '#16a34a',
                                    fontSize: '0.875rem',
                                    cursor: 'pointer',
                                    padding: 0
                                }}
                            >
                                Forgot Password?
                            </button>
                        </div>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="form-input"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={isLoggingIn}
                        className="login-button"
                    >
                        {isLoggingIn ? 'Authenticating...' : 'Sign In'}
                    </button>
                </form>
            </div>
        </div>
    );
}