/* Configuration tools for deployments, automation and applications. */
import { applicationTools } from "./application";
import { ciTools } from "./ci";
import { composeTools } from "./compose";
import { kubernetesTools } from "./kubernetes";
import type { YamlTool } from "../spec";

export const platformTools: Record<string, YamlTool> = {
  ...applicationTools,
  ...ciTools,
  ...composeTools,
  ...kubernetesTools,
};
