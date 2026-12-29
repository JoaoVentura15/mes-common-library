import "reflect-metadata";
import { Task, TYPES } from "@criticalmanufacturing/connect-iot-controller-engine";
import EngineTestSuite from "@criticalmanufacturing/connect-iot-controller-engine/dist/test";
import { DataStoreMock } from "@criticalmanufacturing/connect-iot-controller-engine/dist/test/mocks/data-store.mock";
import * as chai from "chai";

import {
    ConfigureSimulatorTask,
    ConfigureSimulatorSettings
} from "../../../../src/tasks/configureSimulator/configureSimulator.task";
import { EndpointConfig } from "../../../../src/common/model/EndpointConfig";
import { RunningConfig } from "../../../../src/common/model/RunningConfig";
import { RunningMode } from "../../../../src/common/model/RunningMode";
import { StoredObjectStore } from "../../../../src/common/model/StoredObject";

describe("ConfigureSimulator Task tests", () => {

    let dataStoreMock: DataStoreMock;
    beforeEach(() => {
        dataStoreMock = new DataStoreMock();
        StoredObjectStore.Initialize(dataStoreMock);
        RunningConfig.Reset();
    });

    // eslint-disable-next-line @typescript-eslint/ban-types
    const configureSimulatorTestFactory = (settings: ConfigureSimulatorSettings | undefined, trigger: Function, validate: Function): void => {

        const taskDefinition = {
            class: ConfigureSimulatorTask,
            id: "0",
            settings: (settings || {
                example: "Hello World",
            } as ConfigureSimulatorSettings)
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
        configureSimulatorTestFactory(undefined,
            (outputs: Map<string, Task.Output<any>>) => {
                outputs.get("activate")?.emit(true);
            }, (changes: Task.Changes) => {
                chai.expect(changes["success"].currentValue).to.equal(true);
                done();
            });
    });

    it("should allow switching RunningMode back to Full (0) and setting empty DefaultResponseBody", async () => {
        const task = new ConfigureSimulatorTask();
        (task as any)._dataStore = dataStoreMock;
        (task as any)._logger = { info: () => {}, warning: () => {}, error: () => {}, debug: () => {} };

        await (task as any)._configureSimulatorCallback(
            "ExternalSystemsSimulator.Configure",
            { RunningMode: RunningMode.NoStatistics, DefaultStatusCode: 202 },
            () => {}
        );
        let cfg = await RunningConfig.Retrieve();
        chai.expect(cfg.RunningMode).to.equal(RunningMode.NoStatistics);
        chai.expect(cfg.DefaultStatusCode).to.equal(202);

        await (task as any)._configureSimulatorCallback(
            "ExternalSystemsSimulator.Configure",
            { RunningMode: RunningMode.Full, DefaultResponseBody: "" },
            () => {}
        );
        RunningConfig.Reset();
        cfg = await RunningConfig.Retrieve();
        chai.expect(cfg.RunningMode).to.equal(RunningMode.Full);
        chai.expect(cfg.DefaultResponseBody).to.equal("");
    });

    it("should store endpoint configs under parsed endpoint key with _config suffix", async () => {
        const task = new ConfigureSimulatorTask();
        (task as any)._dataStore = dataStoreMock;
        (task as any)._logger = { info: () => {}, warning: () => {}, error: () => {}, debug: () => {} };

        await (task as any)._configureEndpointCallback(
            "ExternalSystemsSimulator.Configure.orders",
            { StatusCode: 201, BodyToSend: { ok: true } },
            () => {}
        );

        const stored = await EndpointConfig.Retrieve<EndpointConfig>("orders");
        chai.expect(stored).to.have.lengthOf(1);
        chai.expect(stored?.[0].StatusCode).to.equal(201);
        chai.expect(stored?.[0].Id).to.be.a("string");
    });
});
