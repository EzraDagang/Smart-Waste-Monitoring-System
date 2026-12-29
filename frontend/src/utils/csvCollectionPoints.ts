import type { CollectionPoint } from '../services/collectionService';

type Point = Pick<CollectionPoint, 'id' | 'label' | 'name' | 'isActive'>;

const normalize = (value: string) => value.trim().toLowerCase();

export function createCsvCollectionPointLookup(points: readonly Point[]) {
    const aliases = new Map<string, Set<string>>();
    const choicesById = new Map<string, string>();
    const displayLabel = (point: Point) => point.isActive ? point.label : point.label + '(Deactivated)';

    function register(value: string, id: string) {
        const key = normalize(value);
        if (!key) return;
        const matches = aliases.get(key) ?? new Set<string>();
        matches.add(id);
        aliases.set(key, matches);
    }

    for (const point of points) {
        for (const alias of [point.label, point.name, displayLabel(point), point.id]) {
            register(alias, point.id);
        }
    }

    // Reserve all label/name combinations together so duplicate pairs both get an ID suffix.
    const candidates = points.map(point => {
        const label = displayLabel(point).trim();
        return aliases.get(normalize(label))?.size === 1
            ? label
            : `${label} (${point.name.trim()})`;
    });
    points.forEach((point, index) => register(candidates[index], point.id));

    points.forEach((point, index) => {
        let choice = candidates[index];
        // A real label or name can itself look like a generated choice.
        let owners = aliases.get(normalize(choice));
        while (owners && (owners.size > 1 || !owners.has(point.id))) {
            choice += ` [${point.id}]`;
            owners = aliases.get(normalize(choice));
        }
        register(choice, point.id);
        choicesById.set(point.id, choice);
    });

    function resolve(value: string): string {
        if (!value.trim()) return '';
        if (choicesById.has(value.trim())) return value.trim();
        const matches = aliases.get(normalize(value));
        if (!matches?.size) {
            throw new Error(`Unknown collection point "${value}". Copy a value from the Collection Point reference list.`);
        }
        if (matches.size === 1) return [...matches][0];
        const options = [...matches].map(id => choicesById.get(id));
        throw new Error(`Ambiguous collection point "${value}". Choose one of: ${options.join('; ')}.`);
    }

    return { choices: [...choicesById.values()], resolve };
}
