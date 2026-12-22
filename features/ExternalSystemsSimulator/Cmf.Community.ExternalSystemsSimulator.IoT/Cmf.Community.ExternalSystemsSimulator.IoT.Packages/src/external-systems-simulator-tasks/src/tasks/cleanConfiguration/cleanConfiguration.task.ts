import { Task, System, TaskBase, DataStoreLocation } from "@criticalmanufacturing/connect-iot-controller-engine";
import { MessageBusCallback } from "@criticalmanufacturing/connect-iot-controller-engine/dist/types/communication/messageBus";
import { ParseUtils } from "../../common/utilities/parseUtils";
import { EndpointConfig } from "../../common/model/EndpointConfig";
import { EndpointStatistic } from "../../common/model/EndpointStatistics";

/** Default values for settings */
export const SETTINGS_DEFAULTS: CleanConfigurationSettings = {
	example: "Hello World",
};

/**
 * @whatItDoes
 *
 * This task does something ... describe here
 *
 * @howToUse
 *
 * yada yada yada
 *
 * ### Inputs
 * * `any` : **activate** - Activate the task
 *
 * ### Outputs
 *
 * * `bool`  : ** success ** - Triggered when the the task is executed with success
 * * `Error` : ** error ** - Triggered when the task failed for some reason
 *
 * ### Settings
 * See {@see CleanConfigurationSettings}
 */
@Task.Task()
export class CleanConfigurationTask extends TaskBase implements CleanConfigurationSettings {
    private _clearSimulatorCallback = this.clearSimulator();
    private _clearEndpointCallback = this.clearEndpoint();

    /** Accessor helper for untyped properties and output emitters. */
    // [key: string]: any;

    /** **Inputs** */


    /** **Outputs** */


    /** Properties Settings */
	/** Information about the example setting */
	example: string;

    /**
     * When one or more input values is changed this will be triggered,
     * @param changes Task changes
     */
    public override async onChanges(changes: Task.Changes): Promise<void> {
        if (changes["activate"]) {
            // It is advised to reset the activate to allow being reactivated without the value being different
            this.activate = undefined;

            // ... code here
            this.success.emit(true);

            // or
            this._logger.error(`Something very wrong just happened! Log it!`);
            this.error.emit(new Error ("Will stop processing, but Error output will be triggered with this value"));
        }
    }

    /** Right after settings are loaded, create the needed dynamic outputs. */
    public override async onBeforeInit(): Promise<void> {
    }

    /** Initialize this task, register any event handler, etc */
    public override async onInit(): Promise<void> {
        this.sanitizeSettings(SETTINGS_DEFAULTS);

        this._messageBus.subscribe("ExternalSystemsSimulator.Clear", await this._clearSimulatorCallback);
        this._messageBus.subscribe("ExternalSystemsSimulator.Clear.>", await this._clearEndpointCallback);       
    }

    /** Cleanup internal data, unregister any event handler, etc */
    public override async onDestroy(): Promise<void> {
        this._messageBus.unsubscribe("ExternalSystemsSimulator.Clear", await this._clearSimulatorCallback);
        this._messageBus.unsubscribe("ExternalSystemsSimulator.Clear.>", await this._clearEndpointCallback);        
    }

    public async clearSimulator(): Promise<MessageBusCallback<any>> {
        return async (subject, newRunningConfig, reply) => {
            this._logger.info(`Received message on subject: ${subject} with data: ${JSON.stringify(newRunningConfig)}`);

            var keys = await this._dataStore.listKeys(DataStoreLocation.Persistent);

            keys = keys.filter((key) => !key.startsWith('_'));
            this._logger.warning(`Clearing all non system keys from Persistent store -> ${keys}`);

            for(var key in keys){
                await this._dataStore.store(keys[key], undefined, DataStoreLocation.Persistent); 
            }
            
            reply({ content: {message : "Simulator cleared" }});
        };
    }

    public async clearEndpoint(): Promise<MessageBusCallback<any>> {
        return async (subject, data, reply) => {
            this._logger.info(`Received message on subject: ${subject} with data: ${JSON.stringify(data)}`);

            var parsedTopic = ParseUtils.ParseTopic(subject);
            
            if (parsedTopic){
                var sub = parsedTopic.subsection;
                var endpoint = parsedTopic.endpoint;
                
                if(sub){
                    switch(sub){
                        case "Configuration":
                            (await ParseUtils.GetUnmatchedFilteredList<EndpointConfig>(endpoint, data)).Store(endpoint);                    
                            break;
                        case "Statistics":
                            (await ParseUtils.GetUnmatchedFilteredList<EndpointStatistic>(endpoint, data)).Store(endpoint);
                            break;
                    }                    
                } else {
                    (await ParseUtils.GetUnmatchedFilteredList<EndpointConfig>(endpoint, data)).Store(endpoint);
                    (await ParseUtils.GetUnmatchedFilteredList<EndpointStatistic>(endpoint, data)).Store(endpoint);
                }

                reply({ content: "Endpoint cleared" });
            };
        }
    }
}

// Add settings here
/** CleanConfiguration Settings object */
export interface CleanConfigurationSettings extends System.TaskDefaultSettings {
	/** Information about the example setting */
	example: string;
}


