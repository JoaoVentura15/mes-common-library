import json
import unittest
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
VERSION = "11230.0.1"


def manifest(directory):
    return json.loads((ROOT / directory / "cmfpackage.json").read_text(encoding="utf-8"))


class StandaloneFeatureTests(unittest.TestCase):
    def test_feature_dependencies_are_self_contained(self):
        root = manifest("")
        packages = [manifest(name) for name in ("AdoTelemetry.Data", "AdoTelemetry.ExportedObjects", "AdoTelemetry.Grafana")]
        internal = {p["packageId"] for p in packages}
        dependencies = {d["id"] for d in root["dependencies"]}
        self.assertTrue(internal <= dependencies)
        self.assertFalse(any(d.startswith("Cmf.Audit") for p in [root, *packages] for d in [x["id"] for x in p.get("dependencies", [])]))
        self.assertTrue(all(p["version"] == root["version"] == VERSION for p in packages))

    def test_events_have_columns_and_unique_names(self):
        path = ROOT / "AdoTelemetry.Data" / "MasterData" / VERSION / "001-ADOTelemetry-IoTEvents.json"
        content = json.loads(path.read_text(encoding="utf-8"))
        events = [entry["Name"] for entry in content["<DM>IoTEventDefinition"].values()]
        properties = list(content["IoTSchemaProperties"].values())
        self.assertEqual(len(events), len(set(events)))
        self.assertEqual(set(events), {entry["IoTEventDefinitionName"] for entry in properties})
        for event in events:
            columns = [entry["Name"] for entry in properties if entry["IoTEventDefinitionName"] == event]
            self.assertEqual(len(columns), len(set(columns)), event)
            self.assertTrue(any(entry["IsRequired"] == "Yes" for entry in properties if entry["IoTEventDefinitionName"] == event), event)

    def test_datasets_and_dashboards_are_parseable(self):
        datasets = list((ROOT / "AdoTelemetry.ExportedObjects" / "ExportedObjects" / VERSION).glob("*.xml"))
        dashboards = list((ROOT / "AdoTelemetry.Grafana" / VERSION / "dashboards" / "ADO Data").glob("*.json"))
        self.assertGreater(len(datasets), 0)
        self.assertGreater(len(dashboards), 0)
        for dataset in datasets:
            ET.parse(dataset)
        for dashboard in dashboards:
            self.assertIsInstance(json.loads(dashboard.read_text(encoding="utf-8")), dict)


if __name__ == "__main__":
    unittest.main()
