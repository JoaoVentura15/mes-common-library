import { DataStoreLocation } from "@criticalmanufacturing/connect-iot-controller-engine";
import { RunningMode } from "./RunningMode";
import { StoredObjectStore } from "./StoredObject";

export class RunningConfig {
    DefaultStatusCode: number;
    DefaultResponseBody: string;
    RunningMode: RunningMode;

    private constructor() {
        this.DefaultStatusCode = 200;
        this.DefaultResponseBody = "{}";
        this.RunningMode = RunningMode.Full;
    }

    // Populated lazily inside Retrieve() rather than at module load time, because
    // StoredObjectStore.Initialize(dataStore) is only called later during task onInit().
    private static instance: RunningConfig | undefined = undefined;

    static GetSubject(): string {
        return "RunningConfig";
    }

    /** Clears the in-memory cache so the next Retrieve() reads fresh state from DataStore. */
    static Reset(): void {
        RunningConfig.instance = undefined;
    }

    static async Retrieve(): Promise<RunningConfig> {
        if (!RunningConfig.instance) {
            const stored = await StoredObjectStore.DataStore.retrieve(this.GetSubject(), undefined) as Partial<RunningConfig> | undefined;
            // Hydrate into a RunningConfig instance so methods like .Store() are preserved
            // even when DataStore returns a plain deserialized JSON object.
            const config = new RunningConfig();
            if (stored && typeof stored === "object") {
                Object.assign(config, stored);
            }
            RunningConfig.instance = config;
        }

        return RunningConfig.instance;
    }

    async Store(): Promise<void> {
        RunningConfig.instance = this;
        await StoredObjectStore.DataStore.store(RunningConfig.GetSubject(), this, DataStoreLocation.Persistent);
    }
}
