import { Task, System, TaskBase, DataStoreLocation } from "@criticalmanufacturing/connect-iot-controller-engine";
import { MessageBusCallback } from "@criticalmanufacturing/connect-iot-controller-engine/dist/types/communication/messageBus";
import { ParseUtils } from "../../common/utilities/parseUtils";
import { EndpointConfig } from "../../common/model/EndpointConfig";
import { EndpointStatistic } from "../../common/model/EndpointStatistics";
import { RunningConfig } from "../../common/model/RunningConfig";
import { StoredObjectStore } from "../../common/model/StoredObject";

/** Default values for settings */
export const SETTINGS_DEFAULTS: CleanConfigurationSettings = {
    example: "Hello World",
};

/**
 * @whatItDoes
 *
 * Listens on message bus topics to clear simulator configuration and statistics from the persistent DataStore.
 *
 * @howToUse
 *
 * Subscribe to `ExternalSystemsSimulator.Clear` to clear all non-system persistent keys, or
 * `ExternalSystemsSimulator.Clear.<endpoint>[.Configuration|.Statistics]` to clear entries matching the payload.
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
 * See {@see CleanConfigurationSettings}
 */
@Task.Task()
export class CleanConfigurationTask extends TaskBase implements CleanConfigurationSettings {
    private readonly _clearSimulatorCallback: MessageBusCallback<any> = async (subject, newRunningConfig, reply) => {
        try {
            this._logger.info(`Received message on subject: ${subject} with data: ${JSON.stringify(newRunningConfig)}`);

            // Keys prefixed with "_" are reserved for Connect IoT internals and must not be wiped.
            const keys = this._dataStore.listKeys(DataStoreLocation.Persistent)
                .filter((key) => !key.startsWith("_"));
            this._logger.warning(`Clearing all non system keys from Persistent store -> ${keys}`);

            for (const key of keys) {
                // Storing `undefined` deletes the entry from DataStore.
                await this._dataStore.store(key, undefined, DataStoreLocation.Persistent);
            }

            // Invalidate the cached RunningConfig so subsequent reads reload defaults.
            RunningConfig.Reset();

            reply?.({ content: { message: "Simulator cleared" } });
        } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            this._logger.error(`Failed to clear simulator: ${err.message}`);
            reply?.({ error: err.message });
        }
    };

    private readonly _clearEndpointCallback: MessageBusCallback<any> = async (subject, data, reply) => {
        try {
            this._logger.info(`Received message on subject: ${subject} with data: ${JSON.stringify(data)}`);

            const parsedTopic = ParseUtils.ParseTopic(subject);
            const sub = parsedTopic?.subsection;
            const endpoint = parsedTopic?.endpoint;

            if (!endpoint) {
                const message = `Invalid topic '${subject}': missing endpoint name`;
                this._logger.warning(message);
                reply?.({ error: message });
                return;
            }

            // Default to `{}` when no filter payload is sent so all entries match and get cleared.
            const filterTemplate = data ?? {};

            if (sub) {
                switch (sub) {
                    case "Configuration": {
                        // Use StoreList instead of calling `.Store()` on the result because
                        // filtered results are plain Arrays (or undefined when empty).
                        const remaining = await ParseUtils.GetUnmatchedFilteredList<EndpointConfig>(EndpointConfig, endpoint, filterTemplate);
                        await EndpointConfig.StoreList(endpoint, remaining);
                        break;
                    }
                    case "Statistics": {
                        const remaining = await ParseUtils.GetUnmatchedFilteredList<EndpointStatistic>(EndpointStatistic, endpoint, filterTemplate);
                        await EndpointStatistic.StoreList(endpoint, remaining);
                        break;
                    }
                    default: {
                        const message = `Unknown subsection '${sub}' in topic '${subject}'`;
                        this._logger.warning(message);
                        reply?.({ error: message });
                        return;
                    }
                }
            } else {
                const remainingConfigs = await ParseUtils.GetUnmatchedFilteredList<EndpointConfig>(EndpointConfig, endpoint, filterTemplate);
                await EndpointConfig.StoreList(endpoint, remainingConfigs);
                const remainingStats = await ParseUtils.GetUnmatchedFilteredList<EndpointStatistic>(EndpointStatistic, endpoint, filterTemplate);
                await EndpointStatistic.StoreList(endpoint, remainingStats);
            }

            reply?.({ content: "Endpoint cleared" });
        } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            this._logger.error(`Failed to clear endpoint on subject '${subject}': ${err.message}`);
            reply?.({ error: err.message });
        }
    };

    /** Properties Settings */
    /** Information about the example setting */
    example: string;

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

        this._messageBus.subscribe("ExternalSystemsSimulator.Clear", this._clearSimulatorCallback);
        this._messageBus.subscribe("ExternalSystemsSimulator.Clear.>", this._clearEndpointCallback);
    }

    /** Cleanup internal data, unregister any event handler, etc */
    public override async onDestroy(): Promise<void> {
        this._messageBus.unsubscribe("ExternalSystemsSimulator.Clear", this._clearSimulatorCallback);
        this._messageBus.unsubscribe("ExternalSystemsSimulator.Clear.>", this._clearEndpointCallback);
    }
}

// Add settings here
/** CleanConfiguration Settings object */
export interface CleanConfigurationSettings extends System.TaskDefaultSettings {
    /** Information about the example setting */
    example: string;
}
