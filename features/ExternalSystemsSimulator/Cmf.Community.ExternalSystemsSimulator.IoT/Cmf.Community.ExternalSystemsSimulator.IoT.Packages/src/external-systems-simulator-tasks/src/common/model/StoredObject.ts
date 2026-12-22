import { DataStoreLocation, System } from "@criticalmanufacturing/connect-iot-controller-engine"


export class StoredObjectStore {
    private static s_dataStore: System.DataStore;

    public static get DataStore(): System.DataStore {
        if(this.s_dataStore === undefined) {
            throw new Error("DataStore has not been initialized.");
        }

        return this.s_dataStore;
    }

    public static Initialize(dataStore: System.DataStore): void {
        this.s_dataStore = dataStore;
    }
}

export abstract class StoredObject<T> {
    static suffix: string;

    static getStoreIdentifier(subject: string): string {
        return subject + this.suffix;
    }

    static async RetrieveAll<T>(): Promise<[string, StoredObjectList<StoredObject<T>>][]> {
        const keys = (await StoredObjectStore.DataStore.listKeys(DataStoreLocation.Persistent))
            .filter(key => key.endsWith(this.suffix));

        return Promise.all(
            keys.map(async key => [
                key,
                await StoredObjectStore.DataStore.retrieve(key, undefined) as StoredObjectList<StoredObject<T>>
            ])
        );
    }

    static async Retrieve<T>(subject: string): Promise<StoredObjectList<StoredObject<T>>> {
        return await StoredObjectStore.DataStore.retrieve(
            this.getStoreIdentifier(subject),
            undefined
        ) as StoredObjectList<StoredObject<T>>;
    }

    async Store(subject: string): Promise<void> {
        const constructor = this.constructor as typeof StoredObject;

        await StoredObjectStore.DataStore.store(
            constructor.getStoreIdentifier(subject),
            [this],
            DataStoreLocation.Persistent
        );
    }
}

export class StoredObjectList<T extends StoredObject<T>> extends Array<T> {
    static suffix = ".endpointConfig";

    async Store(subject: string): Promise<void> {
        await StoredObjectStore.DataStore.store(
            StoredObjectList.getStoreIdentifier(subject),
            this,
            DataStoreLocation.Persistent
        );
    }

    static getStoreIdentifier(subject: string): string {
        return subject + this.suffix;
    }
}