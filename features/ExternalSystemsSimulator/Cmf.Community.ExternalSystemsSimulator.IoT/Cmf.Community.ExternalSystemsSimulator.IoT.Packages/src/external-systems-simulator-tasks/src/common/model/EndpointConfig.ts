import { Action } from "./Action"; 
import { DataStore, DataStoreLocation } from "@criticalmanufacturing/connect-iot-controller-engine";
import { StoredObject } from "./StoredObject";

export class EndpointConfig extends StoredObject<EndpointConfig> {
    Id: string|undefined;
    StatusCode : number|undefined;
    BodyToSend: any;
    ActionsToExecute: Action[] | undefined;

    static suffix : string = "_config"; 

    constructor(init?: Partial<EndpointConfig>) {
        super();
        Object.assign(this, init);
        
        if(!this.Id){
            this.Id = crypto.randomUUID();
        }
    }

    static GetNew(statusCodeToSet: number, bodyToSet: any): EndpointConfig {
        return new EndpointConfig({
            Id: crypto.randomUUID(),
            StatusCode: statusCodeToSet,
            BodyToSend: bodyToSet,
        });
    }
    

}