import { DataStoreLocation, System } from "@criticalmanufacturing/connect-iot-controller-engine";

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

/**
 * Structural interface describing the **static side** of a `StoredObject` subclass.
 * There is no standalone class implementing this interface — any subclass of `StoredObject`
 * that defines `static suffix` (such as `EndpointConfig` or `EndpointStatistic`) satisfies it
 * automatically when passed as a value (e.g. `ParseUtils.GetUnmatchedFilteredList(EndpointConfig, ...)`).
 *
 * This lets shared utilities call `type.Retrieve(...)` / `type.StoreList(...)` with the
 * subclass's `suffix` instead of calling `StoredObject.Retrieve(...)` where `suffix` is `undefined`.
 */
export interface StoredObjectConstructor<T extends StoredObject<T>> {
    suffix: string;
    getStoreIdentifier(subject: string): string;
    Retrieve<U extends StoredObject<U> = T>(subject: string): Promise<U[] | undefined>;
    StoreList<U extends StoredObject<U> = T>(subject: string, items: U[] | undefined): Promise<void>;
}

export abstract class StoredObject<T = any> {
    static suffix: string;

    static getStoreIdentifier(subject: string): string {
        if (!this.suffix) {
            throw new Error(`Storage suffix is not defined on '${this.name}'.`);
        }
        return subject + this.suffix;
    }

    static async RetrieveAll<U extends StoredObject<U>>(): Promise<[string, U[]][]> {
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

    static async Retrieve<U extends StoredObject<U>>(subject: string): Promise<U[] | undefined> {
        const result = await StoredObjectStore.DataStore.retrieve(
            this.getStoreIdentifier(subject),
            undefined
        );
        // DataStore deserializes stored lists as plain Arrays (not StoredObjectList instances).
        return Array.isArray(result) ? result as U[] : undefined;
    }

    static async StoreList<U extends StoredObject<U>>(subject: string, items: U[] | undefined): Promise<void> {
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
