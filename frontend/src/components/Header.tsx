interface HeaderProps {
    title: string;
}

export const Header = ({ title }: HeaderProps) => {
    return (
        <header style={{
            padding: '1rem 2rem',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1rem'
        }}>
            <h1 style={{ color: '#16a34a', margin: 0, fontSize: 30, fontWeight: 640  }}>{title}</h1>
        </header>
    );
};
