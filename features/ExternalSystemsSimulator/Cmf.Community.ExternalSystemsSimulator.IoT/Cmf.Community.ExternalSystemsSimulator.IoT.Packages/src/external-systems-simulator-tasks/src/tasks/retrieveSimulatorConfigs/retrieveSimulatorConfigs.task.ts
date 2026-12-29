import { Task, System, TaskBase } from "@criticalmanufacturing/connect-iot-controller-engine";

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
    }

    /** Cleanup internal data, unregister any event handler, etc */
    public override async onDestroy(): Promise<void> {
    }
}

// Add settings here
/** RetrieveSimulatorConfigs Settings object */
export interface RetrieveSimulatorConfigsSettings extends System.TaskDefaultSettings {
    /** Information about the example setting */
    example: string;
}
