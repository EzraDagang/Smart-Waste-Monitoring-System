export function amount(value: number | null, unit: string) {
    if (value == null) return 'Unavailable';
    const number = value !== 0 && Math.abs(value) < 0.005 ? value.toPrecision(2)
        : value.toLocaleString('en-US', { maximumFractionDigits: 2 });
    const suffix = unit === 'submissions' && Math.abs(value) === 1 ? 'submission' : unit;
    return number + (suffix === '%' ? '%' : ' ' + suffix);
}

export function timestamp(iso: string) {
    return new Date(iso).toLocaleString('en-GB', {
        timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short',
    }) + ' MYT';
}

export function label(key: string) {
    return key.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase());
}
