import { Task, System, TaskBase } from "@criticalmanufacturing/connect-iot-controller-engine";
import { MessageBusCallback } from "@criticalmanufacturing/connect-iot-controller-engine/dist/types/communication/messageBus";
import { RunningConfig } from "../../common/model/RunningConfig";
import { ParseUtils } from "../../common/utilities/parseUtils";
import { EndpointConfig } from "../../common/model/EndpointConfig";
import { EndpointStatistic } from "../../common/model/EndpointStatistics";

/** Default values for settings */
export const SETTINGS_DEFAULTS: RetrieveSimulatorConfigsSettings = {
    example: "Hello World",
};

/**
 * @whatItDoes
 *
 * Placeholder task for retrieving simulator configurations.
 *
 * @howToUse
 *
 * Not yet implemented.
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

    private readonly _retrieveSimulatorCallback: MessageBusCallback<any> = async (subject, filter, reply) => {
        reply({ content: RunningConfig.Retrieve() });
    }

    private readonly _retrieveEndpointCallback: MessageBusCallback<any> = async (subject, filter, reply) => {
        const parsedTopic = ParseUtils.ParseTopic(subject);
        const sub = parsedTopic?.subsection;

        let replyToSend = {};
        
        var configList : EndpointConfig[] = [];
        let statList : EndpointStatistic[] = [];
        
        switch(sub){
            case "Configuration":
                configList = await EndpointConfig.Retrieve(subject);
                replyToSend = filter ? configList?.filter(x => ParseUtils.matchesTemplate(x, filter)) : configList;
                break;
            case "Statistics":
                statList = await EndpointStatistic.Retrieve(subject);
                replyToSend = filter ? statList?.filter(x => ParseUtils.matchesTemplate(x, filter)) : statList;
                break;
            default:
                let configToMatch = filter?.EndpointConfig;
                let statToMatch = filter?.EndpointStatistic;

                configList = await EndpointConfig.Retrieve(subject);
             statList = await EndpointStatistic.Retrieve(subject);

                replyToSend = {
                    EndpointConfig: configToMatch ? configList?.filter(x => ParseUtils.matchesTemplate(x, configToMatch)) : configList,
                    EndpointStatistic: statToMatch ? statList?.filter(x => ParseUtils.matchesTemplate(x, statToMatch)) : statList
                };
        } 

        reply({ content: replyToSend });
    }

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

    public override async onInit(): Promise<void> {
        this.sanitizeSettings(SETTINGS_DEFAULTS);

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
