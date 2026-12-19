import {posix} from 'node:path';
import {crc32} from 'node:zlib';
import {DOMParser, type Document} from '@xmldom/xmldom';
import yauzl from 'yauzl';
import {reportConfig as limits} from '../config/reportConfig.js';
import {ApplicationError} from '../utils/applicationError.js';

export type ReportPackage = {parts: Map<string, Buffer>, xml: Map<string, Document>};
export function invalid(message: string): never {
    throw new ApplicationError('INVALID_TEMPLATE', message, 422);
}

export async function readBoundedArchive(buffer: Buffer, maximum: number) {
    if (buffer.length > maximum || buffer.length < 22 || buffer.readUInt32LE() !== 0x04034b50)
        invalid('Expected a valid DOCX within the file size limit.');
    const archive = await new Promise<yauzl.ZipFile>((resolve, reject) =>
        yauzl.fromBuffer(buffer, {lazyEntries: true, strictFileNames: true},
            (err, file) => err ? reject(err) : resolve(file!)));
    const parts = new Map<string, Buffer>();
    const seen = new Set<string>();
    let total = 0;
    try {
        if (archive.entryCount > limits.entries) invalid('Too many DOCX parts.');
        await new Promise<void>((resolve, reject) => {
            archive.on('error', reject);
            archive.on('end', resolve);
            archive.on('entry', (entry: yauzl.Entry) => {
                const name = entry.fileName;
                const lower = name.toLowerCase();
                if (seen.has(lower) || /[\\:\x00-\x1f%?#]|(^|\/)\.{1,2}(\/|$)|^\/|\/\//.test(name) ||
                    entry.isEncrypted() || ![0, 8].includes(entry.compressionMethod) ||
                    entry.uncompressedSize > limits.entryBytes ||
                    entry.uncompressedSize > limits.ratio * entry.compressedSize) {
                    return reject(new Error('Unsafe archive entry'));
                }
                seen.add(lower);
                if (name.endsWith('/') && !entry.uncompressedSize) return archive.readEntry();
                archive.openReadStream(entry, (err, stream) => {
                    if (err || !stream) return reject(err);
                    const chunks: Buffer[] = [];
                    let size = 0;
                    stream.on('error', reject);
                    stream.on('data', (chunk: Buffer) => {
                        size += chunk.length;
                        total += chunk.length;
                        if (size > entry.uncompressedSize || total > limits.expandedBytes)
                            return stream.destroy(new Error('DOCX size exceeded'));
                        chunks.push(chunk);
                    });
                    stream.on('end', () => {
                        const bytes = Buffer.concat(chunks);
                        if (size !== entry.uncompressedSize || crc32(bytes) !== entry.crc32)
                            return reject(new Error('Damaged DOCX part'));
                        parts.set(name, bytes);
                        archive.readEntry();
                    });
                });
            });
            archive.readEntry();
        });
        return parts;
    } finally {
        archive.close();
    }
}

function parseXml(bytes: Buffer) {
    const source = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|\0/i.test(source)) invalid('Unsupported XML declaration.');
    const doc = new DOMParser({onError: () => invalid('Malformed XML in DOCX.')}).parseFromString(source, 'application/xml');
    for (const node of Array.from(doc.getElementsByTagName('*'))) {
        let depth = 0;
        for (let p = node.parentNode; p; p = p.parentNode)
            if (++depth > limits.xmlDepth) invalid('DOCX nesting limit exceeded.');
    }
    return doc;
}

