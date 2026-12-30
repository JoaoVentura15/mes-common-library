import { DataStoreLocation, System } from "@criticalmanufacturing/connect-iot-controller-engine";
import { ParseUtils } from "../utilities/parseUtils";

export class StoredObjectStore {
    private static s_dataStore: System.DataStore | undefined;

    public static get DataStore(): System.DataStore {
        if (this.s_dataStore === undefined) {
            throw new Error("DataStore has not been initialized.");
        }

        return this.s_dataStore;
    }

    public static Initialize(dataStore: System.DataStore): void {
        this.s_dataStore = dataStore;
    }
}

type StoredObjectConstructor<U extends StoredObject<U>> = (abstract new (...args: any[]) => U) & typeof StoredObject;

export abstract class StoredObject<T = any> {
    static suffix: string;

    static getStoreIdentifier(subject: string): string {
        if (!this.suffix) {
            throw new Error(`Storage suffix is not defined on '${this.name}'.`);
        }
        return subject + this.suffix;
    }

    static async RetrieveAll<U extends StoredObject<U>>(
        this: StoredObjectConstructor<U>
    ): Promise<[string, U[]][]> {
        if (!this.suffix) {
            throw new Error(`Storage suffix is not defined on '${this.name}'.`);
        }
        const keys = StoredObjectStore.DataStore.listKeys(DataStoreLocation.Persistent)
            .filter(key => key.endsWith(this.suffix));

        return Promise.all(
            keys.map(async key => [
                key,
                await StoredObjectStore.DataStore.retrieve(key, undefined) as U[]
            ])
        );
    }

    static async Retrieve<U extends StoredObject<U>>(
        this: StoredObjectConstructor<U>,
        subject: string
    ): Promise<U[] | undefined> {
        const result = await StoredObjectStore.DataStore.retrieve(
            this.getStoreIdentifier(subject),
            undefined
        );
        // DataStore deserializes stored lists as plain Arrays (not StoredObjectList instances).
        return Array.isArray(result) ? result as U[] : undefined;
    }

    /**
     * Retrieves entries for `subject` using this subclass's storage suffix and keeps only items
     * matching `template`. Returns all stored items when `template` is omitted/null/empty string,
     * or `undefined` when no entries exist for `subject`.
     */
    static async RetrieveMatched<U extends StoredObject<U>>(
        this: StoredObjectConstructor<U>,
        subject: string,
        template?: Partial<U>
    ): Promise<U[] | undefined> {
        const storedList = await this.Retrieve(subject);

        if (!Array.isArray(storedList)) {
            return undefined;
        }

        if (template === undefined || template === null || (template as unknown) === "") {
            return storedList;
        }

        return ParseUtils.keepMatches<U>(storedList, template);
    }

    /**
     * Retrieves entries for `subject` using this subclass's storage suffix and removes items
     * matching `template`. Returns `undefined` when no entries remain (or none existed).
     */
    static async RetrieveUnmatched<U extends StoredObject<U>>(
        this: StoredObjectConstructor<U>,
        subject: string,
        template: Partial<U>
    ): Promise<U[] | undefined> {
        const storedList = await this.Retrieve(subject);

        if (!Array.isArray(storedList)) {
            return undefined;
        }

        const filtered = ParseUtils.removeMatches<U>(storedList, template);
        return filtered.length > 0 ? filtered : undefined;
    }

    static async StoreList<U extends StoredObject<U>>(
        this: StoredObjectConstructor<U>,
        subject: string,
        items: U[] | undefined
    ): Promise<void> {
        // Storing `undefined` deletes the key in Connect IoT's DataStore implementation.
        await StoredObjectStore.DataStore.store(
            this.getStoreIdentifier(subject),
            items && items.length > 0 ? items : undefined,
            DataStoreLocation.Persistent
        );
    }

    async Store(subject: string): Promise<void> {
        const constructor = this.constructor as typeof StoredObject;
        await constructor.StoreList(subject, [this as unknown as StoredObject<T>]);
    }
}

export class StoredObjectList<T extends StoredObject<T>> extends Array<T> {
    static suffix = ".endpointConfig";

    async Store(subject: string, suffix?: string): Promise<void> {
        const resolvedSuffix = suffix ?? StoredObjectList.suffix;
        await StoredObjectStore.DataStore.store(
            subject + resolvedSuffix,
            this.length > 0 ? Array.from(this) : undefined,
            DataStoreLocation.Persistent
        );
    }

    static getStoreIdentifier(subject: string, suffix?: string): string {
        return subject + (suffix ?? this.suffix);
    }
}
