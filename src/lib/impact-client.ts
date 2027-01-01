import { callJobApi } from "./cv-import";
import type { ImpactGenerateInput, ImpactGeneratedContent } from "./impact-ai";

export interface ImpactGenerateApiResult extends ImpactGeneratedContent {
  provider?: string;
  model?: string;
  warning?: string;
}

/** Demande à Aubaine AI (Worker) une proposition de projet structurée à relire. */
export function generateImpactProject(input: ImpactGenerateInput): Promise<ImpactGenerateApiResult> {
  return callJobApi<ImpactGenerateApiResult>(
    "/api/impact/generate",
    { ...input } as unknown as Record<string, unknown>,
    true,
  );
}
