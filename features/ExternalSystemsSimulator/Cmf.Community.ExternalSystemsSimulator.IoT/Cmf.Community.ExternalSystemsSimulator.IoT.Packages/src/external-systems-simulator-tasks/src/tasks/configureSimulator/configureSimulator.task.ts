import { Task, System, TaskBase } from "@criticalmanufacturing/connect-iot-controller-engine";
import { MessageBusCallback } from "@criticalmanufacturing/connect-iot-controller-engine/dist/types/communication/messageBus";
import { RunningConfig } from "../../common/model/RunningConfig";
import { EndpointConfig } from "../../common/model/EndpointConfig";
import { StoredObject, StoredObjectList, StoredObjectStore } from "../../common/model/StoredObject";

/** Default values for settings */
export const SETTINGS_DEFAULTS: ConfigureSimulatorSettings = {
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
 * See {@see ConfigureSimulatorSettings}
 */
@Task.Task()
export class ConfigureSimulatorTask extends TaskBase implements ConfigureSimulatorSettings {

    /** Accessor helper for untyped properties and output emitters. */
    // [key: string]: any;

    /** **Inputs** */


    /** **Outputs** */


    /** Properties Settings */
	/** Information about the example setting */
	example: string;

private _configureSimulatorCallback = this.configureSimulator();
private _configureEndpointCallback = this.configureEndpoint();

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

        StoredObjectStore.Initialize(this._dataStore);
        
        this._messageBus.subscribe("ExternalSystemsSimulator.Configure", await this._configureSimulatorCallback);
        this._messageBus.subscribe("ExternalSystemsSimulator.Configure.>", await this._configureEndpointCallback);        
    }

    /** Cleanup internal data, unregister any event handler, etc */
    public override async onDestroy(): Promise<void> {
        this._messageBus.unsubscribe("ExternalSystemsSimulator.Configure", await this._configureSimulatorCallback);
        this._messageBus.unsubscribe("ExternalSystemsSimulator.Configure.>", await this._configureEndpointCallback);        
    }

    public async configureSimulator(): Promise<MessageBusCallback<any>> {
        return async (subject, newRunningConfig, reply) => {
            this._logger.info(`Received message on subject: ${subject} with data: ${JSON.stringify(newRunningConfig)}`);

            let currentRunningConfig = await RunningConfig.Retrieve();
                        
            if(newRunningConfig.DefaultResponseBody){
                currentRunningConfig.DefaultResponseBody = newRunningConfig.DefaultResponseBody;
            }
            if(newRunningConfig.DefaultStatusCode){
                currentRunningConfig.DefaultStatusCode = newRunningConfig.DefaultStatusCode;
            }
            if(newRunningConfig.RunningMode){
                currentRunningConfig.RunningMode = newRunningConfig.RunningMode;
            }

            await currentRunningConfig?.Store();
            
            reply({ content: currentRunningConfig });
        };
    }

    public async configureEndpoint(): Promise<MessageBusCallback<any>> {
        return async (subject, configuration, reply) => {
              this._logger.info(`Received message on subject: ${subject} with data: ${JSON.stringify(configuration)}`);

            let runningConfig = await EndpointConfig.Retrieve(subject);
            
            this._logger.debug(`Got ${subject} with data ${JSON.stringify(runningConfig)}`);

            if(!runningConfig){
                runningConfig = new StoredObjectList<EndpointConfig>();          
            }

            runningConfig.push(configuration);
            await runningConfig.Store(subject);
          
            this._logger.debug(`Storing ${subject} with data ${JSON.stringify(configuration)}`);
            reply({ content: runningConfig });
        };
    }
}

// Add settings here
/** ConfigureSimulator Settings object */
export interface ConfigureSimulatorSettings extends System.TaskDefaultSettings {
	/** Information about the example setting */
	example: string;
}


