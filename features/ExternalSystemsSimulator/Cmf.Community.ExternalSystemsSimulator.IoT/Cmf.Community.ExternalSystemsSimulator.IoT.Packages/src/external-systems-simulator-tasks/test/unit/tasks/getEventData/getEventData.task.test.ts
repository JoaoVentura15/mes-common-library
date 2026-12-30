import "reflect-metadata";
import { Task, TYPES } from "@criticalmanufacturing/connect-iot-controller-engine";
import EngineTestSuite from "@criticalmanufacturing/connect-iot-controller-engine/dist/test";
import { DataStoreMock } from "@criticalmanufacturing/connect-iot-controller-engine/dist/test/mocks/data-store.mock";
import * as chai from "chai";

import {
    GetEventDataTask,
    GetEventDataSettings
} from "../../../../src/tasks/getEventData/getEventData.task";
import { EndpointConfig } from "../../../../src/common/model/EndpointConfig";
import { StoredObjectStore } from "../../../../src/common/model/StoredObject";

describe("GetEventData Task tests", () => {

    let dataStoreMock: DataStoreMock;
    beforeEach(() => {
        dataStoreMock = new DataStoreMock();
        StoredObjectStore.Initialize(dataStoreMock);
    });

    // eslint-disable-next-line @typescript-eslint/ban-types
    const getEventDataTestFactory = (settings: GetEventDataSettings | undefined, trigger: Function, validate: Function): void => {

        const taskDefinition = {
            class: GetEventDataTask,
            id: "0",
            settings: (settings || {
                example: "Hello World",
            } as GetEventDataSettings)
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
                        this["eventRawData"] = new Task.Output<any>();
                        this._outputs.set("eventRawData", this["eventRawData"]);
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
            { sourceId: "1", outputName: `eventRawData`, targetId: "0", inputName: "eventRawData", },
            { sourceId: "0", outputName: `runningEndpointConfig`, targetId: "1", inputName: "runningEndpointConfig", },
            { sourceId: "0", outputName: `outRequestId`, targetId: "1", inputName: "outRequestId", },
            { sourceId: "0", outputName: `success`, targetId: "1", inputName: "success", },
            { sourceId: "0", outputName: `error`, targetId: "1", inputName: "error", },
        ],
        undefined,
        (containerId) => {
            containerId.unbind(TYPES.System.PersistedDataStore);
            containerId.bind(TYPES.System.PersistedDataStore).toConstantValue(dataStoreMock);
        });
    };

    it("should get success and interpolate configured endpoint response", (done) => {
        EndpointConfig.StoreList("orders", [
            new EndpointConfig({ StatusCode: 201, BodyToSend: { id: "{{orderId}}" } })
        ]).then(() => {
            getEventDataTestFactory(undefined,
                (outputs: Map<string, Task.Output<any>>) => {
                    outputs.get("eventRawData")?.emit({
                        event: { Name: "orders", ExtendedData: "" },
                        values: [
                            { property: { Name: "MessageBody" }, value: { orderId: "ORD-9" } },
                            { property: { Name: "RequestId" }, value: "req-9" }
                        ]
                    });
                    outputs.get("activate")?.emit(true);
                }, (changes: Task.Changes) => {
                    if (changes["success"]) {
                        try {
                            chai.expect(changes["success"].currentValue).to.equal(true);
                            chai.expect(changes["outRequestId"].currentValue).to.equal("req-9");
                            chai.expect(changes["runningEndpointConfig"].currentValue.BodyToSend).to.deep.equal({ id: "ORD-9" });
                            done();
                        } catch (err) {
                            done(err);
                        }
                    }
                });
        });
    });

    it("should emit error when eventRawData is missing", (done) => {
        getEventDataTestFactory(undefined,
            (outputs: Map<string, Task.Output<any>>) => {
                outputs.get("activate")?.emit(true);
            }, (changes: Task.Changes) => {
                chai.expect(changes["error"].currentValue).to.be.instanceOf(Error);
                done();
            });
    });
});
