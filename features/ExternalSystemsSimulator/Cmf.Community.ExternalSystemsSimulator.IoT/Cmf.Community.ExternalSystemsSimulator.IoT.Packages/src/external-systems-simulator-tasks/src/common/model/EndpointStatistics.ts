import { EndpointConfig } from "./EndpointConfig";
import { StoredObject } from "./StoredObject";

export class EndpointStatistic extends StoredObject<EndpointStatistic> {
    RequestId: string | undefined;
    EndpointConfig: EndpointConfig | undefined;
    ReceivedBody: any;
    ReplySent: any;
    StatusCodeSent: number | undefined;
    Error: any;

    static override suffix: string = "_statistics";
}
