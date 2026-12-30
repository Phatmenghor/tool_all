import { load } from "js-yaml";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

for (const resource of [
  "configmap",
  "cronjob",
  "daemonset",
  "deployment",
  "hpa",
  "ingress",
  "job",
  "namespace",
  "networkpolicy",
  "persistentvolume",
  "persistentvolumeclaim",
  "rbac",
  "secret",
]) {
  const slug = `kubernetes-${resource}-generator`;
  kat("yaml-tools", slug, "Kubernetes resource scope and custom name", async () => {
    const manifest = load(await run("yaml-tools", slug, { name: "app-74", namespace: "qa-74" }));
    expect(manifest).toHaveProperty("metadata.name", "app-74");
    if (["namespace", "persistentvolume"].includes(resource)) {
      expect(manifest).not.toHaveProperty("metadata.namespace");
    } else {
      expect(manifest).toHaveProperty("metadata.namespace", "qa-74");
    }
  });
}
