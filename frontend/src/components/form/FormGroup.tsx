import type { ReactNode } from 'react';

export default function FormGroup({ children }: Readonly<{ children: ReactNode }>) {
    return <div className="form-group">{children}</div>;
}
