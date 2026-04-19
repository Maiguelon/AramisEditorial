import type { PlannerExecutionResult, PlannerProvider } from "@/server/modules/planner";

export type OrquestadorEventType =
  | "period_started"
  | "input_created"
  | "manual_run";

export type OrquestadorRunInput = {
  eventType: OrquestadorEventType;
  idPeriodo?: number | null;
  idInput?: number | null;
};

export type RunOrquestadorOptions = {
  plannerProvider?: PlannerProvider;
};

export type OrquestadorResolvedPlan = {
  mode: "initial_plan" | "replan";
  idPeriodo: number;
  idInput: number | null;
};

export type OrquestadorSkippedResult = {
  skipped: true;
  reason: string;
  resolvedPlan: OrquestadorResolvedPlan | null;
  plannerExecution: null;
};

export type OrquestadorExecutedResult = {
  skipped: false;
  reason: string;
  resolvedPlan: OrquestadorResolvedPlan;
  plannerExecution: PlannerExecutionResult;
};

export type OrquestadorResult =
  | OrquestadorSkippedResult
  | OrquestadorExecutedResult;
