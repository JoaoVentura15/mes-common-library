import { Task, System, TaskBase } from "@criticalmanufacturing/connect-iot-controller-engine";
import { MessageBusCallback } from "@criticalmanufacturing/connect-iot-controller-engine/dist/types/communication/messageBus";
import { RunningConfig } from "../../common/model/RunningConfig";
import { EndpointConfig } from "../../common/model/EndpointConfig";
import { StoredObjectStore } from "../../common/model/StoredObject";
import { ParseUtils } from "../../common/utilities/parseUtils";

/** Default values for settings */
export const SETTINGS_DEFAULTS: ConfigureSimulatorSettings = {
    example: "Hello World",
};

/**
 * @whatItDoes
 *
 * Listens on message bus topics to update the global simulator running configuration and per-endpoint response configs.
 *
 * @howToUse
 *
 * Publish to `ExternalSystemsSimulator.Configure` to update global defaults or running mode, or
 * `ExternalSystemsSimulator.Configure.<endpoint>` to append an endpoint configuration.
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
 * See {@see ConfigureSimulatorSettings}
 */
@Task.Task()
export class ConfigureSimulatorTask extends TaskBase implements ConfigureSimulatorSettings {

    /** Properties Settings */
    /** Information about the example setting */
    example: string;

    private readonly _configureSimulatorCallback: MessageBusCallback<any> = async (subject, newRunningConfig, reply) => {
        try {
            this._logger.info(`Received message on subject: ${subject} with data: ${JSON.stringify(newRunningConfig)}`);

            const currentRunningConfig = await RunningConfig.Retrieve();

            if (newRunningConfig && typeof newRunningConfig === "object") {
                // Compare explicitly against `undefined` so valid falsy values are preserved:
                // RunningMode.Full === 0 and DefaultResponseBody === "".
                if (newRunningConfig.DefaultResponseBody !== undefined) {
                    currentRunningConfig.DefaultResponseBody = newRunningConfig.DefaultResponseBody;
                }
                if (newRunningConfig.DefaultStatusCode !== undefined) {
                    currentRunningConfig.DefaultStatusCode = newRunningConfig.DefaultStatusCode;
                }
                if (newRunningConfig.RunningMode !== undefined) {
                    currentRunningConfig.RunningMode = newRunningConfig.RunningMode;
                }
            }

            await currentRunningConfig.Store();

            reply?.({ content: currentRunningConfig });
        } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            this._logger.error(`Failed to configure simulator: ${err.message}`);
            reply?.({ content: err.message });
        }
    };

    private readonly _configureEndpointCallback: MessageBusCallback<any> = async (subject, configuration, reply) => {
        try {
            this._logger.info(`Received message on subject: ${subject} with data: ${JSON.stringify(configuration)}`);

            // Extract the endpoint name from `ExternalSystemsSimulator.Configure.<endpoint>`
            // so the storage key matches GetEventDataTask and CleanConfigurationTask.
            const parsedTopic = ParseUtils.ParseTopic(subject);
            const endpoint = parsedTopic?.endpoint;

            if (!endpoint) {
                const message = `Invalid topic '${subject}': missing endpoint name`;
                this._logger.warning(message);
                reply?.({ content: message });
                return;
            }

            let runningConfig = await EndpointConfig.Retrieve<EndpointConfig>(endpoint);

            this._logger.debug(`Got ${endpoint} with data ${JSON.stringify(runningConfig)}`);

            if (!Array.isArray(runningConfig)) {
                runningConfig = [];
            }

            runningConfig.push(new EndpointConfig(configuration));
            await EndpointConfig.StoreList(endpoint, runningConfig);

            this._logger.debug(`Storing ${endpoint} with data ${JSON.stringify(configuration)}`);
            reply?.({ content: runningConfig });
        } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            this._logger.error(`Failed to configure endpoint on subject '${subject}': ${err.message}`);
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

        this._messageBus.subscribe("ExternalSystemsSimulator.Configure", this._configureSimulatorCallback);
        this._messageBus.subscribe("ExternalSystemsSimulator.Configure.>", this._configureEndpointCallback);
    }

    /** Cleanup internal data, unregister any event handler, etc */
    public override async onDestroy(): Promise<void> {
        this._messageBus.unsubscribe("ExternalSystemsSimulator.Configure", this._configureSimulatorCallback);
        this._messageBus.unsubscribe("ExternalSystemsSimulator.Configure.>", this._configureEndpointCallback);
    }
}

// Add settings here
/** ConfigureSimulator Settings object */
export interface ConfigureSimulatorSettings extends System.TaskDefaultSettings {
    /** Information about the example setting */
    example: string;
}
