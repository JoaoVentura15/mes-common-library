import { Task, System, TaskBase } from "@criticalmanufacturing/connect-iot-controller-engine";
import { Cmf } from "cmf-lbos";
import { EndpointConfig } from "../../common/model/EndpointConfig";
import { Action } from "../../common/model/Action";
import { CustomExtendedData } from "../../common/model/CustomExtendedData";
import { StoredObjectStore } from "../../common/model/StoredObject";
import { InterpolationUtilities } from "../../common/utilities/interpolationUtilities";

import GetObjectByNameInput = Cmf.Foundation.BusinessOrchestration.GenericServiceManagement.InputObjects.GetObjectByNameInput;

/** Default values for settings */
export const SETTINGS_DEFAULTS: GetEventDataSettings = {
    example: "Hello World",
};

/**
 * @whatItDoes
 *
 * This task retrieves event data from the Automation Event raw data, processes it, and emits relevant outputs such as:
 *  - Request ID
 *  - Subject
 *  - Body
 *  - Running endpoint configuration
 *  - Actions to be executed
 *
 * @howToUse
 *
 * Right after an OnEquipmentEvent of a RestServer event, add this task with RequestId and EventRawData inputs
 *
 * ### Inputs
 * * `String` : **RequestId** - Automation Event Request Id
 * * `Object` : **EventRawData** - Event raw data to be processed
 * * `any` : **activate** - Activate the task
 *
 * ### Outputs
 * * `String` : **RequestId** - Automation Event Request Id
 * * `String` : **Subject** - Subject of the event
 * * `Object` : **Body** - Body of the event
 * * `Object` : **RunningEndpointConfig** - Current running endpoint configuration
 * * `bool` : **NoActionToExecute** - Indicates if there are no actions to be executed
 * * `Object` : **Actions** - Actions to be executed
 *
 * * `bool`  : **success** - Triggered when the task is executed with success
 * * `Error` : **error** - Triggered when the task failed for some reason
 *
 * ### Settings
 * See {@see GetEventDataSettings}
 */
@Task.Task()
export class GetEventDataTask extends TaskBase implements GetEventDataSettings {

    /** **Inputs** */
    /** Request Id */
    public inRequestId: string = "";
    /** EventRawData */
    public eventRawData: object | null = null;

    /** **Outputs** */
    /** RequestId */
    public outRequestId: Task.Output<string> = new Task.Output<string>();
    /** Subject */
    public subject: Task.Output<string> = new Task.Output<string>();
    /** Body */
    public body: Task.Output<object> = new Task.Output<object>();
    /** RunningEndpointConfig */
    public runningEndpointConfig: Task.Output<object | undefined> = new Task.Output<object | undefined>();
    /** NoActionToExecute */
    public noActionToExecute: Task.Output<boolean> = new Task.Output<boolean>();
    /** Actions */
    public actions: Task.Output<object | undefined> = new Task.Output<object | undefined>();

    /** Properties Settings */
    /** Information about the example setting */
    example: string;

