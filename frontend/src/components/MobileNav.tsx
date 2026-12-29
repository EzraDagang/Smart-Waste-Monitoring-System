import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEllipsis, faRightFromBracket, faUser } from '@fortawesome/free-solid-svg-icons';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';

export type NavItem = { name: string; shortName: string; path: string; icon: IconDefinition };

type MobileNavProps = {
    items: NavItem[];
    userName: string;
    onLogout: () => void;
};

const BAR_ITEM_LIMIT = 4;

export default function MobileNav({ items, userName, onLogout }: Readonly<MobileNavProps>) {
    const location = useLocation();
    // Tying the open state to the history entry closes the sheet on any navigation.
    const [openAt, setOpenAt] = useState<string | null>(null);
    const open = openAt === location.key;
    const barItems = items.slice(0, BAR_ITEM_LIMIT);
    const moreItems = items.slice(BAR_ITEM_LIMIT);
    const moreActive = moreItems.some(item => item.path === location.pathname);
    const close = () => setOpenAt(null);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpenAt(null);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open]);

    return (
        <nav className="mobile-nav" aria-label="Main navigation">
            {open && (
                <>
                    <div className="mobile-nav-backdrop" aria-hidden="true" onClick={close} />
                    <div className="mobile-nav-sheet" id="mobile-nav-sheet">
                        {moreItems.map(item => (
                            <Link key={item.path} to={item.path} onClick={close}
                                className={`nav-button ${location.pathname === item.path ? 'active' : ''}`}
                                aria-current={location.pathname === item.path ? 'page' : undefined}>
                                <FontAwesomeIcon icon={item.icon} aria-hidden="true" />
                                <span>{item.name}</span>
                            </Link>
                        ))}
                        <div className="sidebar-user">
                            <FontAwesomeIcon icon={faUser} aria-hidden="true" />
                            <span className="sidebar-user-name">{userName}</span>
                        </div>
                        <button type="button" className="nav-button mobile-nav-logout" onClick={onLogout}>
                            <FontAwesomeIcon icon={faRightFromBracket} aria-hidden="true" />
                            <span>Logout</span>
                        </button>
                    </div>
                </>
            )}
            <div className="mobile-nav-bar">
                {barItems.map(item => (
                    <Link key={item.path} to={item.path} onClick={close}
                        className={`mobile-nav-item${location.pathname === item.path ? ' active' : ''}`}
                        aria-label={item.name}
                        aria-current={location.pathname === item.path ? 'page' : undefined}>
                        <FontAwesomeIcon icon={item.icon} aria-hidden="true" />
                        <span>{item.shortName}</span>
                    </Link>
                ))}
                <button type="button" className={`mobile-nav-item${moreActive || open ? ' active' : ''}`}
                    aria-expanded={open} aria-controls={open ? 'mobile-nav-sheet' : undefined}
                    onClick={() => setOpenAt(open ? null : location.key)}>
                    <FontAwesomeIcon icon={faEllipsis} aria-hidden="true" />
                    <span>More</span>
                </button>
            </div>
        </nav>
    );
}
