export class InterpolationUtilities {

    // Block prototype-chain keys so templates like "{{constructor}}" cannot leak internals.
    private static readonly forbiddenKeys = new Set(["__proto__", "constructor", "prototype"]);

    public static interpolateString(
        template: string,
        params: Record<string, any>,
        start = "{{",
        end = "}}"
    ): string {
        if (!start || !end) {
            return template;
        }

        const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        // Non-greedy match across any char (including newlines) so multi-character delimiters
        // such as "{{" / "}}" still work when a placeholder contains a single closing char.
        const pattern = new RegExp(`${esc(start)}([\\s\\S]+?)${esc(end)}`, "g");

        return template.replace(pattern, (_, rawKey: string) => {
            const key = rawKey.trim();
            const value = this.getByPath(params, key);
            return value != null ? String(value) : "";
        });
    }

    public static interpolateObject<T>(
        template: T,
        params: Record<string, any>,
        seen: WeakMap<object, any> = new WeakMap<object, any>()
    ): T {
        if (typeof template === "string") {
            return this.interpolateString(template, params) as unknown as T;
        }

        if (template === null || typeof template !== "object") {
            return template;
        }

        // Reuse the already-created clone for circular or shared object references
        // to avoid infinite recursion (stack overflow).
        if (seen.has(template as unknown as object)) {
            return seen.get(template as unknown as object);
        }

        if (Array.isArray(template)) {
            const result: any[] = [];
            seen.set(template, result);
            for (const item of template) {
                result.push(this.interpolateObject(item, params, seen));
            }
            return result as unknown as T;
        }

        // Only recurse into plain objects so built-in/class instances (Date, RegExp, Map, etc.)
        // are not flattened into empty `{}` objects via Object.entries().
        const proto = Object.getPrototypeOf(template);
        if (proto !== Object.prototype && proto !== null) {
            return template;
        }

        const result: Record<string, any> = {};
        seen.set(template as unknown as object, result);
        for (const [k, v] of Object.entries(template)) {
            result[k] = this.interpolateObject(v, params, seen);
        }
        return result as T;
    }

    private static getByPath(obj: any, path: string): any {
        // Normalize bracket array access (e.g. "items[0].name" -> "items.0.name").
        const normalizedPath = path.replace(/\[(\d+)\]/g, ".$1");
        return normalizedPath.split(".").reduce((acc, key) => {
            if (acc == null || this.forbiddenKeys.has(key)) {
                return undefined;
            }
            // Only read own properties to prevent resolving inherited members (e.g. toString).
            if (!Object.prototype.hasOwnProperty.call(acc, key)) {
                return undefined;
            }
            return acc[key];
        }, obj);
    }

}
