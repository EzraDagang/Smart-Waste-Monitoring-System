export interface CsvUploadRow {
    line: number;
    data: Record<string, string | number | boolean>;
}

const maxRows = 100;
const maxBytes = 90 * 1024;

export async function uploadCsvChunks(
    rows: CsvUploadRow[],
    batchId: string,
    submit: (records: CsvUploadRow['data'][]) => Promise<unknown>,
    onConfirmed: (count: number) => void,
) {
    const chunks: CsvUploadRow[][] = [];
    const encoder = new TextEncoder();
    let chunk: CsvUploadRow[] = [];
    let bytes = 2; // JSON array brackets

    for (const { line, data } of rows) {
        const record = { ...data, data_resource: 'Batch Upload', batch_id: batchId };
        const size = encoder.encode(JSON.stringify(record)).length;
        if (size + 2 > maxBytes) {
            throw new Error(`CSV row ${line} exceeds the 90 KiB request limit. No rows were sent.`);
        }
        if (chunk.length === maxRows || bytes + size + Number(chunk.length > 0) > maxBytes) {
            chunks.push(chunk);
            chunk = [];
            bytes = 2;
        }
        bytes += size + Number(chunk.length > 0);
        chunk.push({ line, data: record });
    }
    if (chunk.length) chunks.push(chunk);

    let confirmed = 0;
    for (const group of chunks) {
        try {
            await submit(group.map(row => row.data));
        } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            throw new Error(`${confirmed} of ${rows.length} rows confirmed. CSV rows ${group[0].line}–${group[group.length - 1].line} are unconfirmed. Check submission history for batch ${batchId} before retrying. ${detail}`);
        }
        confirmed += group.length;
        onConfirmed(confirmed);
    }
}
