export const USER_ROLES = ['super_admin', 'admin', 'ptj', 'truck_driver'] as const;
export type UserRole = typeof USER_ROLES[number];

export interface UserProvisioningPayload {
    email: string;
    role: UserRole;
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
    role?: UserRole;
}
