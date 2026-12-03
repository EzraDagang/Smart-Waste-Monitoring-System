import type { ButtonHTMLAttributes } from 'react';

export default function FilterRemoveButton(props: Readonly<ButtonHTMLAttributes<HTMLButtonElement>>) {
    return (
        <button
            type="button"
            aria-label="Remove filter"
            {...props}
            style={{ border: 0, padding: 0, background: 'transparent', cursor: 'pointer', display: 'inline-flex', ...props.style }}
        >
            <img src="/circle-minus.png" alt="" style={{ width: '1.5rem', height: '1.5rem', transition: 'filter 0.2s' }} />
        </button>
    );
}
