import type {
  PendingPiezaTaskItem,
} from "@/server/modules/pieza-contenido";

import {
  truncate,
  type RegenerationField,
  type RebuildOperationEditField,
  type RebuildProposalOperationItem,
  type TaskFormState,
} from "./shared";

type PendingTaskWorkspaceProps = {
  hasSelectedPeriodo: boolean;
  selectedTask: PendingPiezaTaskItem | null;
  selectedPeriodTasks: PendingPiezaTaskItem[];
  selectedTaskIndexInPeriod: number;
  previousTaskInPeriod: PendingPiezaTaskItem | null;
  nextTaskInPeriod: PendingPiezaTaskItem | null;
  selectedPeriodoLabel: string | null;
  periodPieces: Array<{
    idPieza: number;
    tipoPieza: string;
    tituloTrabajo: string;
  }>;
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
          Cancelar
        </button>
        <button
          className="mini-action mini-action-primary"
          type="button"
          disabled={busyField === field}
          onClick={() => onApply(field)}
        >
          {busyField === field ? "Generando..." : "Aplicar"}
        </button>
      </div>
    </div>
  );
}

function formatPieceType(tipoPieza: string) {
  const normalized = tipoPieza.trim().toLowerCase();

  return normalized.length > 0
    ? `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}`
    : "Pieza";
}

