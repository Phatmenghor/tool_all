/** Loosely typed tool options: each handler reads its own keys from the form values. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- handlers index free-form option bags by key
export type ToolParams = Record<string, any>;
