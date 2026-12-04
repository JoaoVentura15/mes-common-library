# ADO Telemetry

`Cmf.Community.AdoTelemetry` provides Azure DevOps telemetry event definitions, datasets and Grafana dashboards for MES 11.2.3. It does not depend on the `cmf-audit` plugin. The optional `cmf-audit pipeline-runs` command can publish events to an installation; another publisher can use the same event definitions.

The root package depends on the Data, ExportedObjects and Grafana packages. Install them through the normal MES package deployment process. Build and install the matching platform dependencies for the target MES. The feature has not yet been verified on a clean environment or on MES 11.3.

The authoritative event contract is [001-ADOTelemetry-IoTEvents.json](AdoTelemetry.Data/MasterData/11230.0.1/001-ADOTelemetry-IoTEvents.json). Each `IoTSchemaProperties` entry specifies the event name, column name, description, data type, required status, index status and index order. Event definitions use merge duplicate handling and retention 0. Publishers must supply the required indexed fields and timestamps defined there. The dashboards expect the ADO Data folder and the platform datasource configured in the Grafana package.

The included dashboards cover pipeline runs, investigation, capacity and test quality, PR flow, release flow, sprint handoff, team progress and forecasting. Some dashboards require particular event types and appropriate project field mappings; an empty panel alone does not establish a collection failure.

Build and pack each package with the CM CLI from this directory. Configure package repositories and platform dependencies for the target environment before installation. No collector, registry credentials or environment-specific secrets are bundled in these packages.