function buildPieceLabels(
  pieces: Array<{ idPieza: number; tipoPieza: string; tituloTrabajo: string }>,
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
            <span className="field-label">Formato</span>
            <select
              className="field"
              value={operation.tipoPieza ?? ""}
              onChange={(event) =>
                onFieldChange(operation.index, "tipoPieza", event.target.value)
              }
            >
              {operation.action === "update_piece" ? (
                <option value="">Sin cambio</option>
              ) : null}
              <option value="post">Una sola pagina</option>
              <option value="carousel">Carrousel</option>
              <option value="reel">Reel</option>
              <option value="story">Historia</option>
            </select>
          </label>
          <label className="field-block">
            <span className="field-label">Titulo</span>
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
                  ? "Sin cambio de titulo"
                  : "Titulo de trabajo"
              }
            />
          </label>
          <label className="field-block planner-operation-editor-full">
            <span className="field-label">Idea / indicaciones</span>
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
              placeholder="Brief para writer"
            />
          </label>
        </div>
      ) : null}

      {canEditSchedule ? (
        <div className="planner-operation-editor-grid planner-operation-editor-schedule">
          <label className="field-block">
            <span className="field-label">Orden</span>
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
              placeholder="Sin cambio"
            />
          </label>
          <label className="field-block">
            <span className="field-label">Fecha planificada</span>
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
        <span className="field-label">Motivo interno</span>
        <textarea
          className="field field-textarea field-textarea-compact"
          value={operation.reason}
          onChange={(event) =>
            onFieldChange(operation.index, "reason", event.target.value)
          }
          placeholder="Por que se propone esta operacion"
        />
      </label>

      {operation.canRegenerate ? (
        <div className="planner-operation-regenerate">
          <label className="field-block">
            <span className="field-label">Input especifico para re-generar</span>
            <textarea
              className="field field-textarea field-textarea-compact"
              value={operationPrompt}
              disabled={isBusy}
              onChange={(event) => onPromptChange(event.target.value)}
              placeholder="Ej: que sea mas comercial, con foco en objeciones y sin sonar medico."
            />
          </label>
          <div className="planner-operation-regenerate-actions">
            <button
              className="mini-action mini-action-primary"
              type="button"
              disabled={!operationPrompt.trim() || isBusy}
              onClick={() => onRegenerate(operation.index)}
            >
              {isBusy ? "Re-generando..." : "Re-generar esta pieza"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PendingTaskWorkspace({
  hasSelectedPeriodo,
  selectedTask,
  selectedPeriodTasks,
  selectedTaskIndexInPeriod,
  previousTaskInPeriod,
  nextTaskInPeriod,
  selectedPeriodoLabel,
  periodPieces,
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
  onPreviewRebuild,
  onApplyRebuild,
  onSaveTask,
}: PendingTaskWorkspaceProps) {
  const periodPieceLabels = buildPieceLabels(periodPieces);
  const selectedTaskLabels = buildPieceLabels(selectedPeriodTasks);

  return (
    <section className="panel pending-workspace">
      <div className="workspace-period-shell">
        <div className="workspace-period-header">
          <div>
            <p className="eyebrow">Periodo abierto</p>
            <h2>{selectedPeriodoLabel ?? "Selecciona un periodo para trabajar"}</h2>
          </div>
          <button
            className="mini-action workspace-period-action"
            type="button"
            disabled={!hasSelectedPeriodo}
            onClick={onToggleRebuildComposer}
          >
            {rebuildComposerOpen
              ? isCreatingPeriodoPlan
                ? "Cerrar creacion"
                : "Cerrar recreacion"
              : isCreatingPeriodoPlan
                ? "Crear plan"
                : "Recrear periodo"}
          </button>
        </div>

        <div className="workspace-piece-strip">
          {periodPieces.map((pieza) => {
            const isSelected = selectedTask?.idPieza === pieza.idPieza;
            const pieceLabel = periodPieceLabels.get(pieza.idPieza) ?? "Pieza";

            return (
              <button
                key={pieza.idPieza}
                type="button"
                className={`workspace-piece-chip${
                  isSelected ? " workspace-piece-chip-selected" : ""
                }`}
                onClick={() => onSelectTaskById(pieza.idPieza)}
              >
                <strong>{pieceLabel}</strong>
                <span>{truncate(pieza.tituloTrabajo, 44)}</span>
              </button>
            );
          })}

          {periodPieces.length === 0 ? (
            <div className="empty-state compact-empty workspace-piece-empty">
              <strong>Este periodo todavia no tiene piezas visibles.</strong>
              <p>Cuando se carguen tareas del bloque, apareceran aqui arriba.</p>
            </div>
          ) : null}
        </div>

        {rebuildComposerOpen ? (
          <div className="workspace-rebuild-box">
            <div className="workspace-rebuild-copy">
              <strong>
                {isCreatingPeriodoPlan ? "Crear plan" : "Recrear periodo"}
              </strong>
              <p>
                {isCreatingPeriodoPlan
                  ? "Esto lanza el planner e hidrata contenidos para el bloque. Revisa el pedido antes de continuar."
                  : "Esto relanza el planner y vuelve a hidratar contenidos del bloque. Revisa el pedido antes de continuar."}
              </p>
            </div>
            <textarea
              className="field field-textarea"
              value={rebuildPrompt}
              onChange={(event) => onRebuildPromptChange(event.target.value)}
              placeholder="Ej: cambia esta pieza por un reel de avance de obra y rehace el bloque con foco en prueba social."
            />
            <div className="workspace-rebuild-actions">
              <button
                className="mini-action"
                type="button"
                disabled={
                  actionBusy === "rebuild-preview" ||
                  actionBusy === "rebuild-apply"
                }
                onClick={onToggleRebuildComposer}
              >
                Cancelar
              </button>
              {rebuildProposalSummary == null ? (
                <button
                  className="mini-action mini-action-primary"
                  type="button"
                  disabled={
                    !rebuildPrompt.trim() || actionBusy === "rebuild-preview"
                  }
                  onClick={onPreviewRebuild}
                >
                  {actionBusy === "rebuild-preview"
                    ? "Generando plan..."
                    : "Generar plan"}
                </button>
              ) : (
                <button
                  className="mini-action mini-action-primary"
                  type="button"
                  disabled={
                    actionBusy === "rebuild-apply" ||
                    actionBusy === "rebuild-operation-regenerate"
                  }
                  onClick={onApplyRebuild}
                >
                  {actionBusy === "rebuild-apply"
                    ? "Guardando..."
                    : "Guardar plan y generar contenido"}
                </button>
              )}
            </div>
            {rebuildProposalSummary ? (
              <div className="workspace-rebuild-preview">
                <strong>{rebuildProposalSummary}</strong>
                <div className="workspace-rebuild-preview-list">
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
                              <span>Historias</span>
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
                              {isEditing ? "Cerrar" : "Editar"}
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
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="pending-workspace-head">
        <div className="pending-workspace-head-copy">
          <p className="eyebrow">Revision interna</p>
          <h2>Tarea en curso</h2>
        </div>
        {selectedTask ? (
          <div className="pending-workspace-head-controls">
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
                Anterior
              </button>
              <select
                className="field pending-piece-select"
                value={selectedTask.idPieza}
                onChange={(event) => onSelectTaskById(Number(event.target.value))}
              >
                {selectedPeriodTasks.map((task) => (
                  <option key={task.idPieza} value={task.idPieza}>
                    {periodPieceLabels.get(task.idPieza) ??
                      selectedTaskLabels.get(task.idPieza) ??
                      "Pieza"}
                    : {truncate(task.tituloTrabajo, 54)}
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
                Siguiente
              </button>
            </div>
            <span className="piece-count-badge">
              {selectedTaskIndexInPeriod + 1} / {selectedPeriodTasks.length} por
              revisar
            </span>
          </div>
        ) : null}
      </div>

      {selectedTask ? (
        <div className="pending-editor-grid">
          <div className="pending-editor-top-row">
            <label className="field-block">
              <span className="field-label">Titulo</span>
              <input
                className="field"
                type="text"
                value={taskForm.tituloTrabajo}
                onChange={(event) =>
                  onTaskFieldChange("tituloTrabajo", event.target.value)
                }
                placeholder="Titulo de trabajo"
              />
            </label>
            <label className="field-block">
              <span className="field-label">
                Idea / Intencion / Indicacion
              </span>
              <textarea
                className="field field-textarea field-textarea-compact field-textarea-idea"
                value={taskForm.briefIndicaciones}
                onChange={(event) =>
                  onTaskFieldChange("briefIndicaciones", event.target.value)
                }
                placeholder="Brief / indicaciones"
              />
            </label>
          </div>

          <div className="pending-editor-column">
            <div className="field-block">
              <div className="field-label-row">
                <span className="field-label">Draft</span>
                <button
                  className="mini-action"
                  type="button"
                  onClick={() => onToggleRegenerationField("draft")}
                >
                  Re-generar
                </button>
              </div>
              <textarea
                className="field field-textarea"
                value={taskForm.draft}
                onChange={(event) => onTaskFieldChange("draft", event.target.value)}
                placeholder="Draft"
              />
              {regenFieldOpen === "draft" ? (
                <RegenerationBox
                  field="draft"
                  placeholder="Instrucciones para Writer"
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
                <span className="field-label">Historias</span>
                <button
                  className="mini-action"
                  type="button"
                  onClick={() => onToggleRegenerationField("historias")}
                >
                  Re-generar
                </button>
              </div>
              <textarea
                className="field field-textarea"
                value={taskForm.historias}
                onChange={(event) =>
                  onTaskFieldChange("historias", event.target.value)
                }
                placeholder="Historias"
              />
              {regenFieldOpen === "historias" ? (
                <RegenerationBox
                  field="historias"
                  placeholder="Instrucciones para stories"
                  prompt={regenPrompt}
                  busyField={regenBusyField}
                  onPromptChange={onRegenPromptChange}
                  onCancel={onCloseRegenerationField}
                  onApply={onRegenerateField}
                />
              ) : null}
            </div>
          </div>

          <div className="pending-editor-column">
            <div className="field-block">
              <div className="field-label-row">
                <span className="field-label">Caption</span>
                <button
                  className="mini-action"
                  type="button"
                  onClick={() => onToggleRegenerationField("caption")}
                >
                  Re-generar
                </button>
              </div>
              <textarea
                className="field field-textarea"
                value={taskForm.caption}
                onChange={(event) => onTaskFieldChange("caption", event.target.value)}
                placeholder="Caption"
              />
              {regenFieldOpen === "caption" ? (
                <RegenerationBox
                  field="caption"
                  placeholder="Instrucciones para caption"
                  prompt={regenPrompt}
                  busyField={regenBusyField}
                  onPromptChange={onRegenPromptChange}
                  onCancel={onCloseRegenerationField}
                  onApply={onRegenerateField}
                />
              ) : null}
            </div>
            <label className="field-block">
              <span className="field-label">Notas</span>
              <textarea
                className="field field-textarea field-textarea-compact field-textarea-notes"
                value={taskForm.notasInternas}
                onChange={(event) =>
                  onTaskFieldChange("notasInternas", event.target.value)
                }
                placeholder="Notas internas"
              />
            </label>
          </div>

          <div className="pending-editor-footer">
            {recreatePieceOpen ? (
              <div className="pending-editor-recreate-box">
                <div className="workspace-rebuild-copy">
                  <strong>Recrear pieza</strong>
                  <p>
                    Relanza draft, caption e historias para esta pieza con un
                    pedido nuevo.
                  </p>
                </div>
                <textarea
                  className="field field-textarea field-textarea-compact"
                  value={recreatePiecePrompt}
                  onChange={(event) =>
                    onRecreatePiecePromptChange(event.target.value)
                  }
                  placeholder="Ej: conviertela en un reel testimonial con tono mas directo y cierre comercial."
                />
                <div className="pending-editor-recreate-actions">
                  <button
                    className="mini-action"
                    type="button"
                    disabled={actionBusy === "piece-recreate"}
                    onClick={onCloseRecreatePieceComposer}
                  >
                    Cancelar
                  </button>
                  <button
                    className="mini-action mini-action-primary"
                    type="button"
                    disabled={
                      !recreatePiecePrompt.trim() ||
                      actionBusy === "piece-recreate"
                    }
                    onClick={onRecreatePiece}
                  >
                    {actionBusy === "piece-recreate"
                      ? "Recreando..."
                      : "Aplicar instrucciones"}
                  </button>
                </div>
              </div>
            ) : null}

            <div className="pending-editor-actions">
              <button
                className="action-button secondary-action"
                type="button"
                disabled={
                  actionBusy === "task-save" ||
                  actionBusy === "task-approve" ||
                  actionBusy === "piece-recreate"
                }
                onClick={onToggleRecreatePieceComposer}
              >
                {recreatePieceOpen ? "Cerrar recreacion" : "Recrear pieza"}
              </button>
              <button
                className="action-button"
                type="button"
                disabled={
                  actionBusy === "task-save" ||
                  actionBusy === "task-approve" ||
                  actionBusy === "piece-recreate"
                }
                onClick={() => onSaveTask("lista_interna")}
              >
                {actionBusy === "task-approve" ? "Aprobando..." : "Aprobar"}
              </button>
              <button
                className="action-button secondary-action"
                type="button"
                disabled={
                  actionBusy === "task-save" ||
                  actionBusy === "task-approve" ||
                  actionBusy === "piece-recreate"
                }
                onClick={() => onSaveTask()}
              >
                {actionBusy === "task-save" ? "Guardando..." : "Guardar iteracion"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="empty-state">
          <strong>No hay tarea seleccionada.</strong>
          <p>Cuando haya piezas pendientes de revision, apareceran aqui.</p>
        </div>
      )}
    </section>
  );
}
