/* XML engines, shared by the client registry and the verification runner. */
import type { ReportEngine } from "../shared/report";
import { analysisTools, editTools } from "./tools/edit";
import { convertTools } from "./tools/convert";
import { codeTools } from "./tools/code";
import { encryptionTools } from "./tools/encryption";
import { feedTools } from "./tools/feeds";
import { rpcTools } from "./tools/rpc";
import { processTools } from "./tools/process";
import { generationTools, integrationTools } from "./tools/protocol";
import { queryTools } from "./tools/query";
import { signatureTools } from "./tools/signature";
import { xqueryTools } from "./tools/xquery";
import { xsltTools } from "./tools/xslt";
import { xsdValidatorTools } from "./tools/xsd-validator";
import { dtdTools } from "./tools/dtd";
import { schemaTools } from "./tools/schema";
import { securityTools } from "./tools/security";
import { wsdlTools } from "./tools/wsdl";
import { referenceTools } from "./reference";
import type { XmlTool } from "./tools/spec";
import { ClientToolError } from "../shared/report";
import { khXmlMessage } from "./core/kh";

const ALL_TOOLS: Record<string, XmlTool> = {
  ...analysisTools,
  ...editTools,
  ...convertTools,
  ...codeTools,
  ...encryptionTools,
  ...processTools,
  ...generationTools,
  ...integrationTools,
  ...feedTools,
  ...rpcTools,
  ...queryTools,
  ...securityTools,
  ...signatureTools,
  ...schemaTools,
  ...dtdTools,
  ...xsdValidatorTools,
  ...xqueryTools,
  ...xsltTools,
  ...wsdlTools,
  ...referenceTools,
};

/** Every engine reports its errors in the page language, including the few built from English fragments. */
const relocalize = (error: unknown): never => {
  if (!(error instanceof Error)) throw error;
  const message = khXmlMessage(error.message);
  if (message === error.message) throw error;
  throw error instanceof ClientToolError ? new ClientToolError(error.code, message) : new Error(message);
};

/** Keeps a synchronous engine synchronous: only the error text changes. */
const localized = (spec: XmlTool): XmlTool => ({
  ...spec,
  run: (input) => {
    try {
      const result = spec.run(input);
      return result instanceof Promise ? result.catch(relocalize) : result;
    } catch (error) {
      return relocalize(error);
    }
  },
});

export const XML_TOOLS: Record<string, XmlTool> = Object.fromEntries(
  Object.entries(ALL_TOOLS).map(([slug, spec]) => [slug, localized(spec)]),
);

export const XML_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(XML_TOOLS).map(([slug, spec]) => [slug, spec.run]),
);
