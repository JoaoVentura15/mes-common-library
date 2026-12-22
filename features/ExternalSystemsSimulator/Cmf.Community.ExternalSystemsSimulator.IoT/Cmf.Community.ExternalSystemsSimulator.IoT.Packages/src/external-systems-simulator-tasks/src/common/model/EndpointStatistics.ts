import { DataStore, DataStoreLocation } from "@criticalmanufacturing/connect-iot-controller-engine/dist/types/system/storage/dataStore";
import { EndpointConfig } from "./EndpointConfig";
import { StoredObject } from "./StoredObject";

export class EndpointStatistic extends StoredObject<EndpointStatistic> {
    RequestId : string | undefined;
    EndpointConfig: EndpointConfig|undefined;
    ReceivedBody: any;
    ReplySent: any;
    StatusCodeSent: number|undefined;
    Error: any

    static suffix : string = "_statistics";
}