/* UUID & ID tools: database family (21 tools). */
import type { IdTool } from "../core/spec";
import { genericTools } from "./database-generic";
import { migrateTools } from "./database-migrate";
import { miscTools } from "./database-misc";
import { redisTools } from "./database-redis";
import { vendorTools } from "./database-vendor";

export const databaseTools: Record<string, IdTool> = { ...genericTools, ...vendorTools, ...migrateTools, ...miscTools, ...redisTools };
