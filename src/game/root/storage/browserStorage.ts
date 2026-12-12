/**
 * localStorage access that never throws: private mode, a full quota or blocked storage only
 * log a warning, and the game keeps running. Every key the game uses goes through here.
 */

export function readItem(key: string): string | null {
    try {
        return window.localStorage.getItem(key);
    } catch (error) {
        console.warn(`Could not read "${key}"`, error);
        return null;
    }
}

/** Returns false when the value could not be stored. */
export function writeItem(key: string, value: string): boolean {
    try {
        window.localStorage.setItem(key, value);
        return true;
    } catch (error) {
        console.warn(`Could not write "${key}"`, error);
        return false;
    }
}

export function removeItem(key: string): void {
    try {
        window.localStorage.removeItem(key);
    } catch (error) {
        console.warn(`Could not remove "${key}"`, error);
    }
}
