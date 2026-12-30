import { randomUUID } from "crypto";
import { Action } from "./Action";
import { StoredObject } from "./StoredObject";

export class EndpointConfig extends StoredObject<EndpointConfig> {
    Id: string | undefined;
    StatusCode: number | undefined;
    BodyToSend: any;
    ActionsToExecute: Action[] | undefined;

    static override suffix: string = "_config";

    constructor(init?: Partial<EndpointConfig>) {
        super();
        Object.assign(this, init);

        if (!this.Id) {
            this.Id = randomUUID();
        }
    }

    static GetNew(statusCodeToSet: number, bodyToSet: any): EndpointConfig {
        return new EndpointConfig({
            Id: randomUUID(),
            StatusCode: statusCodeToSet,
            BodyToSend: bodyToSet,
        });
    }
}
