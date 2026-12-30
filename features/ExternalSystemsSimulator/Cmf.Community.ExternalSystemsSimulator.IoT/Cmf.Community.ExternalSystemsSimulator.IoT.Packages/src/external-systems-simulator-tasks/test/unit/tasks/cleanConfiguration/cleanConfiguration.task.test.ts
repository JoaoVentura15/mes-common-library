import "reflect-metadata";
import { DataStoreLocation, Task, TYPES } from "@criticalmanufacturing/connect-iot-controller-engine";
import EngineTestSuite from "@criticalmanufacturing/connect-iot-controller-engine/dist/test";
import { DataStoreMock } from "@criticalmanufacturing/connect-iot-controller-engine/dist/test/mocks/data-store.mock";
import * as chai from "chai";

import {
    CleanConfigurationTask,
    CleanConfigurationSettings
} from "../../../../src/tasks/cleanConfiguration/cleanConfiguration.task";
import { EndpointConfig } from "../../../../src/common/model/EndpointConfig";
import { EndpointStatistic } from "../../../../src/common/model/EndpointStatistics";
import { RunningConfig } from "../../../../src/common/model/RunningConfig";
import { StoredObjectStore } from "../../../../src/common/model/StoredObject";

describe("CleanConfiguration Task tests", () => {

    let dataStoreMock: DataStoreMock;
    beforeEach(() => {
        dataStoreMock = new DataStoreMock();
        StoredObjectStore.Initialize(dataStoreMock);
        RunningConfig.Reset();
    });

    // eslint-disable-next-line @typescript-eslint/ban-types
    const cleanConfigurationTestFactory = (settings: CleanConfigurationSettings | undefined, trigger: Function, validate: Function): void => {

        const taskDefinition = {
            class: CleanConfigurationTask,
            id: "0",
            settings: (settings || {
                example: "Hello World",
            } as CleanConfigurationSettings)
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
            { sourceId: "0", outputName: `success`, targetId: "1", inputName: "success", },
            { sourceId: "0", outputName: `error`, targetId: "1", inputName: "error", },
        ],
        undefined,
        (containerId) => {
            containerId.unbind(TYPES.System.PersistedDataStore);
            containerId.bind(TYPES.System.PersistedDataStore).toConstantValue(dataStoreMock);
        });
    };

    it("should get success when activated", (done) => {
        cleanConfigurationTestFactory(undefined,
            (outputs: Map<string, Task.Output<any>>) => {
                outputs.get("activate")?.emit(true);
            }, (changes: Task.Changes) => {
                chai.expect(changes["success"].currentValue).to.equal(true);
                done();
            });
    });

    it("should clear non-system keys and reset RunningConfig cache", async () => {
        await dataStoreMock.store("_systemKey", "keep", DataStoreLocation.Persistent);
        await dataStoreMock.store("myEndpoint_config", [new EndpointConfig({ StatusCode: 201 })], DataStoreLocation.Persistent);
        const cfg = await RunningConfig.Retrieve();
        cfg.DefaultStatusCode = 418;
        await cfg.Store();

        const task = new CleanConfigurationTask();
        (task as any)._dataStore = dataStoreMock;
        (task as any)._logger = { info: () => {}, warning: () => {}, error: () => {}, debug: () => {} };

        let replyPayload: any;
        await (task as any)._clearSimulatorCallback("ExternalSystemsSimulator.Clear", {}, (r: any) => { replyPayload = r; });

        chai.expect(replyPayload).to.deep.equal({ content: { message: "Simulator cleared" } });
        chai.expect(await dataStoreMock.retrieve("_systemKey", undefined)).to.equal("keep");
        chai.expect(await dataStoreMock.retrieve("myEndpoint_config", undefined)).to.equal(undefined);
        chai.expect((await RunningConfig.Retrieve()).DefaultStatusCode).to.equal(200);
    });

    it("should clear matching endpoint config/stats and handle empty stores safely", async () => {
        await EndpointConfig.StoreList("orders", [
            new EndpointConfig({ Id: "1", StatusCode: 200, BodyToSend: { a: 1 } }),
            new EndpointConfig({ Id: "2", StatusCode: 404, BodyToSend: { a: 2 } })
        ]);
        await EndpointStatistic.StoreList("orders", []);

        const task = new CleanConfigurationTask();
        (task as any)._dataStore = dataStoreMock;
        (task as any)._logger = { info: () => {}, warning: () => {}, error: () => {}, debug: () => {} };

        let replyPayload: any;
        await (task as any)._clearEndpointCallback(
            "ExternalSystemsSimulator.Clear.orders.Configuration",
            { StatusCode: 404 },
            (r: any) => { replyPayload = r; }
        );
        chai.expect(replyPayload).to.deep.equal({ content: "Endpoint cleared" });
        const remaining = await EndpointConfig.Retrieve<EndpointConfig>("orders");
        chai.expect(remaining).to.have.lengthOf(1);
        chai.expect(remaining?.[0].Id).to.equal("1");

        // Clearing an endpoint with no stored entries should not throw
        await (task as any)._clearEndpointCallback("ExternalSystemsSimulator.Clear.nonexistent", undefined);

        // Unknown subsection should return error rather than falsely reporting success
        let unknownReply: any;
        await (task as any)._clearEndpointCallback(
            "ExternalSystemsSimulator.Clear.orders.Unknown",
            {},
            (r: any) => { unknownReply = r; }
        );
        chai.expect(unknownReply).to.have.property("error");
    });
});
