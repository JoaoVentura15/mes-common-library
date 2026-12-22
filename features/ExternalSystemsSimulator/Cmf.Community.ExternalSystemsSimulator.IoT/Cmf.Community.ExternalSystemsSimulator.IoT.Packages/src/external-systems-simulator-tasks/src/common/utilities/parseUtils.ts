import { StoredObject, StoredObjectList } from "../model/StoredObject";

export class ParseUtils {

    public static readonly prefix: string = "ExternalSystemsSimulator.";

    public static ParseTopic(input: string): { action?: string; endpoint?: string; subsection?: string; extraData?: string[] } {
        
        if (!input.startsWith(this.prefix)) {
            throw new Error(`Invalid format. Should start with '${this.prefix}'`);
        }

        const sliced = input.slice(this.prefix.length);
        
        if (!sliced) {
            throw new Error(`Invalid format. Should have content after '${this.prefix}'`);
        }

        const parts : string[] = sliced.split(".");

        if (parts.length >= 1) {
            return {
                action: parts[0],
                endpoint: parts.length >= 2 ? parts[1] : undefined, 
                subsection: parts.length >= 3 ? parts[2] : undefined, 
                extraData: parts.length >= 4 ? parts.slice(3): undefined
            }
        }   

        throw new Error("Unexpected Format")
    }

    public static async GetMatchedFilteredList<T extends StoredObject<T>>(store: string, template: Partial<T>) : Promise<StoredObjectList<T>> {
        var tempList = await StoredObject.Retrieve(store) as StoredObjectList<T>;
        
        if(tempList){
            tempList = this.keepMatches<T>(tempList, template)
        }
        
        if(tempList?.length > 0){
            return tempList;
        }

        return undefined;
    }

    public static async GetUnmatchedFilteredList<T extends StoredObject<T>>(store: string, template: Partial<T>) : Promise<StoredObjectList<T>> {
        var tempList = await StoredObject.Retrieve(store) as StoredObjectList<T>;
        
        if(tempList){
            tempList = this.removeMatches<T>(tempList, template)
        }
        
        if(tempList?.length > 0){
            return tempList;
        }

        return undefined;
    }

    public static matchesTemplate(item: unknown, template: unknown): boolean {
        if (template === item) return true;

        if (
            typeof template !== "object" || template === null ||
            typeof item !== "object" || item === null
        ) {
            return false;
        }

        if (Array.isArray(template)) {
            if (!Array.isArray(item) || template.length !== item.length) return false;
            return template.every((v, i) => this.matchesTemplate(item[i], v));
        }

        for (const [key, value] of Object.entries(template as Record<string, unknown>)) {
            if (!this.matchesTemplate((item as Record<string, unknown>)[key], value)) {
            return false;
            }
        }

        return true;
    }
    
    public static removeMatches<T extends StoredObject<T>>(items: T[], template: Partial<T>): StoredObjectList<T> {
        return items.filter(item => !this.matchesTemplate(item, template)) as StoredObjectList<T>;
    }

    public static keepMatches<T extends StoredObject<T>>(items: T[], template: Partial<T>): StoredObjectList<T> {
        return items.filter(item => this.matchesTemplate(item, template)) as StoredObjectList<T>;
    }
}