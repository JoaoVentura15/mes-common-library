import "reflect-metadata";
import { Task, TYPES } from "@criticalmanufacturing/connect-iot-controller-engine";
import EngineTestSuite from "@criticalmanufacturing/connect-iot-controller-engine/dist/test";
import { DataStoreMock } from "@criticalmanufacturing/connect-iot-controller-engine/dist/test/mocks/data-store.mock";
import * as chai from "chai";

import {
    RetrieveSimulatorConfigsTask,
    RetrieveSimulatorConfigsSettings
} from "../../../../src/tasks/retrieveSimulatorConfigs/retrieveSimulatorConfigs.task";
import { EndpointConfig } from "../../../../src/common/model/EndpointConfig";
import { EndpointStatistic } from "../../../../src/common/model/EndpointStatistics";
import { RunningConfig } from "../../../../src/common/model/RunningConfig";
import { RunningMode } from "../../../../src/common/model/RunningMode";
import { StoredObjectStore } from "../../../../src/common/model/StoredObject";

describe("RetrieveSimulatorConfigs Task tests", () => {

    let dataStoreMock: DataStoreMock;
    beforeEach(() => {
        dataStoreMock = new DataStoreMock();
        StoredObjectStore.Initialize(dataStoreMock);
        RunningConfig.Reset();
    });

    const createTask = (): RetrieveSimulatorConfigsTask => {
        const task = new RetrieveSimulatorConfigsTask();
        (task as any)._dataStore = dataStoreMock;
        (task as any)._logger = { info: () => {}, warning: () => {}, error: () => {}, debug: () => {} };
        return task;
    };

    // eslint-disable-next-line @typescript-eslint/ban-types
    const retrieveSimulatorConfigsTestFactory = (settings: RetrieveSimulatorConfigsSettings | undefined, trigger: Function, validate: Function): void => {

        const taskDefinition = {
            class: RetrieveSimulatorConfigsTask,
            id: "0",
            settings: (settings || {
                example: "Hello World",
            } as RetrieveSimulatorConfigsSettings)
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
        retrieveSimulatorConfigsTestFactory(undefined,
            (outputs: Map<string, Task.Output<any>>) => {
                outputs.get("activate")?.emit(true);
            }, (changes: Task.Changes) => {
                chai.expect(changes["success"].currentValue).to.equal(true);
                done();
            });
    });

    it("should resolve and return RunningConfig on global retrieve", async () => {
        const cfg = await RunningConfig.Retrieve();
        cfg.DefaultStatusCode = 202;
        cfg.RunningMode = RunningMode.NoStatistics;
        await cfg.Store();

        const task = createTask();
        let replyPayload: any;
        await (task as any)._retrieveSimulatorCallback(
            "ExternalSystemsSimulator.Retrieve",
            {},
            (r: any) => { replyPayload = r; }
        );

        chai.expect(replyPayload.content).to.be.instanceOf(RunningConfig);
        chai.expect(replyPayload.content.DefaultStatusCode).to.equal(202);
        chai.expect(replyPayload.content.RunningMode).to.equal(RunningMode.NoStatistics);

        // Should not throw when reply callback is omitted
        await (task as any)._retrieveSimulatorCallback("ExternalSystemsSimulator.Retrieve", undefined);
    });

    it("should retrieve and filter endpoint Configuration, Statistics, and combined data", async () => {
        const config1 = new EndpointConfig({ Id: "c1", StatusCode: 200, BodyToSend: { ok: true } });
        const config2 = new EndpointConfig({ Id: "c2", StatusCode: 500, BodyToSend: { ok: false } });
        await EndpointConfig.StoreList("orders", [config1, config2]);

        const stat1 = Object.assign(new EndpointStatistic(), { RequestId: "r1", StatusCodeSent: 200, EndpointConfig: config1 });
        const stat2 = Object.assign(new EndpointStatistic(), { RequestId: "r2", StatusCodeSent: 500, EndpointConfig: config2 });
        await EndpointStatistic.StoreList("orders", [stat1, stat2]);

        const task = createTask();

        // Configuration with filter
        let replyPayload: any;
        await (task as any)._retrieveEndpointCallback(
            "ExternalSystemsSimulator.Retrieve.orders.Configuration",
            { StatusCode: 200 },
            (r: any) => { replyPayload = r; }
        );
        chai.expect(replyPayload.content).to.have.lengthOf(1);
        chai.expect(replyPayload.content[0].Id).to.equal("c1");

        // Statistics with filter
        await (task as any)._retrieveEndpointCallback(
            "ExternalSystemsSimulator.Retrieve.orders.Statistics",
            { RequestId: "r2" },
            (r: any) => { replyPayload = r; }
        );
        chai.expect(replyPayload.content).to.have.lengthOf(1);
        chai.expect(replyPayload.content[0].StatusCodeSent).to.equal(500);

        // Combined retrieval with nested filters
        await (task as any)._retrieveEndpointCallback(
            "ExternalSystemsSimulator.Retrieve.orders",
            { EndpointConfig: { Id: "c2" }, EndpointStatistic: { StatusCodeSent: 200 } },
            (r: any) => { replyPayload = r; }
        );
        chai.expect(replyPayload.content.EndpointConfig).to.have.lengthOf(1);
        chai.expect(replyPayload.content.EndpointConfig[0].Id).to.equal("c2");
        chai.expect(replyPayload.content.EndpointStatistic).to.have.lengthOf(1);
        chai.expect(replyPayload.content.EndpointStatistic[0].RequestId).to.equal("r1");

        // Empty filter returns all items
        await (task as any)._retrieveEndpointCallback(
            "ExternalSystemsSimulator.Retrieve.orders.Configuration",
            {},
            (r: any) => { replyPayload = r; }
        );
        chai.expect(replyPayload.content).to.have.lengthOf(2);
    });

    it("should return error messages for missing endpoint or unknown subsection and handle missing stores safely", async () => {
        const task = createTask();

        // Unknown subsection
        let replyPayload: any;
        await (task as any)._retrieveEndpointCallback(
            "ExternalSystemsSimulator.Retrieve.orders.Unknown",
            {},
            (r: any) => { replyPayload = r; }
        );
        chai.expect(replyPayload.content).to.include("Unknown subsection");

        // Missing endpoint
        replyPayload = undefined;
        await (task as any)._retrieveEndpointCallback(
            "ExternalSystemsSimulator.Retrieve",
            {},
            (r: any) => { replyPayload = r; }
        );
        chai.expect(replyPayload.content).to.include("missing endpoint name");

        // Nonexistent endpoint with no reply callback should not throw
        await (task as any)._retrieveEndpointCallback("ExternalSystemsSimulator.Retrieve.nonexistent", undefined);
    });
});
