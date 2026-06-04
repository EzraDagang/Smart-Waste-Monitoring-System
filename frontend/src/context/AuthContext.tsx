import React, {createContext, useContext, useEffect, useState} from 'react';
import type {User} from '@supabase/supabase-js';
import {supabase} from '../config/supabaseClient'; // Ensure your path is correct

// Define the shape of our global state
interface AuthContextType {
    user: User | null;
    role: string | null;
    requiresPasswordChange: boolean;
    isLoading: boolean;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    role: null,
    requiresPasswordChange: false,
    isLoading: true,
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({children}) => {
    const [user, setUser] = useState<User | null>(null);
    const [role, setRole] = useState<string | null>(null);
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

        // 2. Check active session on initial load
        supabase.auth.getSession().then(async ({data: {session}}) => {
            if (session?.user) {
                setUser(session.user);
                setRequiresPasswordChange(session.user.user_metadata?.requires_password_change === true);
                const userRole = await fetchRole(session.user.id);
                setRole(userRole);
            }
            setIsLoading(false); // Stop loading once the initial check is done
        });

        // 3. Set up the listener for future logins/logouts
        const {data: authListener} = supabase.auth.onAuthStateChange(
            async (event, session) => {
                if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && session?.user) {
                    setIsLoading(true); // Pause app rendering while we fetch the role
                    setUser(session.user);
                    setRequiresPasswordChange(session.user.user_metadata?.requires_password_change === true);
                    const userRole = await fetchRole(session.user.id);
                    setRole(userRole);
                    setIsLoading(false);
                } else if (event === 'SIGNED_OUT') {
                    setUser(null);
                    setRole(null);
                    setRequiresPasswordChange(false);
                }
            }
        );

        // Cleanup listener on unmount
        return () => {
            authListener.subscription.unsubscribe();
        };
    }, []);

    return (
        <AuthContext.Provider value={{user, role, requiresPasswordChange, isLoading}}>
            {children}
        </AuthContext.Provider>
    );
};

// Custom hook to easily grab the auth state anywhere in your app
export const useAuth = () => useContext(AuthContext);