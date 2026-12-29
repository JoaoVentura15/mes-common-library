import "reflect-metadata";
import { Task } from "@criticalmanufacturing/connect-iot-controller-engine";
import EngineTestSuite from "@criticalmanufacturing/connect-iot-controller-engine/dist/test";
import * as chai from "chai";

import {
    RetrieveSimulatorConfigsTask,
    RetrieveSimulatorConfigsSettings
} from "../../../../src/tasks/retrieveSimulatorConfigs/retrieveSimulatorConfigs.task";

describe("RetrieveSimulatorConfigs Task tests", () => {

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
        () => {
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
});
