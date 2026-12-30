import "reflect-metadata";
import { Task, TYPES } from "@criticalmanufacturing/connect-iot-controller-engine";
import EngineTestSuite from "@criticalmanufacturing/connect-iot-controller-engine/dist/test";
import { DriverProxyMock } from "@criticalmanufacturing/connect-iot-controller-engine/dist/test/mocks/driver-proxy.mock";
import { DataStoreMock } from "@criticalmanufacturing/connect-iot-controller-engine/dist/test/mocks/data-store.mock";
import * as chai from "chai";

import {
    CreateAndSendBodyResponseTask,
    CreateAndSendBodyResponseSettings
} from "../../../../src/tasks/createAndSendBodyResponse/createAndSendBodyResponse.task";
import { EndpointStatistic } from "../../../../src/common/model/EndpointStatistics";
import { RunningConfig } from "../../../../src/common/model/RunningConfig";
import { RunningMode } from "../../../../src/common/model/RunningMode";

describe("CreateAndSendBodyResponse Task tests", () => {

    let driverMock: DriverProxyMock;
    let dataStoreMock: DataStoreMock;
    let sentReplies: Array<{ requestId: string; body: any; statusCode: number }>;

    beforeEach(() => {
        driverMock = new DriverProxyMock();
        dataStoreMock = new DataStoreMock();
        sentReplies = [];
        RunningConfig.Reset();
        driverMock.registerCustomCommandHandler("Request Reply Command", (params: Map<string, any>) => {
            sentReplies.push({
                requestId: params.get("RequestId"),
                body: params.get("Body"),
                statusCode: params.get("StatusCode")
            });
            return {};
        });
    });

    // eslint-disable-next-line @typescript-eslint/ban-types
    const createAndSendBodyResponseTestFactory = (settings: CreateAndSendBodyResponseSettings | undefined, trigger: Function, validate: Function): void => {

        const taskDefinition = {
            class: CreateAndSendBodyResponseTask,
            id: "0",
            settings: (settings || {
                timeoutKey: 60000,
            } as CreateAndSendBodyResponseSettings)
        };

        EngineTestSuite.createTasks([
            taskDefinition,
            {
                id: "1",
                class: Task.Task({
                    name: "mockTask"
                })(class MockTask implements Task.TaskInstance {
                    [key: string]: any;
                    _outputs: Map<string, Task.Output<any>> = new Map<string, Task.Output<any>>();

                    async onBeforeInit(): Promise<void> {
                        this["activate"] = new Task.Output<any>();
                        this._outputs.set("activate", this["activate"]);
                        this["requestId"] = new Task.Output<string>();
                        this._outputs.set("requestId", this["requestId"]);
                        this["subject"] = new Task.Output<string>();
                        this._outputs.set("subject", this["subject"]);
                        this["body"] = new Task.Output<object>();
                        this._outputs.set("body", this["body"]);
                        this["runningEndpointConfig"] = new Task.Output<object>();
                        this._outputs.set("runningEndpointConfig", this["runningEndpointConfig"]);
                    }

                    async onInit(): Promise<void> {
                        trigger(this._outputs);
                    }

                    async onChanges(changes: Task.Changes): Promise<void> {
                        validate(changes);
                    }
                })
            }
        ], [
            { sourceId: "1", outputName: `activate`, targetId: "0", inputName: "activate", },
            { sourceId: "1", outputName: `requestId`, targetId: "0", inputName: "requestId", },
            { sourceId: "1", outputName: `subject`, targetId: "0", inputName: "subject", },
            { sourceId: "1", outputName: `body`, targetId: "0", inputName: "body", },
            { sourceId: "1", outputName: `runningEndpointConfig`, targetId: "0", inputName: "runningEndpointConfig", },
            { sourceId: "0", outputName: `success`, targetId: "1", inputName: "success", },
            { sourceId: "0", outputName: `error`, targetId: "1", inputName: "error", },
        ],
        driverMock,
        (containerId) => {
            containerId.unbind(TYPES.System.PersistedDataStore);
            containerId.bind(TYPES.System.PersistedDataStore).toConstantValue(dataStoreMock);
        });
    };

    it("should get success when activated and record statistics", (done) => {
        createAndSendBodyResponseTestFactory(undefined,
            (outputs: Map<string, Task.Output<any>>) => {
                outputs.get("requestId")?.emit("req-1");
                outputs.get("subject")?.emit("orders");
                outputs.get("body")?.emit({ orderId: "42" });
                outputs.get("runningEndpointConfig")?.emit({ StatusCode: 201, BodyToSend: { created: true } });
                outputs.get("activate")?.emit(true);
            }, async (changes: Task.Changes) => {
                try {
                    chai.expect(changes["success"].currentValue).to.equal(true);
                    chai.expect(sentReplies).to.deep.equal([
                        { requestId: "req-1", body: { created: true }, statusCode: 201 }
                    ]);
                    const stats = await EndpointStatistic.Retrieve<EndpointStatistic>("orders");
                    chai.expect(stats).to.have.lengthOf(1);
                    chai.expect(stats?.[0].StatusCodeSent).to.equal(201);
                    done();
                } catch (err) {
                    done(err);
                }
            });
    });

    it("should handle NoStatistics mode safely when endpointConfig is null", (done) => {
        createAndSendBodyResponseTestFactory(undefined,
            async (outputs: Map<string, Task.Output<any>>) => {
                const cfg = await RunningConfig.Retrieve();
                cfg.RunningMode = RunningMode.NoStatistics;
                cfg.DefaultStatusCode = 204;
                cfg.DefaultResponseBody = "{\"ok\":\"{{name}}\"}";
                await cfg.Store();

                outputs.get("requestId")?.emit("req-2");
                outputs.get("subject")?.emit("orders");
                outputs.get("body")?.emit({ name: "abc" });
                outputs.get("activate")?.emit(true);
            }, async (changes: Task.Changes) => {
                try {
                    chai.expect(changes["success"].currentValue).to.equal(true);
                    chai.expect(sentReplies).to.deep.equal([
                        { requestId: "req-2", body: "{\"ok\":\"abc\"}", statusCode: 204 }
                    ]);
                    const stats = await EndpointStatistic.Retrieve<EndpointStatistic>("orders");
                    chai.expect(stats).to.equal(undefined);
                    done();
                } catch (err) {
                    done(err);
                }
            });
    });
});
