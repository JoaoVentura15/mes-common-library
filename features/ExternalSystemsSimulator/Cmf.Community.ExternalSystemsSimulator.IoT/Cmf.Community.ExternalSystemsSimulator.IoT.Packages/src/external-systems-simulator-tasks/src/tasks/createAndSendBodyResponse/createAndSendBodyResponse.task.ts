import { Task, System, TaskBase } from "@criticalmanufacturing/connect-iot-controller-engine";
import { EndpointConfig } from "../../common/model/EndpointConfig";
import { RunningConfig } from "../../common/model/RunningConfig";
import { RunningMode } from "../../common/model/RunningMode";
import { EndpointStatistic } from "../../common/model/EndpointStatistics";
import { StoredObjectStore } from "../../common/model/StoredObject";
import { InterpolationUtilities } from "../../common/utilities/interpolationUtilities";

/** Default values for settings */
export const SETTINGS_DEFAULTS: CreateAndSendBodyResponseSettings = {
    timeoutKey: 60000,
};

/**
 * @whatItDoes
 *
 * Records endpoint statistics (when enabled) and sends the HTTP reply through the RestServer driver.
 *
 * @howToUse
 *
 * Connect RequestId, Subject, Body, RunningEndpointConfig, StatusCode, and optionally Error, then activate.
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
 * See {@see CreateAndSendBodyResponseSettings}
 */
@Task.Task()
export class CreateAndSendBodyResponseTask extends TaskBase implements CreateAndSendBodyResponseSettings {

    /** **Inputs** */
    /** RequestId */
    public requestId: string = "";
    /** Subject */
    public subject: string = "";
    /** Body */
    public body: object | null = null;
    /** RunningEndpointConfig */
    public runningEndpointConfig: object | null = null;
    /** StatusCode */
    public statusCode: number = 500;
    /** Error */
    public Error: object | null = null;

    /** Properties Settings */
    /** Maximum amount of time (in ms) to wait for the event to occur before disable the handler */
    timeoutKey: number;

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
            const endpointConfig = this.runningEndpointConfig as EndpointConfig | null | undefined;
            const currentRunningConfig = await RunningConfig.Retrieve();
            const subject = this.subject;
            const requestBody = (this.body ?? {}) as Record<string, any>;

            if (this.Error) {
                // Only record error statistics when statistics collection is enabled.
                if (currentRunningConfig.RunningMode !== RunningMode.NoStatistics) {
                    const currentEndpointStat = (await EndpointStatistic.Retrieve<EndpointStatistic>(subject)) ?? [];
                    const statistic = new EndpointStatistic();
                    statistic.RequestId = this.requestId;
                    statistic.ReceivedBody = this.body;
                    statistic.Error = this.Error;
                    statistic.StatusCodeSent = 500;
                    currentEndpointStat.push(statistic);
                    await EndpointStatistic.StoreList(subject, currentEndpointStat);
                }

                await this.sendReplyAsync(this.requestId, this.Error, 500);
                this.success.emit(true);
                return;
            }

            // Do not re-interpolate `endpointConfig.BodyToSend` because GetEventDataTask already
            // interpolated it — re-running would evaluate `{{...}}` contained inside request values.
            // Only interpolate the fallback DefaultResponseBody when no configured body is present.
            const hasConfiguredBody = endpointConfig?.BodyToSend !== undefined && endpointConfig?.BodyToSend !== null;
            const replyBody = hasConfiguredBody
                ? endpointConfig!.BodyToSend
                : InterpolationUtilities.interpolateObject(currentRunningConfig.DefaultResponseBody, requestBody);
            const replyStatusCode = endpointConfig?.StatusCode ?? currentRunningConfig.DefaultStatusCode ?? this.statusCode ?? 200;

            if (currentRunningConfig.RunningMode !== RunningMode.NoStatistics) {
                const currentEndpointStat = (await EndpointStatistic.Retrieve<EndpointStatistic>(subject)) ?? [];
                this._logger.info("Current Stat Data " + JSON.stringify(currentEndpointStat));

                const statistic = new EndpointStatistic();
                statistic.RequestId = this.requestId;
                statistic.ReceivedBody = this.body;
                if (endpointConfig) {
                    statistic.EndpointConfig = endpointConfig;
                }
                statistic.ReplySent = replyBody;
                statistic.StatusCodeSent = replyStatusCode;

                currentEndpointStat.push(statistic);
                await EndpointStatistic.StoreList(subject, currentEndpointStat);
                this._logger.info("Stored on " + subject + " the data " + JSON.stringify(currentEndpointStat));
            }

            await this.sendReplyAsync(this.requestId, replyBody, replyStatusCode);
            this.success.emit(true);
        } catch (error) {
            this._logger.error("Failed to send reply: " + error);
            this.error.emit(error instanceof Error ? error : new Error(String(error)));
        }
    }

    public async sendReplyAsync(requestId: string, body: any, statusCode: number): Promise<any> {
        return await this._driverProxy.executeCommand("Request Reply Command", new Map<string, any>([
            ["RequestId", requestId],
            ["Body", body],
            ["StatusCode", statusCode]
        ]));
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
/** CreateAndSendBodyResponse Settings object */
export interface CreateAndSendBodyResponseSettings extends System.TaskDefaultSettings {
    /** Maximum amount of time (in ms) to wait for the event to occur before disable the handler */
    timeoutKey: number;
}
