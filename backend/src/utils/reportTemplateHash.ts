import {createHash} from 'node:crypto';
export function hashTemplate(buffer: Buffer) {
    return createHash('sha256').update(buffer).digest('hex');
}