export function validateOoxmlPackage(parts: Map<string, Buffer>): ReportPackage {
    const xml = new Map<string, Document>();
    for (const [name, bytes] of parts) {
        if (/\.(xml|rels)$/.test(name)) {
            xml.set(name, parseXml(bytes));
        } else {
            const signature = bytes.subarray(0, 8).toString('hex');
            const image = (/\.png$/i.test(name) && signature === '89504e470d0a1a0a') ||
                (/\.jpe?g$/i.test(name) && signature.startsWith('ffd8ff')) ||
                (/\.gif$/i.test(name) && signature.startsWith('47494638'));
            if (!image) invalid('Only XML and embedded PNG, JPEG or GIF images are supported.');
        }
    }
    const types = xml.get('[Content_Types].xml');
    const main = xml.get('word/document.xml');
    if (!types || types.documentElement?.localName !== 'Types' ||
        !Array.from(types.getElementsByTagNameNS('*','Override')).some(el =>
            el.getAttribute('PartName') === '/word/document.xml' &&
            el.getAttribute('ContentType') === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml') ||
        main?.documentElement?.tagName !== 'w:document' ||
        main.documentElement.namespaceURI !== 'http://schemas.openxmlformats.org/wordprocessingml/2006/main' ||
        !main.getElementsByTagName('w:body').length ||
        !xml.has('word/_rels/document.xml.rels')) invalid('Missing Word document parts.');
    let root = false;
    for (const [name, doc] of xml) {
        if (!name.endsWith('.rels')) continue;
        if (doc.documentElement?.localName !== 'Relationships') invalid('Invalid DOCX relationships.');
        const base = posix.dirname(posix.dirname(name));
        const ids = new Set<string>();
        const imageIds = new Set<string>();
        for (const el of Array.from(doc.getElementsByTagNameNS('*','Relationship'))) {
            const target = el.getAttribute('Target') ?? '';
            const id = el.getAttribute('Id');
            const type = el.getAttribute('Type')?.split('/').at(-1) ?? '';
            const path = posix.normalize(target.startsWith('/') ? target.slice(1) : posix.join(base, target));
            if (!id || ids.has(id) || !target || /[:\\%?#]|^\/\//.test(target) ||
                (el.hasAttribute('TargetMode') && el.getAttribute('TargetMode') !== 'Internal') ||
                !parts.has(path) || !/^(officeDocument|extended-properties|core-properties|custom-properties|image|footer|header|endnotes|numbering|theme|customXml|customXmlProps|footnotes|fontTable|webSettings|settings|styles|stylesWithEffects|thumbnail)$/.test(type))
                invalid('Remove external links, unsupported objects or broken relationships.');
            if (type === 'image') {
                if (!/\.(png|jpe?g|gif)$/i.test(path)) invalid('Invalid image relationship.');
                imageIds.add(id);
            }
            if (name === '_rels/.rels' && type === 'officeDocument' && path === 'word/document.xml') root = true;
            ids.add(id);
        }
        const source = name.replace(/_rels\/([^/]+)\.rels$/, '$1');
        if (source === 'word/document.xml') {
            for (const image of Array.from(main.getElementsByTagNameNS('*', 'blip')))
                if (!imageIds.has(image.getAttribute('r:embed') ?? '')) invalid('Broken image reference.');
        }
    }
    if (!root) invalid('Missing main document relationship.');
    return {parts, xml};
}

export function rejectUnsafeTemplateContent({parts, xml}: ReportPackage) {
    for (const [name, bytes] of parts) {
        if (/vba|activeX|embeddings|oleObject|altChunk/i.test(name) ||
            (name === '[Content_Types].xml' && /macroEnabled|vbaProject|activeX|oleObject/i.test(bytes.toString())))
            invalid('Macros and embedded objects are unsupported.');
    }
    for (const doc of xml.values()) {
        for (const node of Array.from(doc.getElementsByTagName('*'))) {
            if (/^(altChunk|object|oleObject|control|subDoc|attachedTemplate|delInstrText)$/i.test(node.localName ?? ''))
                invalid('Unsupported embedded content.');
            for (const attribute of Array.from(node.attributes)) {
                if (/\{\{|\}\}/.test(attribute.value)) invalid('Placeholders must be visible Word text.');
            }
            const field = node.localName === 'instrText' ? node.textContent : node.localName === 'fldSimple' ? node.getAttribute('w:instr') : null;
            if (field?.trim() && !/^\s*(TOC|PAGEREF|PAGE|NUMPAGES|SECTIONPAGES)\b/i.test(field))
                invalid('Only table of contents and page fields are supported.');
        }
    }
}

export async function validateTemplateArchive(buffer: Buffer, maximum: number = limits.uploadBytes) {
    try {
        const pkg = validateOoxmlPackage(await readBoundedArchive(buffer, maximum));
        rejectUnsafeTemplateContent(pkg);
        return pkg;
    } catch (error) {
        if (error instanceof ApplicationError) throw error;
        invalid('The DOCX archive is damaged, encrypted or exceeds the safety limits.');
    }
}
