import { Task, System, TaskBase } from "@criticalmanufacturing/connect-iot-controller-engine";
import { MessageBusCallback } from "@criticalmanufacturing/connect-iot-controller-engine/dist/types/communication/messageBus";
import { RunningConfig } from "../../common/model/RunningConfig";
import { ParseUtils } from "../../common/utilities/parseUtils";
import { EndpointConfig } from "../../common/model/EndpointConfig";
import { EndpointStatistic } from "../../common/model/EndpointStatistics";
import { StoredObjectStore } from "../../common/model/StoredObject";

/** Default values for settings */
export const SETTINGS_DEFAULTS: RetrieveSimulatorConfigsSettings = {
    example: "Hello World",
};

/**
 * @whatItDoes
 *
 * Listens on message bus topics to retrieve the global simulator running configuration and per-endpoint configurations and statistics.
 *
 * @howToUse
 *
 * Send a request to `ExternalSystemsSimulator.Retrieve` to retrieve the global `RunningConfig`, or to
 * `ExternalSystemsSimulator.Retrieve.<endpoint>[.Configuration|.Statistics]` with an optional filter payload
 * to retrieve matching endpoint configurations and/or statistics.
 *
 * ### Inputs
 * * `any` : **activate** - Activate the task
 *
 * ### Outputs
 *
 * * `bool`  : **success** - Triggered when the task is executed with success
 * * `Error` : **error** - Triggered when the task failed for some reason
 *
 * ### Settings
 * See {@see RetrieveSimulatorConfigsSettings}
 */
@Task.Task()
export class RetrieveSimulatorConfigsTask extends TaskBase implements RetrieveSimulatorConfigsSettings {

    /** Properties Settings */
    /** Information about the example setting */
    example: string;

    private readonly _retrieveSimulatorCallback: MessageBusCallback<any> = async (subject, filter, reply) => {
        try {
            this._logger.info(`Received message on subject: ${subject} with filter: ${JSON.stringify(filter)}`);

            const runningConfig = await RunningConfig.Retrieve();
            reply?.({ content: runningConfig });
        } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            this._logger.error(`Failed to retrieve simulator config: ${err.message}`);
            reply?.({ content: err.message });
        }
    };

    private readonly _retrieveEndpointCallback: MessageBusCallback<any> = async (subject, filter, reply) => {
        try {
            this._logger.info(`Received message on subject: ${subject} with filter: ${JSON.stringify(filter)}`);

            const parsedTopic = ParseUtils.ParseTopic(subject);
            const endpoint = parsedTopic?.endpoint;
            const sub = parsedTopic?.subsection;

            if (!endpoint) {
                const message = `Invalid topic '${subject}': missing endpoint name`;
                this._logger.warning(message);
                reply?.({ content: message });
                return;
            }

            let replyToSend: any;

            if (sub) {
                switch (sub) {
                    case "Configuration": {
                        replyToSend = await EndpointConfig.RetrieveMatched(endpoint, filter);
                        break;
                    }
                    case "Statistics": {
                        replyToSend = await EndpointStatistic.RetrieveMatched(endpoint, filter);
                        break;
                    }
                    default: {
                        const message = `Unknown subsection '${sub}' in topic '${subject}'`;
                        this._logger.warning(message);
                        reply?.({ content: message });
                        return;
                    }
                }
            } else {
                const [endpointConfigs, endpointStatistics] = await Promise.all([
                    EndpointConfig.RetrieveMatched(endpoint, filter?.EndpointConfig),
                    EndpointStatistic.RetrieveMatched(endpoint, filter?.EndpointStatistic)
                ]);

                replyToSend = {
                    EndpointConfig: endpointConfigs,
                    EndpointStatistic: endpointStatistics
                };
            }

            reply?.({ content: replyToSend });
        } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            this._logger.error(`Failed to retrieve endpoint data on subject '${subject}': ${err.message}`);
            reply?.({ content: err.message });
        }
    };

    /**
     * When one or more input values is changed this will be triggered,
     * @param changes Task changes
     */
    public override async onChanges(changes: Task.Changes): Promise<void> {
        if (changes["activate"]) {
            this.activate = undefined;
            this.success.emit(true);
        }
    }

    /** Right after settings are loaded, create the needed dynamic outputs. */
    public override async onBeforeInit(): Promise<void> {
    }

    /** Initialize this task, register any event handler, etc */
    public override async onInit(): Promise<void> {
        this.sanitizeSettings(SETTINGS_DEFAULTS);

        StoredObjectStore.Initialize(this._dataStore);

        this._messageBus.subscribe("ExternalSystemsSimulator.Retrieve", this._retrieveSimulatorCallback);
        this._messageBus.subscribe("ExternalSystemsSimulator.Retrieve.>", this._retrieveEndpointCallback);
    }

    /** Cleanup internal data, unregister any event handler, etc */
    public override async onDestroy(): Promise<void> {
        this._messageBus.unsubscribe("ExternalSystemsSimulator.Retrieve", this._retrieveSimulatorCallback);
        this._messageBus.unsubscribe("ExternalSystemsSimulator.Retrieve.>", this._retrieveEndpointCallback);
    }
}

// Add settings here
/** RetrieveSimulatorConfigs Settings object */
export interface RetrieveSimulatorConfigsSettings extends System.TaskDefaultSettings {
    /** Information about the example setting */
    example: string;
}
