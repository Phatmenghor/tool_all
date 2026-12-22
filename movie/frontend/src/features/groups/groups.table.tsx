import { classificationTableColumns } from "../shared/classification";
import type { Group } from "./groups.model";

/** Builds columns and row actions for the groups table. */
export const groupsTableColumns = classificationTableColumns<Group>;
