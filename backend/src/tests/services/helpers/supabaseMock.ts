import { vi } from 'vitest';

export const createChainableMock = (terminalValue: any) => {
    const chain: any = {};

    // Chain methods that return the chain itself (for further chaining)
    const chainMethods = ['select', 'eq', 'order', 'range', 'gt', 'lt', 'ilike', 'gte', 'lte', 'in', 'update', 'delete', 'insert'];
    chainMethods.forEach(method => {
        chain[method] = vi.fn().mockReturnValue(chain);
    });

    // single() is a terminal method — returns a thenable
    chain.single = vi.fn().mockReturnValue({
        then: (resolve: any, reject: any) => {
            if (terminalValue?.error) return reject(terminalValue.error);
            return resolve(terminalValue);
        }
    });

    // The chain itself is thenable — handles error rejection too
    chain.then = (resolve: any, reject: any) => {
        if (terminalValue?.error) {
            return reject(terminalValue.error);
        }
        return resolve(terminalValue);
    };

    return chain;
};

export const resetAllMocks = () => {
    vi.resetAllMocks();
};