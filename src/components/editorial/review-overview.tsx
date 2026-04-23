import type { PendingReviewPeriodItem } from "@/server/modules/pieza-contenido";
import type { PlanComercialListItem } from "@/server/modules/plan-comercial";

import { summarizeRevision } from "./shared";

type ReviewOverviewProps = {
  pendingPeriods: PendingReviewPeriodItem[];
  completedPeriods: PendingReviewPeriodItem[];
  activePlans: PlanComercialListItem[];
  selectedPendingPeriod: PendingReviewPeriodItem | null;
  createPeriodOpen: boolean;
  createPeriodPlanId: number | null;
  createPeriodStartDate: string;
  keepPlanPieceCount: boolean;
  customPieceCount: string;
  actionBusy: string | null;
  onSelectPendingPeriod: (period: PendingReviewPeriodItem) => void;
  onToggleCreatePeriodComposer: () => void;
  onCloseCreatePeriodComposer: () => void;
  onCreatePeriodPlanChange: (planId: number) => void;
  onCreatePeriodStartDateChange: (value: string) => void;
  onKeepPlanPieceCountChange: (value: boolean) => void;
  onCustomPieceCountChange: (value: string) => void;
  onCreatePeriod: () => void;
};

export function ReviewOverview({
  pendingPeriods,
  completedPeriods,
  activePlans,
  selectedPendingPeriod,
  createPeriodOpen,
  createPeriodPlanId,
  createPeriodStartDate,
  keepPlanPieceCount,
  customPieceCount,
  actionBusy,
  onSelectPendingPeriod,
  onToggleCreatePeriodComposer,
  onCloseCreatePeriodComposer,
  onCreatePeriodPlanChange,
  onCreatePeriodStartDateChange,
  onKeepPlanPieceCountChange,
  onCustomPieceCountChange,
  onCreatePeriod,
}: ReviewOverviewProps) {
  const pendingPieces = pendingPeriods.reduce(
    (total, period) => total + period.piezasPendientes,
    0,
  );
  const selectedPlan =
    activePlans.find((plan) => plan.idPlanComercial === createPeriodPlanId) ?? null;
  const selectedPlanTotalPieces = selectedPlan
    ? selectedPlan.cantidadPosts + selectedPlan.cantidadReels
    : 0;

  return (
    <section className="panel review-overview-panel">
      <div className="review-summary-panel">
        <div className="panel-head review-summary-head">
          <div>
            <p className="eyebrow">Revisiones pendientes</p>
            <div className="review-title-row">
              <h2>Bloques por periodo</h2>
              <button
                className="mini-action"
                type="button"
                disabled={activePlans.length === 0}
                onClick={onToggleCreatePeriodComposer}
              >
                {createPeriodOpen ? "Cerrar" : "Crear periodo"}
              </button>
            </div>
          </div>
          <div className="review-summary-head-side">
            <div className="review-stat-strip">
              <article className="review-stat-card">
                <strong>{pendingPeriods.length}</strong>
                <span>periodos pendientes</span>
              </article>
              <article className="review-stat-card">
                <strong>{pendingPieces}</strong>
                <span>piezas por revisar</span>
              </article>
            </div>
          </div>
        </div>

        {createPeriodOpen ? (
          <div className="review-create-period-box">
            <div className="review-create-period-grid">
              <label className="field-block">
                <span className="field-label">Cliente</span>
                <select
                  className="field"
                  value={createPeriodPlanId ?? ""}
                  onChange={(event) =>
                    onCreatePeriodPlanChange(Number(event.target.value))
                  }
                  disabled={activePlans.length === 0}
                >
                  {activePlans.map((plan) => (
                    <option key={plan.idPlanComercial} value={plan.idPlanComercial}>
                      {plan.cliente.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field-block">
                <span className="field-label">Fecha de inicio</span>
                <input
                  className="field"
                  type="date"
                  value={createPeriodStartDate}
                  onChange={(event) =>
                    onCreatePeriodStartDateChange(event.target.value)
                  }
                />
              </label>
            </div>
            <div className="review-create-period-options">
              <label className="switch-row">
                <span className="field-label">Mantener cantidad de piezas del plan</span>
                <button
                  className={`switch-button${keepPlanPieceCount ? " switch-button-active" : ""}`}
                  type="button"
                  role="switch"
                  aria-checked={keepPlanPieceCount}
                  onClick={() => onKeepPlanPieceCountChange(!keepPlanPieceCount)}
                >
                  <span />
                </button>
              </label>
              {keepPlanPieceCount ? (
                <p className="review-create-period-note">
                  Se usaran {selectedPlanTotalPieces} piezas del plan activo.
                </p>
              ) : (
                <label className="field-block review-create-period-custom">
                  <span className="field-label">Cantidad custom</span>
                  <input
                    className="field"
                    type="number"
                    min={1}
                    step={1}
                    value={customPieceCount}
                    onChange={(event) =>
                      onCustomPieceCountChange(event.target.value)
                    }
                  />
                </label>
              )}
            </div>
            <div className="review-create-period-actions">
              <button
                className="mini-action"
                type="button"
                disabled={actionBusy === "period-create"}
                onClick={onCloseCreatePeriodComposer}
              >
                Cancelar
              </button>
              <button
                className="mini-action mini-action-primary"
                type="button"
                disabled={
                  createPeriodPlanId == null ||
                  createPeriodStartDate.trim().length === 0 ||
                  actionBusy === "period-create"
                }
                onClick={onCreatePeriod}
              >
                {actionBusy === "period-create" ? "Creando..." : "Crear periodo"}
              </button>
            </div>
          </div>
        ) : null}

        <div className="review-period-list review-period-grid review-periods-scroll">
          {pendingPeriods.map((period) => {
            const isSelected = selectedPendingPeriod?.idPeriodo === period.idPeriodo;

            return (
              <button
                key={period.idPeriodo}
                type="button"
                className={`review-period-card${
                  isSelected ? " review-period-card-selected" : ""
                }`}
                onClick={() => onSelectPendingPeriod(period)}
              >
                <div className="review-period-card-topline">
                  <span className="review-period-label">Bloque en curso</span>
                  {isSelected ? (
                    <span className="review-period-focus-pill">En foco</span>
                  ) : null}
                </div>
                <div className="review-period-card-head">
                  <strong>{period.cliente.nombre}</strong>
                  <span className="review-progress">{summarizeRevision(period)}</span>
                </div>
                <div className="review-period-card-meta">
                  <span>{period.etiquetaPeriodo}</span>
                  <span>{period.piezasPendientes} por aprobar</span>
                </div>
              </button>
            );
          })}

          {pendingPeriods.length === 0 ? (
            <div className="empty-state compact-empty review-empty-state">
              <strong>No hay periodos con revision abierta.</strong>
              <p>Lo generado y revisable ya quedo ordenado por ahora.</p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="review-summary-panel review-summary-panel-secondary">
        <div className="panel-head">
          <div>
            <p className="eyebrow">Tareas completadas</p>
            <h2>Bloques ya revisados</h2>
          </div>
          <div className="review-summary-head-side">
            <div className="review-stat-strip review-stat-strip-compact">
              <article className="review-stat-card review-stat-card-muted">
                <strong>{completedPeriods.length}</strong>
                <span>periodos revisados</span>
              </article>
            </div>
          </div>
        </div>

        <div className="review-period-list review-period-grid review-periods-scroll review-periods-scroll-compact">
          {completedPeriods.map((period) => (
            <article
              key={period.idPeriodo}
              className="review-period-card review-period-card-done"
            >
              <div className="review-period-card-topline">
                <span className="review-period-label">Archivo reciente</span>
                <span className="review-period-focus-pill review-period-focus-pill-done">
                  Cerrado
                </span>
              </div>
              <div className="review-period-card-head">
                <strong>{period.cliente.nombre}</strong>
                <span className="review-progress review-progress-done">
                  {period.etiquetaPeriodo}
                </span>
              </div>
              <div className="review-period-card-meta">
                <span>{period.totalPiezas} piezas revisadas</span>
                <span>Bloque completo</span>
              </div>
            </article>
          ))}

          {completedPeriods.length === 0 ? (
            <div className="empty-state compact-empty review-empty-state">
              <strong>Todavia no hay bloques cerrados.</strong>
              <p>Cuando cierres un periodo completo, aparece aca como referencia.</p>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