    /**
     * When one or more input values is changed this will be triggered,
     * @param changes Task changes
     */
    public override async onChanges(changes: Task.Changes): Promise<void> {
        if (!changes["activate"]) {
            return;
        }

        this.activate = undefined;

        try {
            const eventData: any = this.eventRawData;

            if (!eventData) {
                this._logger.error(`Event raw data is missing!`);
                this.error.emit(new Error("Event raw data is missing!"));
                return;
            }

            const subjectName: string | undefined = eventData.event?.Name;
            if (!subjectName) {
                throw new Error("Event raw data is missing event.Name");
            }

            const values: Array<{ property?: { Name?: string }; value?: any }> = Array.isArray(eventData.values)
                ? eventData.values
                : [];
            const messageBody = values.find((y) => y.property?.Name === "MessageBody")?.value;

            // ExtendedData arrives as a JSON string in live events, but tolerate already-parsed objects
            // and ignore empty strings instead of throwing inside JSON.parse.
            let extendedData: CustomExtendedData | undefined;
            const rawExtendedData = eventData.event?.ExtendedData;
            if (typeof rawExtendedData === "string" && rawExtendedData.trim().length > 0) {
                extendedData = JSON.parse(rawExtendedData) as CustomExtendedData;
            } else if (rawExtendedData && typeof rawExtendedData === "object") {
                extendedData = rawExtendedData as CustomExtendedData;
            }

            let endpointConfig: EndpointConfig | undefined = undefined;
            let requestId = this.inRequestId;

            if (!requestId) {
                requestId = values.find((y) => y.property?.Name === "RequestId")?.value ?? "";
            }

            // Consume one queued endpoint config (LIFO via pop) and persist the remainder;
            // StoreList deletes the key automatically when the array becomes empty.
            const endpointConfigList = await EndpointConfig.Retrieve<EndpointConfig>(subjectName);
            if (Array.isArray(endpointConfigList) && endpointConfigList.length > 0) {
                const rawConfig = endpointConfigList.pop();
                endpointConfig = rawConfig ? new EndpointConfig(rawConfig) : undefined;
                await EndpointConfig.StoreList(subjectName, endpointConfigList);
            }

            if (!endpointConfig && extendedData) {
                if (extendedData.DocumentName) {
                    const getInput = new GetObjectByNameInput();
                    getInput.Name = extendedData.DocumentName;
                    getInput.Type = "Cmf.Foundation.BusinessObjects.Document";

                    const document = (await this._systemAPI.call(getInput) as any)?.Instance;
                    if (!document?.Id) {
                        throw new Error(`Document '${extendedData.DocumentName}' was not found`);
                    }

                    const DownloadDocumentStreamingInput = Cmf.Services.GenericServiceManagement.DownloadDocumentStreamingInput;

                    // `_systemAPI.call` reads HTTP routing metadata off `input.constructor`; build a
                    // lightweight descriptor appending the resolved document Id to the streaming URL.
                    const serviceInput: any = {};
                    serviceInput["constructor"] = {
                        "_CMFInternal_HTTPMethod": DownloadDocumentStreamingInput._CMFInternal_HTTPMethod,
                        "_CMFInternal_URLSuffix": DownloadDocumentStreamingInput._CMFInternal_URLSuffix + "/" + document.Id
                    };

                    extendedData = await this._systemAPI.call(serviceInput) as unknown as CustomExtendedData | undefined;
                }

                if (
                    extendedData && (
                        extendedData.DefaultBody !== undefined ||
                        extendedData.DefaultStatusCode !== undefined ||
                        extendedData.DefaultActions !== undefined
                    )
                ) {
                    endpointConfig = new EndpointConfig({
                        Id: requestId || undefined,
                        BodyToSend: extendedData.DefaultBody,
                        StatusCode: extendedData.DefaultStatusCode,
                        ActionsToExecute: extendedData.DefaultActions
                    });
                }
            }

            // Interpolate only the payload/action fields rather than the whole EndpointConfig
            // so the class instance and metadata fields stay intact.
            if (endpointConfig && messageBody && typeof messageBody === "object") {
                if (endpointConfig.BodyToSend !== undefined) {
                    endpointConfig.BodyToSend = InterpolationUtilities.interpolateObject(endpointConfig.BodyToSend, messageBody);
                }
                if (endpointConfig.ActionsToExecute !== undefined) {
                    endpointConfig.ActionsToExecute = InterpolationUtilities.interpolateObject(endpointConfig.ActionsToExecute, messageBody);
                }
            }

            const actions: Action[] | undefined = endpointConfig?.ActionsToExecute;

            if (actions && actions.length > 0) {
                this.actions.emit(actions);
            } else {
                this.noActionToExecute.emit(true);
                this.actions.emit(undefined);
            }

            this.outRequestId.emit(requestId);
            this.subject.emit(subjectName);
            this.body.emit(messageBody);
            this.runningEndpointConfig.emit(endpointConfig);

            this.success.emit(true);
        } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            this._logger.error(`Failed to process event data: ${err.message}`);
            this.error.emit(err);
        }
    }

    /** Right after settings are loaded, create the needed dynamic outputs. */
    public override async onBeforeInit(): Promise<void> {
    }

    /** Initialize this task, register any event handler, etc */
    public override async onInit(): Promise<void> {
        this.sanitizeSettings(SETTINGS_DEFAULTS);
        StoredObjectStore.Initialize(this._dataStore);
    }

    /** Cleanup internal data, unregister any event handler, etc */
    public override async onDestroy(): Promise<void> {
    }
}

// Add settings here
/** GetEventData Settings object */
export interface GetEventDataSettings extends System.TaskDefaultSettings {
    /** Information about the example setting */
    example: string;
}
