"use client";

import { AppTabs } from "@/components/app-tabs";
import { ActionOutcomeConsole } from "@/components/editorial/action-outcome-console";
import { PendingTaskWorkspace } from "@/components/editorial/pending-task-workspace";
import { ReviewOverview } from "@/components/editorial/review-overview";
import {
  describePlannerOperation,
  formatDate,
  type EditorialCabinaProps,
} from "@/components/editorial/shared";
import { useEditorialCabinaController } from "@/components/editorial/use-editorial-cabina-controller";

export function EditorialCabina(props: EditorialCabinaProps) {
  const controller = useEditorialCabinaController(props);

  return (
    <main className="cabina-shell">
      <section className="cabina-topbar">
        <AppTabs />
        <div className="cabina-heading">
          <div>
            <p className="eyebrow">Aramis</p>
            <h1>Cabina editorial</h1>
          </div>
          <p>
            Revision interna por periodos, enfocada en aprobar piezas y ordenar
            ajustes del plan sin consola tecnica en el medio.
          </p>
        </div>
      </section>

      <ReviewOverview
        pendingPeriods={controller.pendingPeriods}
        completedPeriods={controller.completedPeriods}
        activePlans={controller.activePlans}
        selectedPendingPeriod={controller.selectedPendingPeriod}
        createPeriodOpen={controller.createPeriodOpen}
        createPeriodPlanId={controller.createPeriodPlanId}
        createPeriodStartDate={controller.createPeriodStartDate}
        keepPlanPieceCount={controller.keepPlanPieceCount}
        customPostCount={controller.customPostCount}
        customReelCount={controller.customReelCount}
        actionBusy={controller.actionBusy}
        onSelectPendingPeriod={(period) => {
          void controller.handleSelectReviewPeriod(period);
        }}
        onToggleCreatePeriodComposer={controller.toggleCreatePeriodComposer}
        onCloseCreatePeriodComposer={controller.closeCreatePeriodComposer}
        onCreatePeriodPlanChange={controller.handleCreatePeriodPlanChange}
        onCreatePeriodStartDateChange={controller.setCreatePeriodStartDate}
        onKeepPlanPieceCountChange={controller.setKeepPlanPieceCount}
        onCustomPostCountChange={controller.setCustomPostCount}
        onCustomReelCountChange={controller.setCustomReelCount}
        onCreatePeriod={() => {
          void controller.createPeriodo();
        }}
      />

      <PendingTaskWorkspace
        hasSelectedPeriodo={controller.selectedPeriodo != null}
        selectedTask={controller.selectedTask}
        selectedPeriodTasks={controller.selectedPeriodTasks}
        selectedTaskIndexInPeriod={controller.selectedTaskIndexInPeriod}
        previousTaskInPeriod={controller.previousTaskInPeriod}
        nextTaskInPeriod={controller.nextTaskInPeriod}
        selectedPeriodoLabel={
          controller.selectedPendingPeriod
            ? `${controller.selectedPendingPeriod.cliente.nombre} - ${controller.selectedPendingPeriod.etiquetaPeriodo}`
            : controller.selectedPeriodo
              ? `${controller.selectedPeriodo.planComercial.cliente.nombre} - ${formatDate(controller.selectedPeriodo.fechaInicio)}`
              : null
        }
        periodPieces={controller.visiblePiezas.map((pieza) => ({
          idPieza: pieza.idPieza,
          tipoPieza: pieza.tipoPieza,
          tituloTrabajo: pieza.tituloTrabajo,
          estado: pieza.estado.estado,
        }))}
        taskForm={controller.taskForm}
        regenFieldOpen={controller.regenFieldOpen}
        regenPrompt={controller.regenPrompt}
        regenBusyField={controller.regenBusyField}
        recreatePieceOpen={controller.recreatePieceOpen}
        recreatePiecePrompt={controller.recreatePiecePrompt}
        isCreatingPeriodoPlan={controller.isCreatingPeriodoPlan}
        rebuildPrompt={controller.rebuildPrompt}
        rebuildProposalSummary={controller.rebuildProposal?.summary ?? null}
        rebuildProposalOperations={
          controller.rebuildProposal?.operations.map((operation, index) => {
            const canGenerateHistorias =
              operation.action === "create_piece" ||
              operation.action === "update_piece";
            const canRegenerate = canGenerateHistorias;
            const canEdit =
              operation.action === "create_piece" ||
              operation.action === "update_piece" ||
              operation.action === "mark_discarded" ||
              operation.action === "mark_rescheduled";
            const canEditPlanFields =
              operation.action === "create_piece" ||
              operation.action === "update_piece";
            const ordenCalendario =
              operation.action === "create_piece" ||
              operation.action === "update_piece" ||
              operation.action === "mark_rescheduled"
                ? operation.ordenCalendario
                : null;
            const fechaPlanificada =
              operation.action === "create_piece" ||
              operation.action === "update_piece" ||
              operation.action === "mark_rescheduled"
                ? operation.fechaPlanificada
                : null;

            return {
              index,
              action: operation.action,
              reason: operation.reason,
              label: describePlannerOperation(operation),
              canEdit,
              canRegenerate,
              canGenerateHistorias,
              generateHistorias: canGenerateHistorias
                ? (controller.rebuildStorySelections[index] ??
                  operation.generateHistorias)
                : false,
              tipoPieza: canEditPlanFields
                ? (operation.tipoPieza ?? null)
                : null,
              tituloTrabajo: canEditPlanFields
                ? (operation.tituloTrabajo ?? null)
                : null,
              briefIndicaciones: canEditPlanFields
                ? (operation.briefIndicaciones ?? null)
                : null,
              ordenCalendario:
                ordenCalendario != null ? String(ordenCalendario) : "",
              fechaPlanificada:
                fechaPlanificada != null ? fechaPlanificada : "",
            };
          }) ?? []
        }
        editingRebuildOperationIndex={controller.editingRebuildOperationIndex}
        rebuildOperationPrompt={controller.rebuildOperationPrompt}
        rebuildOperationBusyIndex={controller.rebuildOperationBusyIndex}
        rebuildComposerOpen={controller.rebuildComposerOpen}
        actionBusy={controller.actionBusy}
        onSelectTaskById={controller.handleSelectTaskById}
        onTaskFieldChange={controller.updateTaskField}
        onToggleRegenerationField={controller.toggleRegenerationField}
        onCloseRegenerationField={controller.closeRegenerationField}
        onRegenPromptChange={controller.setRegenPrompt}
        onRegenerateField={(field) => {
          void controller.regenerateField(field);
        }}
        onToggleRecreatePieceComposer={controller.toggleRecreatePieceComposer}
        onCloseRecreatePieceComposer={controller.closeRecreatePieceComposer}
        onRecreatePiecePromptChange={controller.setRecreatePiecePrompt}
        onRecreatePiece={() => {
          void controller.recreatePiece();
        }}
        onRebuildPromptChange={controller.setRebuildPrompt}
        onToggleRebuildOperationHistorias={
          controller.toggleRebuildOperationHistorias
        }
        onToggleRebuildOperationEditor={controller.toggleRebuildOperationEditor}
        onRebuildOperationFieldChange={controller.updateRebuildOperation}
        onRebuildOperationPromptChange={controller.setRebuildOperationPrompt}
        onRegenerateRebuildOperation={(index) => {
          void controller.regenerateRebuildOperation(index);
        }}
        onToggleRebuildComposer={controller.toggleRebuildComposer}
        onPreviewRebuild={() => {
          void controller.previewRebuildPeriodo();
        }}
        onApplyRebuild={() => {
          void controller.applyRebuildPeriodo();
        }}
        onSaveTask={(nextEstado) => {
          void controller.savePendingTask(nextEstado);
        }}
      />

      <ActionOutcomeConsole outcome={controller.actionOutcome} />
    </main>
  );
}
