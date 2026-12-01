import type { PendingPiezaTaskItem } from "@/server/modules/pieza-contenido";
import { formatStatusLabel } from "@/lib/ui-labels";

import { ActionFeedback, type ActionOutcome } from "@/components/action-feedback";
import {
  type RegenerationField,
  type RebuildOperationEditField,
  type RebuildProposalOperationItem,
  type TaskFormState,
} from "./shared";

type PendingTaskWorkspaceProps = {
  hasSelectedPeriodo: boolean;
  piecesLoading: boolean;
  selectedTask: PendingPiezaTaskItem | null;
  selectedPeriodTasks: PendingPiezaTaskItem[];
  selectedTaskIndexInPeriod: number;
  previousTaskInPeriod: PendingPiezaTaskItem | null;
  nextTaskInPeriod: PendingPiezaTaskItem | null;
  selectedPeriodoLabel: string | null;
  taskForm: TaskFormState;
  regenFieldOpen: RegenerationField | null;
  regenPrompt: string;
  regenBusyField: RegenerationField | null;
  recreatePieceOpen: boolean;
  recreatePiecePrompt: string;
  isCreatingPeriodoPlan: boolean;
  rebuildPrompt: string;
  rebuildProposalSummary: string | null;
  rebuildProposalOperations: RebuildProposalOperationItem[];
  editingRebuildOperationIndex: number | null;
  rebuildOperationPrompt: string;
  rebuildOperationBusyIndex: number | null;
  rebuildComposerOpen: boolean;
  actionBusy: string | null;
  actionOutcome: ActionOutcome | null;
  onSelectTaskById: (taskId: number) => void;
  onTaskFieldChange: (field: keyof TaskFormState, value: string) => void;
  onToggleRegenerationField: (field: RegenerationField) => void;
  onCloseRegenerationField: () => void;
  onRegenPromptChange: (value: string) => void;
  onRegenerateField: (field: RegenerationField) => void;
  onToggleRecreatePieceComposer: () => void;
  onCloseRecreatePieceComposer: () => void;
  onRecreatePiecePromptChange: (value: string) => void;
  onRecreatePiece: () => void;
  onRebuildPromptChange: (value: string) => void;
  onToggleRebuildOperationHistorias: (index: number) => void;
  onToggleRebuildOperationEditor: (index: number) => void;
  onRebuildOperationFieldChange: (
    index: number,
    field: RebuildOperationEditField,
    value: string,
  ) => void;
  onRebuildOperationPromptChange: (value: string) => void;
  onRegenerateRebuildOperation: (index: number) => void;
  onToggleRebuildComposer: () => void;
  onEditRebuildInstructions: () => void;
  onPreviewRebuild: () => void;
  onApplyRebuild: () => void;
  onSaveTask: (nextEstado?: "draft" | "lista_interna") => void;
};

type RegenerationBoxProps = {
  field: RegenerationField;
  placeholder: string;
  prompt: string;
  busyField: RegenerationField | null;
  onPromptChange: (value: string) => void;
  onCancel: () => void;
  onApply: (field: RegenerationField) => void;
};

function RegenerationBox({
  field,
  placeholder,
  prompt,
  busyField,
  onPromptChange,
  onCancel,
  onApply,
}: RegenerationBoxProps) {
  return (
    <div className="regen-box">
      <input
        className="field"
        type="text"
        value={prompt}
        onChange={(event) => onPromptChange(event.target.value)}
        placeholder={placeholder}
      />
      <div className="regen-actions">
        <button
          className="mini-action"
          type="button"
          disabled={busyField === field}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="mini-action mini-action-primary"
          type="button"
          disabled={busyField === field}
          onClick={() => onApply(field)}
        >
          {busyField === field ? "Generating..." : "Apply"}
        </button>
      </div>
    </div>
  );
}

function formatPieceType(tipoPieza: string) {
  const normalized = tipoPieza.trim().toLowerCase();

  return normalized.length > 0
    ? `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}`
    : "Content piece";
}

