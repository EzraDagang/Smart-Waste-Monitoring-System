import {saveAs} from 'file-saver';

// B07: treat the server's filename as a suggestion, never as a path.
export function saveReportDownload(blob: Blob, filename: string): void {
    let name = Array.from(filename, character => {
        const code = character.charCodeAt(0);
        return code < 32 || (code >= 127 && code <= 159) ? '_' : character;
    }).join('')
        .replace(/[<>:"/\\|?*]/g, '_')
        .replace(/^[.\s]+|[.\s]+$/g, '')
        .replace(/\.docx$/i, '');
    if (!name) name = 'report';
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = `_${name}`;
    name = name.slice(0, 175).replace(/[.\s]+$/g, '');
    saveAs(blob, `${name || 'report'}.docx`);
}
