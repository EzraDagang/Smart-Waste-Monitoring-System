interface HeaderProps {
    title: string;
}

export const Header = ({ title }: HeaderProps) => {
    return (
        <header className="app-header">
            <h1 className="app-title">{title}</h1>
        </header>
    );
};
