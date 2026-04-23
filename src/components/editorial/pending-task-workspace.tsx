import type {
  PendingPiezaTaskItem,
} from "@/server/modules/pieza-contenido";

import {
  getTaskDisplayLabel,
  truncate,
  type RegenerationField,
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
  rebuildPrompt: string;
  rebuildProposalSummary: string | null;
  rebuildProposalOperations: Array<{ action: string; reason: string; label: string }>;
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

function formatPieceChipLabel(tipoPieza: string, index: number) {
  const normalized = tipoPieza.trim().toLowerCase();
  const displayType =
    normalized.length > 0
      ? `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}`
      : "Pieza";

  return `${displayType} ${index + 1}`;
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
  rebuildPrompt,
  rebuildProposalSummary,
  rebuildProposalOperations,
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
  onToggleRebuildComposer,
  onPreviewRebuild,
  onApplyRebuild,
  onSaveTask,
}: PendingTaskWorkspaceProps) {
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
            {rebuildComposerOpen ? "Cerrar recreacion" : "Recrear periodo"}
          </button>
        </div>

        <div className="workspace-piece-strip">
          {periodPieces.map((pieza, index) => {
            const isSelected = selectedTask?.idPieza === pieza.idPieza;

            return (
              <button
                key={pieza.idPieza}
                type="button"
                className={`workspace-piece-chip${
                  isSelected ? " workspace-piece-chip-selected" : ""
                }`}
                onClick={() => onSelectTaskById(pieza.idPieza)}
              >
                <strong>{formatPieceChipLabel(pieza.tipoPieza, index)}</strong>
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
              <strong>Recrear periodo</strong>
              <p>
                Esto relanza el planner y vuelve a hidratar contenidos del bloque.
                Revisa el pedido antes de continuar.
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
                disabled={!rebuildPrompt.trim() || actionBusy === "rebuild-preview"}
                onClick={onPreviewRebuild}
              >
                {actionBusy === "rebuild-preview" ? "Proponiendo..." : "Validar cambio"}
              </button>
              <button
                className="mini-action mini-action-primary"
                type="button"
                disabled={rebuildProposalSummary == null || actionBusy === "rebuild-apply"}
                onClick={onApplyRebuild}
              >
                {actionBusy === "rebuild-apply" ? "Aplicando..." : "Relanzar bloque"}
              </button>
            </div>
            {rebuildProposalSummary ? (
              <div className="workspace-rebuild-preview">
                <strong>{rebuildProposalSummary}</strong>
                <div className="workspace-rebuild-preview-list">
                  {rebuildProposalOperations.map((operation, index) => (
                    <article key={`${operation.action}-${index}`}>
                      <strong>{operation.label}</strong>
                      <p>{operation.reason}</p>
                    </article>
                  ))}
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
                {selectedPeriodTasks.map((task, index) => (
                  <option key={task.idPieza} value={task.idPieza}>
                    {getTaskDisplayLabel(task, index)}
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
