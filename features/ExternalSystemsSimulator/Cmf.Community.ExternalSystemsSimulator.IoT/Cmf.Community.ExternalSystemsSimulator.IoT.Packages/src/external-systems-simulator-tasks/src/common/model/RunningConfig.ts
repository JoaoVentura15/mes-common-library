import { Inject } from "@criticalmanufacturing/connect-iot-controller-engine/dist/types/dependencyInjection/inject";
import { RunningMode } from "./RunningMode";
import { DataStoreLocation, System, TYPES } from "@criticalmanufacturing/connect-iot-controller-engine";
import { StoredObjectStore } from "./StoredObject";

export class RunningConfig{
    DefaultStatusCode: number;
    DefaultResponseBody: string;
    RunningMode: RunningMode

    private constructor() {
        this.DefaultStatusCode = 200;
        this.DefaultResponseBody = "{}";
        this.RunningMode = RunningMode.Full;
    }

    private static instance =  RunningConfig.Retrieve()
        .then(config => this.instance = config)
        .catch(err => {
            this.instance = new RunningConfig();
        });
        
    static GetSubject(): string {
        return "RunningConfig";
    }

    static async Retrieve(): Promise<RunningConfig> {
        if(!RunningConfig.instance) {
            RunningConfig.instance = await StoredObjectStore.DataStore.retrieve(this.GetSubject(), new RunningConfig()) as RunningConfig;            
        }
                
        return RunningConfig.instance;
    }

    async Store(): Promise<void> {
        RunningConfig.instance = this;
        await StoredObjectStore.DataStore.store(RunningConfig.GetSubject(), this, DataStoreLocation.Persistent);
    }
}