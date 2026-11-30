import type { ReactNode } from 'react';

type DataContainerProps = {
    children: ReactNode;
};

export default function DataContainer({ children }: DataContainerProps) {
    return <span style={{
        display: 'block',
        padding: '.35rem .6rem',
        borderRadius: '.5rem',
        border: '1px solid var(--border)',
        backgroundColor: '#f8fafc',
        overflowWrap: 'anywhere',
    }}>{children}</span>;
}
