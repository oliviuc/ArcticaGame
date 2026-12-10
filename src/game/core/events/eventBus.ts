type Handler<T> = (payload: T) => void;

/**
 * Synchronous typed events. Use only when the sender shouldn't know who reacts
 * (e.g. the simulation telling rendering and audio that something happened).
 */
export interface EventBus<M> {
    emit<K extends keyof M>(type: K, payload: M[K]): void;
    /** Returns an unsubscribe function. */
    on<K extends keyof M>(type: K, handler: Handler<M[K]>): () => void;
}

export function createEventBus<M>(): EventBus<M> {
    const handlers = new Map<keyof M, Set<Handler<never>>>();
    return {
        emit(type, payload) {
            const set = handlers.get(type);
            if (!set) return;
            for (const handler of set) (handler as Handler<typeof payload>)(payload);
        },
        on(type, handler) {
            let set = handlers.get(type);
            if (!set) {
                set = new Set();
                handlers.set(type, set);
            }
            set.add(handler);
            return () => {
                set.delete(handler);
            };
        },
    };
}