function buildPieceLabels(
  pieces: PendingPiezaTaskItem[],
) {
  const countsByType = new Map<string, number>();

  return new Map(
    pieces.map((piece) => {
      const pieceType = formatPieceType(piece.tipoPieza);
      const nextCount = (countsByType.get(pieceType) ?? 0) + 1;
      countsByType.set(pieceType, nextCount);

      return [piece.idPieza, `${pieceType} ${nextCount}`];
    }),
  );
}

const planDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function isEditablePlanPieceOperation(operation: RebuildProposalOperationItem) {
  return operation.action === "create_piece" || operation.action === "update_piece";
}

function hasEditableSchedule(operation: RebuildProposalOperationItem) {
  return (
    isEditablePlanPieceOperation(operation) ||
    operation.action === "mark_rescheduled"
  );
}

type PlannerOperationEditorProps = {
  operation: RebuildProposalOperationItem;
  operationPrompt: string;
  busyIndex: number | null;
  onFieldChange: (
    index: number,
    field: RebuildOperationEditField,
    value: string,
  ) => void;
  onPromptChange: (value: string) => void;
  onRegenerate: (index: number) => void;
};

function PlannerOperationEditor({
  operation,
  operationPrompt,
  busyIndex,
  onFieldChange,
  onPromptChange,
  onRegenerate,
}: PlannerOperationEditorProps) {
  const isBusy = busyIndex === operation.index;
  const canEditPlanFields = isEditablePlanPieceOperation(operation);
  const canEditSchedule = hasEditableSchedule(operation);

  return (
    <div className="planner-operation-editor">
      {canEditPlanFields ? (
        <div className="planner-operation-editor-grid">
          <label className="field-block">
            <span className="field-label">Format</span>
            <select
              className="field"
              value={operation.tipoPieza ?? ""}
              onChange={(event) =>
                onFieldChange(operation.index, "tipoPieza", event.target.value)
              }
            >
              {operation.action === "update_piece" ? (
                <option value="">No change</option>
              ) : null}
              <option value="post">Single-image post</option>
              <option value="carousel">Carousel</option>
              <option value="reel">Reel</option>
              <option value="story">Story</option>
            </select>
          </label>
          <label className="field-block">
            <span className="field-label">Title</span>
            <input
              className="field"
              type="text"
              value={operation.tituloTrabajo ?? ""}
              onChange={(event) =>
                onFieldChange(
                  operation.index,
                  "tituloTrabajo",
                  event.target.value,
                )
              }
              placeholder={
                operation.action === "update_piece"
                  ? "Keep current title"
                  : "Working title"
              }
            />
          </label>
          <label className="field-block planner-operation-editor-full">
            <span className="field-label">Idea / instructions</span>
            <textarea
              className="field field-textarea field-textarea-compact"
              value={operation.briefIndicaciones ?? ""}
              onChange={(event) =>
                onFieldChange(
                  operation.index,
                  "briefIndicaciones",
                  event.target.value,
                )
              }
              placeholder="Brief for Writer"
            />
          </label>
        </div>
      ) : null}

      {canEditSchedule ? (
        <div className="planner-operation-editor-grid planner-operation-editor-schedule">
          <label className="field-block">
            <span className="field-label">Order</span>
            <input
              className="field"
              type="number"
              min="1"
              value={operation.ordenCalendario}
              onChange={(event) =>
                onFieldChange(
                  operation.index,
                  "ordenCalendario",
                  event.target.value,
                )
              }
              placeholder="No change"
            />
          </label>
          <label className="field-block">
            <span className="field-label">Scheduled date</span>
            <input
              className="field"
              type="date"
              value={operation.fechaPlanificada}
              onChange={(event) =>
                onFieldChange(
                  operation.index,
                  "fechaPlanificada",
                  event.target.value,
                )
              }
            />
          </label>
        </div>
      ) : null}

      <label className="field-block">
        <span className="field-label">Internal rationale</span>
        <textarea
          className="field field-textarea field-textarea-compact"
          value={operation.reason}
          onChange={(event) =>
            onFieldChange(operation.index, "reason", event.target.value)
          }
          placeholder="Why this change is proposed"
        />
      </label>

      {operation.canRegenerate ? (
        <div className="planner-operation-regenerate">
          <label className="field-block">
            <span className="field-label">Instructions for regeneration</span>
            <textarea
              className="field field-textarea field-textarea-compact"
              value={operationPrompt}
              disabled={isBusy}
              onChange={(event) => onPromptChange(event.target.value)}
              placeholder="e.g. Make it more sales-focused, address objections and avoid clinical language."
            />
          </label>
          <div className="planner-operation-regenerate-actions">
            <button
              className="mini-action mini-action-primary"
              type="button"
              disabled={!operationPrompt.trim() || isBusy}
              onClick={() => onRegenerate(operation.index)}
            >
              {isBusy ? "Regenerating..." : "Regenerate this piece"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PendingTaskWorkspace({
  hasSelectedPeriodo,
  piecesLoading,
  selectedTask,
  selectedPeriodTasks,
  selectedTaskIndexInPeriod,
  previousTaskInPeriod,
  nextTaskInPeriod,
  selectedPeriodoLabel,
  taskForm,
  regenFieldOpen,
  regenPrompt,
  regenBusyField,
  recreatePieceOpen,
  recreatePiecePrompt,
  isCreatingPeriodoPlan,
  rebuildPrompt,
  rebuildProposalSummary,
  rebuildProposalOperations,
  editingRebuildOperationIndex,
  rebuildOperationPrompt,
  rebuildOperationBusyIndex,
  rebuildComposerOpen,
  actionBusy,
  actionOutcome,
  onSelectTaskById,
  onTaskFieldChange,
  onToggleRegenerationField,
  onCloseRegenerationField,
  onRegenPromptChange,
  onRegenerateField,
  onToggleRecreatePieceComposer,
  onCloseRecreatePieceComposer,
  onRecreatePiecePromptChange,
  onRecreatePiece,
  onRebuildPromptChange,
  onToggleRebuildOperationHistorias,
  onToggleRebuildOperationEditor,
  onRebuildOperationFieldChange,
  onRebuildOperationPromptChange,
  onRegenerateRebuildOperation,
  onToggleRebuildComposer,
  onEditRebuildInstructions,
  onPreviewRebuild,
  onApplyRebuild,
  onSaveTask,
}: PendingTaskWorkspaceProps) {
  const selectedTaskLabels = buildPieceLabels(selectedPeriodTasks);
  const workInProgress = actionBusy != null || regenBusyField != null;
  const isApproved = selectedTask?.estado.estado === "lista_interna";
  const hasProposal = rebuildProposalSummary !== null;

  return (
    <section className="panel pending-workspace" aria-labelledby="active-period-heading">
      <div className="workspace-period-shell">
        <div className="workspace-period-header">
          <h2 id="active-period-heading">{selectedPeriodoLabel ?? "Select a period"}</h2>
          {selectedPeriodoLabel && !rebuildComposerOpen && (
            <button
              className="mini-action workspace-period-action"
              type="button"
              disabled={!hasSelectedPeriodo || workInProgress}
              onClick={onToggleRebuildComposer}
            >
              {isCreatingPeriodoPlan ? "Create plan" : "Replan period"}
            </button>
          )}
        </div>

        {(!selectedTask || rebuildComposerOpen) && <ActionFeedback outcome={actionOutcome} />}

        {rebuildComposerOpen ? (
          <div className="workspace-rebuild-box">
            {!hasProposal && (
              <label className="field-block">
                <span className="field-label">
                  {isCreatingPeriodoPlan ? "What should this period cover?" : "What should change in this period?"}
                </span>
                <textarea
                  className="field field-textarea"
                  value={rebuildPrompt}
                  readOnly={workInProgress}
                  onChange={(event) => onRebuildPromptChange(event.target.value)}
                  placeholder="e.g. Add a reel answering a common customer question."
                />
              </label>
            )}
            {hasProposal ? (
              <div className="workspace-rebuild-preview">
                <div className="workspace-proposal-heading">
                  <h3>Review proposal</h3>
                  <span>{rebuildProposalOperations.length} {rebuildProposalOperations.length === 1 ? "change" : "changes"}</span>
                </div>
                <p>{rebuildProposalSummary}</p>
                <fieldset className="workspace-rebuild-preview-list" disabled={actionBusy === "rebuild-apply"} aria-label="Proposed changes">
                  {rebuildProposalOperations.map((operation) => {
                    const isEditing =
                      editingRebuildOperationIndex === operation.index;

                    return (
                      <article
                        key={`${operation.action}-${operation.index}`}
                        className={
                          isEditing
                            ? "workspace-rebuild-operation is-editing"
                            : "workspace-rebuild-operation"
                        }
                      >
                        <div className="workspace-rebuild-operation-head">
                          <strong>{operation.label}</strong>
                          <div className="workspace-rebuild-operation-actions">
                            {operation.canGenerateHistorias ? (
                              <label className="story-generation-toggle">
                                <input
                                  type="checkbox"
                                  checked={operation.generateHistorias}
                                  onChange={() =>
                                    onToggleRebuildOperationHistorias(
                                      operation.index,
                                    )
                                  }
                                />
                                <span>Stories</span>
                              </label>
                            ) : null}
                            {operation.canEdit ? (
                              <button
                                className="mini-action mini-action-compact"
                                type="button"
                                onClick={() =>
                                  onToggleRebuildOperationEditor(operation.index)
                                }
                              >
                                {isEditing ? "Close" : "Edit"}
                              </button>
                            ) : null}
                          </div>
                        </div>
                        <p>{operation.reason}</p>
                        {isEditing ? (
                          <PlannerOperationEditor
                            operation={operation}
                            operationPrompt={rebuildOperationPrompt}
                            busyIndex={rebuildOperationBusyIndex}
                            onFieldChange={onRebuildOperationFieldChange}
                            onPromptChange={onRebuildOperationPromptChange}
                            onRegenerate={onRegenerateRebuildOperation}
                          />
                        ) : null}
                      </article>
                    );
                  })}
                </fieldset>
              </div>
            ) : null}
            <div className={`workspace-rebuild-actions${hasProposal ? " workspace-proposal-actions" : ""}`}>
              <button
                className="mini-action"
                type="button"
                disabled={workInProgress}
                onClick={onToggleRebuildComposer}
              >
                Cancel
              </button>
              {!hasProposal ? (
                <button
                  className="mini-action mini-action-primary"
                  type="button"
                  disabled={
                    !rebuildPrompt.trim() || workInProgress
                  }
                  onClick={onPreviewRebuild}
                >
                  {actionBusy === "rebuild-preview"
                    ? "Generating plan..."
                    : "Generate plan"}
                </button>
              ) : (
                <>
                  <button className="mini-action" type="button" disabled={workInProgress} onClick={onEditRebuildInstructions}>
                    Edit instructions
                  </button>
                  <button
                    className="mini-action mini-action-primary"
                    type="button"
                    disabled={workInProgress || rebuildProposalOperations.length === 0}
                    onClick={onApplyRebuild}
                  >
                    {actionBusy === "rebuild-apply" ? "Saving…" : "Save plan and generate content"}
                  </button>
                </>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {selectedPeriodTasks.length > 0 && !rebuildComposerOpen && (
        <section className="period-plan" aria-labelledby="period-plan-heading">
          <h3 id="period-plan-heading">Plan pieces</h3>
          <ul className="period-plan-grid">
            {selectedPeriodTasks.map((task) => (
              <li key={task.idPieza}>
                <button
                  type="button"
                  className="period-plan-piece"
                  aria-pressed={task.idPieza === selectedTask?.idPieza}
                  title={task.tituloTrabajo}
                  onClick={() => onSelectTaskById(task.idPieza)}
                >
                  <span className="period-plan-piece-meta">
                    <span>{selectedTaskLabels.get(task.idPieza)}</span>
                    {task.fechaPlanificada && (
                      <time dateTime={task.fechaPlanificada}>
                        {planDate.format(new Date(task.fechaPlanificada))}
                      </time>
                    )}
                  </span>
                  <strong>{task.tituloTrabajo}</strong>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {selectedTask && !rebuildComposerOpen ? (
        <div className="pending-workspace-head">
          <div className="pending-piece-switcher">
            <button
              className="piece-nav-button"
              type="button"
              disabled={!previousTaskInPeriod}
              onClick={() =>
                previousTaskInPeriod
                  ? onSelectTaskById(previousTaskInPeriod.idPieza)
                  : undefined
              }
            >
              Previous
            </button>
            <select
              className="field pending-piece-select"
              aria-label="Piece in this period"
              value={selectedTask.idPieza}
              onChange={(event) => onSelectTaskById(Number(event.target.value))}
            >
              {selectedPeriodTasks.map((task) => (
                <option key={task.idPieza} value={task.idPieza}>
                  {selectedTaskLabels.get(task.idPieza)} · {task.tituloTrabajo}
                </option>
              ))}
            </select>
            <button
              className="piece-nav-button"
              type="button"
              disabled={!nextTaskInPeriod}
              onClick={() =>
                nextTaskInPeriod
                  ? onSelectTaskById(nextTaskInPeriod.idPieza)
                  : undefined
              }
            >
              Next
            </button>
          </div>
          <div className="piece-position">
            <span className={isApproved ? "piece-state piece-state-approved" : "piece-state"}>
              {isApproved ? "Approved internally" : formatStatusLabel(selectedTask.estado.estado)}
            </span>
            <span>
            Piece {selectedTaskIndexInPeriod + 1} of {selectedPeriodTasks.length}
            </span>
          </div>
        </div>
      ) : null}

      {selectedTask && !rebuildComposerOpen ? (
        <div className="pending-editor-grid">
          <div className="pending-editor-top-row">
            <label className="field-block">
              <span className="field-label">Title</span>
              <input
                className="field"
                type="text"
                value={taskForm.tituloTrabajo}
                onChange={(event) =>
                  onTaskFieldChange("tituloTrabajo", event.target.value)
                }
                placeholder="Working title"
              />
            </label>
            <details className="piece-context" key={selectedTask.idPieza}>
              <summary>Brief and internal notes</summary>
              <div className="piece-context-fields">
                <label className="field-block">
                  <span className="field-label">Brief</span>
                  <textarea
                    className="field field-textarea"
                    value={taskForm.briefIndicaciones}
                    onChange={(event) => onTaskFieldChange("briefIndicaciones", event.target.value)}
                    placeholder="Brief / instructions"
                  />
                </label>
                <label className="field-block">
                  <span className="field-label">Internal notes</span>
                  <textarea
                    className="field field-textarea"
                    value={taskForm.notasInternas}
                    onChange={(event) => onTaskFieldChange("notasInternas", event.target.value)}
                    placeholder="Internal notes"
                  />
                </label>
              </div>
            </details>
          </div>

          <div className="field-block">
            <div className="field-label-row">
              <label className="field-label" htmlFor="piece-draft">Draft</label>
              <button
                className="mini-action"
                type="button"
                disabled={workInProgress}
                onClick={() => onToggleRegenerationField("draft")}
              >
                Regenerate
              </button>
            </div>
            <textarea
              id="piece-draft"
              className="field field-textarea"
              value={taskForm.draft}
              onChange={(event) => onTaskFieldChange("draft", event.target.value)}
              placeholder="Draft"
            />
            {regenFieldOpen === "draft" ? (
              <RegenerationBox
                field="draft"
                placeholder="Instructions for Writer"
                prompt={regenPrompt}
                busyField={regenBusyField}
                onPromptChange={onRegenPromptChange}
                onCancel={onCloseRegenerationField}
                onApply={onRegenerateField}
              />
            ) : null}
          </div>

          <div className="piece-copy-column">
            <div className="field-block">
              <div className="field-label-row">
                <label className="field-label" htmlFor="piece-caption">Caption</label>
                <button
                  className="mini-action"
                  type="button"
                  disabled={workInProgress}
                  onClick={() => onToggleRegenerationField("caption")}
                >
                  Regenerate
                </button>
              </div>
              <textarea
                id="piece-caption"
                className="field field-textarea"
                value={taskForm.caption}
                onChange={(event) => onTaskFieldChange("caption", event.target.value)}
                placeholder="Caption"
              />
              {regenFieldOpen === "caption" ? (
                <RegenerationBox
                  field="caption"
                  placeholder="Instructions for caption"
                  prompt={regenPrompt}
                  busyField={regenBusyField}
                  onPromptChange={onRegenPromptChange}
                  onCancel={onCloseRegenerationField}
                  onApply={onRegenerateField}
                />
              ) : null}
            </div>

            <div className="field-block">
              <div className="field-label-row">
                <label className="field-label" htmlFor="piece-stories">Stories</label>
                <button
                  className="mini-action"
                  type="button"
                  disabled={workInProgress}
                  onClick={() => onToggleRegenerationField("historias")}
                >
                  Regenerate
                </button>
              </div>
              <textarea
                id="piece-stories"
                className="field field-textarea"
                value={taskForm.historias}
                onChange={(event) =>
                  onTaskFieldChange("historias", event.target.value)
                }
                placeholder="Stories"
              />
              {regenFieldOpen === "historias" ? (
                <RegenerationBox
                  field="historias"
                  placeholder="Instructions for stories"
                  prompt={regenPrompt}
                  busyField={regenBusyField}
                  onPromptChange={onRegenPromptChange}
                  onCancel={onCloseRegenerationField}
                  onApply={onRegenerateField}
                />
              ) : null}
            </div>

          </div>

          <div className="pending-editor-footer workspace-dock">
            <ActionFeedback outcome={actionOutcome} />
            {recreatePieceOpen ? (
              <div className="pending-editor-recreate-box">
                <label className="field-block">
                  <span className="field-label">Instructions for a new draft, caption and stories</span>
                  <textarea
                    className="field field-textarea field-textarea-compact"
                    value={recreatePiecePrompt}
                    readOnly={workInProgress}
                    onChange={(event) => onRecreatePiecePromptChange(event.target.value)}
                    placeholder="e.g. Use a more direct tone and a shorter closing."
                  />
                </label>
                <div className="pending-editor-recreate-actions">
                  <button
                    className="mini-action"
                    type="button"
                    disabled={actionBusy === "piece-recreate"}
                    onClick={onCloseRecreatePieceComposer}
                  >
                    Cancel
                  </button>
                  <button
                    className="mini-action mini-action-primary"
                    type="button"
                    disabled={
                      !recreatePiecePrompt.trim() ||
                      workInProgress
                    }
                    onClick={onRecreatePiece}
                  >
                    {actionBusy === "piece-recreate"
                      ? "Recreating..."
                      : "Apply instructions"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="pending-editor-actions">
                <button
                  className="action-button secondary-action"
                  type="button"
                  disabled={workInProgress}
                  onClick={onToggleRecreatePieceComposer}
                >
                  Recreate piece
                </button>
                <button
                  className="action-button secondary-action"
                  type="button"
                  disabled={workInProgress}
                  onClick={() => onSaveTask()}
                >
                  {actionBusy === "task-save" ? "Saving..." : "Save iteration"}
                </button>
                {!isApproved && (
                  <button
                    className="action-button"
                    type="button"
                    disabled={workInProgress}
                    onClick={() => onSaveTask("lista_interna")}
                  >
                    {actionBusy === "task-approve" ? "Approving..." : "Approve"}
                  </button>
                )}
            </div>
            )}
          </div>
        </div>
      ) : !rebuildComposerOpen ? (
        <p className="workspace-empty" role={piecesLoading ? "status" : undefined}>
          {piecesLoading ? "Loading pieces…" : hasSelectedPeriodo ? "This period has no pieces yet." : "Choose a period from the review queue or create a new one."}
        </p>
      ) : null}
    </section>
  );
}
