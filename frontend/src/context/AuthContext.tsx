import React, {createContext, useContext, useEffect, useState} from 'react';
import type {User} from '@supabase/supabase-js';
import {supabase} from '../config/supabaseClient'; // Ensure your path is correct

// Define the shape of our global state
interface AuthContextType {
    user: User | null;
    role: string | null;
    permissions: string[];
    requiresPasswordChange: boolean;
    isLoading: boolean;
}

interface AuthProviderProps {
    children: React.ReactNode;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    role: null,
    permissions: [],
    requiresPasswordChange: false,
    isLoading: true,
});

export const AuthProvider= ({children} : AuthProviderProps) => {
    const [user, setUser] = useState<User | null>(null);
    const [role, setRole] = useState<string | null>(null);
    const [permissions, setPermissions] = useState<string[]>([]);
    const [requiresPasswordChange, setRequiresPasswordChange] = useState(false);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        // 1. Helper function to fetch the role from our custom table
        const fetchRole = async (userId: string) => {
            const {data, error} = await supabase
                .from('user_roles')
                .select('role')
                .eq('id', userId)
                .single();

            if (error) {
                console.error('Error fetching role:', error);
                return null;
            }
            return data.role;
        };

        // 2. Helper function to fetch permissions for a role
        const fetchPermissions = async (roleValue: string) => {
            try {
                const response = await fetch('http://localhost:5000/api/config/role_permissions');
                if (response.ok) {
                    const allPermissions = await response.json();
                    const roleConfig = allPermissions.find((r: any) => r.value === roleValue);
                    return roleConfig ? roleConfig.permissions : [];
                }
            } catch (error) {
                console.error('Error fetching dynamic permissions:', error);
            }

            // Fallbacks if config fails
            const fallbacks: Record<string, string[]> = {
                'super_admin': ['Dashboard', 'Data Submission', 'Submission Review', 'Data Management', 'Audit Logs', 'Public Transparency', 'Accounts & Roles'],
                'admin': ['Dashboard', 'Submission Review', 'Data Management', 'Audit Logs', 'Public Transparency'],
                'ptj': ['Data Submission']
            };
            return fallbacks[roleValue] || [];
        };

        const initializeAuth = async (authUser: User) => {
            const userRole = await fetchRole(authUser.id);
            let perms: string[] = [];
            if (userRole) {
                perms = await fetchPermissions(userRole);
                // Local access for the mock Reports UI until remote permissions are configured.
                if (['admin', 'super_admin'].includes(userRole)) {
                    perms = [...new Set([...perms, 'Reports'])];
                }
            }

            // ✅ All states update at the exact same moment once all async fetches complete
            if (isMounted) {
                setUser(authUser);
                setRequiresPasswordChange(authUser.user_metadata?.requires_password_change === true);
                setRole(userRole);
                setPermissions(perms);
            }
        };

        let isMounted = true;

        supabase.auth.getSession().then(async ({ data: { session } }) => {
            if (session?.user && isMounted) {
                await initializeAuth(session.user);
            }
            if (isMounted) {
                setIsLoading(false);
            }
        });

        // Set up the listener for future logins/logouts
        const {data: authListener} = supabase.auth.onAuthStateChange(
            async (event, session) => {
                if (event === 'SIGNED_IN' && session?.user) {
                    await initializeAuth(session.user);
                } else if (event === 'USER_UPDATED' || event === 'TOKEN_REFRESHED') {
                    // SILENT UPDATE: No setIsLoading(true) here
                    if (session?.user && isMounted) {
                        setUser(session.user);
                    }
                } else if (event === 'SIGNED_OUT') {
                    setUser(null);
                    setRole(null);
                    setPermissions([]);
                    setRequiresPasswordChange(false);
                    setIsLoading(false);
                }
            }
        );

        // Cleanup listener on unmount
        return () => {
            isMounted = false
            authListener.subscription.unsubscribe();
        };
    }, []);

    return (
        <AuthContext.Provider value={{user, role, permissions, requiresPasswordChange, isLoading}}>
            {children}
        </AuthContext.Provider>
    );
};

// Custom hook to easily grab the auth state anywhere in your app
export const useAuth = () => useContext(AuthContext);
