interface HeaderProps {
    title: string;
}

export const Header = ({ title }: HeaderProps) => {
    return (
        <header style={{
            padding: '8px 10px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '6px'
        }}>
            <h1 style={{ color: '#16a34a', margin: 0, fontSize: 23, fontWeight: 640 }}>{title}</h1>
        </header>
    );
};
