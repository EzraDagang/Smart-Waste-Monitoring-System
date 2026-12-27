export interface UserProvisioningPayload {
    email: string;
    role: 'super_admin' | 'admin' | 'ptj';
}

export interface ProvisionedAccount {
    user: UserResponse;
    temporaryPassword: string;
}

export interface UserResponse {
    id: string;
    email: string;
    role: string;
}

export interface UserUpdatePayload {
    email?: string;
    role?: 'super_admin' | 'admin' | 'ptj';
}
