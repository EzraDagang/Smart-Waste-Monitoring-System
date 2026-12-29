import {useRef, useState} from 'react';
import {useSessionStorageState} from '../../hooks/useSessionStorageState';
import {
    diversionTableRows, graphPlaceholders, reportPlaceholder, scalarPlaceholders, tablePlaceholders,
} from '../../config/reportPlaceholderCatalog';

function selectContents(element: HTMLElement) {
    const selection = window.getSelection();
    if (!selection) return;
    const range = document.createRange();
    range.selectNodeContents(element);
    selection.removeAllRanges();
    selection.addRange(range);
}

export default function ReportPlaceholderReference({viewKey}: {viewKey: string}) {
    const [sections, setSections] = useSessionStorageState<Record<string, boolean>>(viewKey + '.sections', {});
    function sectionProps(key: string) {
        return {
            open: sections[key] ?? false,
            onToggle: (event: React.SyntheticEvent<HTMLDetailsElement>) => {
                const open = event.currentTarget.open;
                setSections(previous => previous[key] === open ? previous : {...previous, [key]: open});
            },
        };
    }
    const [feedback, setFeedback] = useState('');
    const sampleTable = useRef<HTMLTableElement>(null);

    async function copyPlaceholder(value: string, element: HTMLElement | null) {
        try {
            await navigator.clipboard.writeText(value);
            setFeedback('Copied ' + value);
        } catch {
            if (element) selectContents(element);
            setFeedback('Press Ctrl+C (or Command+C) to copy the selected placeholder.');
        }
    }

    async function copyTable() {
        const table = sampleTable.current;
        if (!table) return;
        try {
            const htmlTable = table.cloneNode(true) as HTMLTableElement;
            htmlTable.style.borderCollapse = 'collapse';
            for (const cell of htmlTable.querySelectorAll('th, td')) {
                (cell as HTMLElement).style.padding = '4px';
                (cell as HTMLElement).style.border = '1px solid #444';
            }
            await navigator.clipboard.write([new ClipboardItem({
                'text/html': new Blob([htmlTable.outerHTML], {type: 'text/html'}),
                'text/plain': new Blob([diversionTableRows.map(row => row.join('\t')).join('\n')], {type: 'text/plain'}),
            })]);
            setFeedback('Monthly diversion table copied. Paste it into Word using Keep Source Formatting.');
        } catch {
            selectContents(table);
            setFeedback('Table selected. Press Ctrl+C (or Command+C), then paste into Word using Keep Source Formatting.');
        }
    }

    function placeholderList(placeholders: readonly {key: string; description: string}[]) {
        return (
            <ul className="reports-placeholder-list">
                {placeholders.map(({key, description}) => {
                    const value = reportPlaceholder(key);
                    return (
                        <li key={key}>
                            <div>
                                <code>{value}</code>
                                <p>{description}</p>
                            </div>
                            <button type="button" className="reports-copy-button" aria-label={'Copy ' + value}
                                    onClick={event => void copyPlaceholder(value, event.currentTarget.parentElement?.querySelector('code') ?? null)}>
                                {feedback === 'Copied ' + value ? 'Copied' : 'Copy'}
                            </button>
                        </li>
                    );
                })}
            </ul>
        );
    }

    return (
        <section className="dashboard-card reports-placeholder-reference">
            <h2 className="reports-section-title">Supported Placeholders</h2>
            <p>Download the current template, edit it in Word and upload the revised DOCX. Copy a placeholder exactly as shown to restore that field. Remove placeholders for content you no longer need, including any unwanted headings or labels.</p>
            <p role="status" aria-live="polite" className="reports-copy-feedback">{feedback}</p>

            <details {...sectionProps('annual')}>
                <summary>Text and annual values</summary>
                <p>Insert these anywhere in ordinary Word text, including headers and footers. They are optional and may appear more than once. Add unit labels such as kg separately.</p>
                {placeholderList(scalarPlaceholders)}
            </details>
            <details {...sectionProps('graphs')}>
                <summary>Graphs</summary>
                <p>Use any combination of the six graphs. Put each placeholder in its own paragraph in the document body, once per graph. Leave at least 14.82 cm for the image.</p>
                {placeholderList(graphPlaceholders)}
            </details>
            <details {...sectionProps('diversion')}>
                <summary>Monthly waste diversion table</summary>
                <p>The entire table is optional. To restore it, copy the sample below into Word. Keep the seven columns, the monthly placeholder row and the TOTAL row together. Every table placeholder must appear exactly once.</p>
                <div className="reports-sample-table-scroll" tabIndex={0} aria-label="Sample monthly waste diversion table">
                    <table className="reports-sample-table" ref={sampleTable}>
                        <thead><tr>{diversionTableRows[0].map((cell, index) => <th key={index}>{cell}</th>)}</tr></thead>
                        <tbody>
                            {diversionTableRows.slice(1).map((row, index) => (
                                <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <button type="button" className="reports-copy-button reports-copy-table-button" onClick={() => void copyTable()}>
                    {feedback.startsWith('Monthly diversion table copied') ? 'Table copied' : 'Copy entire sample table'}
                </button>
                <p>The report generator will populate twelve monthly rows and the annual totals.</p>
                <hr className="reports-placeholder-divider"/>
                <h3 className="reports-section-title">Copy individual table placeholders</h3>
                {placeholderList(tablePlaceholders)}
            </details>
        </section>
    );
}
