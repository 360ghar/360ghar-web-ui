/** `map[key]` for a key that comes from the URL: "constructor" and other names every object inherits give undefined. */
export const own = <T>(map: Record<string, T>, key: string): T | undefined => (Object.hasOwn(map, key) ? map[key] : undefined);
