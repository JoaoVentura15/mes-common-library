import { StoredObject, StoredObjectConstructor } from "../model/StoredObject";

export class ParseUtils {

    public static readonly prefix: string = "ExternalSystemsSimulator.";

    public static ParseTopic(input: string): { action?: string; endpoint?: string; subsection?: string; extraData?: string[] } {
        if (typeof input !== "string" || !input.startsWith(this.prefix)) {
            throw new Error(`Invalid format. Should start with '${this.prefix}'`);
        }

        const sliced = input.slice(this.prefix.length);

        if (!sliced) {
            throw new Error(`Invalid format. Should have content after '${this.prefix}'`);
        }

        const parts: string[] = sliced.split(".");

        return {
            action: parts[0],
            endpoint: parts.length >= 2 ? parts[1] : undefined,
            subsection: parts.length >= 3 ? parts[2] : undefined,
            extraData: parts.length >= 4 ? parts.slice(3) : undefined
        };
    }

    /**
     * Retrieves entries for `store` using `type`'s static storage suffix and keeps only items
     * matching `template`. Callers must pass the concrete subclass (e.g. `EndpointConfig`)
     * so `Retrieve` uses the right suffix rather than `StoredObject`'s undefined suffix.
     */
    public static async GetMatchedFilteredList<T extends StoredObject<T>>(
        type: StoredObjectConstructor<T>,
        store: string,
        template: Partial<T>
    ): Promise<T[] | undefined> {
        const storedList = await type.Retrieve(store);

        if (!Array.isArray(storedList)) {
            return undefined;
        }

        const filtered = this.keepMatches<T>(storedList, template);
        return filtered.length > 0 ? filtered : undefined;
    }

    /**
     * Retrieves entries for `store` using `type`'s static storage suffix and removes items
     * matching `template`. Returns `undefined` when no entries remain (or none existed).
     */
    public static async GetUnmatchedFilteredList<T extends StoredObject<T>>(
        type: StoredObjectConstructor<T>,
        store: string,
        template: Partial<T>
    ): Promise<T[] | undefined> {
        const storedList = await type.Retrieve(store);

        if (!Array.isArray(storedList)) {
            return undefined;
        }

        const filtered = this.removeMatches<T>(storedList, template);
        return filtered.length > 0 ? filtered : undefined;
    }

    /**
     * Deep partial matcher: returns `true` if every property present on `template`
     * recursively matches the corresponding property on `item`.
     * Arrays require exact length and element-by-element match.
     */
    public static matchesTemplate(
        item: unknown,
        template: unknown,
        seen: WeakSet<object> = new WeakSet<object>()
    ): boolean {
        if (template === item) {
            return true;
        }

        if (
            typeof template !== "object" || template === null ||
            typeof item !== "object" || item === null
        ) {
            return false;
        }

        // Guard against circular references in the template object.
        if (seen.has(template)) {
            return true;
        }
        seen.add(template);

        if (Array.isArray(template)) {
            if (!Array.isArray(item) || template.length !== item.length) {
                return false;
            }
            return template.every((v, i) => this.matchesTemplate(item[i], v, seen));
        }

        // Prevent a plain object template (e.g. { "0": "a" }) from matching an array item.
        if (Array.isArray(item)) {
            return false;
        }

        for (const [key, value] of Object.entries(template as Record<string, unknown>)) {
            if (!this.matchesTemplate((item as Record<string, unknown>)[key], value, seen)) {
                return false;
            }
        }

        return true;
    }

    public static removeMatches<T extends StoredObject<T>>(items: T[], template: Partial<T>): T[] {
        return items.filter(item => !this.matchesTemplate(item, template));
    }

    public static keepMatches<T extends StoredObject<T>>(items: T[], template: Partial<T>): T[] {
        return items.filter(item => this.matchesTemplate(item, template));
    }
}
