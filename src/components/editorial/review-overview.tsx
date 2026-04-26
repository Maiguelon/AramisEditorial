import { useMemo, useState } from "react";

import type { PendingReviewPeriodItem } from "@/server/modules/pieza-contenido";
import type { PlanComercialListItem } from "@/server/modules/plan-comercial";

import { summarizeRevision } from "./shared";

function normalizeFilter(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const MONTH_OPTIONS = [
  { value: "01", label: "Enero" },
  { value: "02", label: "Febrero" },
  { value: "03", label: "Marzo" },
  { value: "04", label: "Abril" },
  { value: "05", label: "Mayo" },
  { value: "06", label: "Junio" },
  { value: "07", label: "Julio" },
  { value: "08", label: "Agosto" },
  { value: "09", label: "Septiembre" },
  { value: "10", label: "Octubre" },
  { value: "11", label: "Noviembre" },
  { value: "12", label: "Diciembre" },
];

type ReviewOverviewProps = {
  pendingPeriods: PendingReviewPeriodItem[];
  completedPeriods: PendingReviewPeriodItem[];
  activePlans: PlanComercialListItem[];
  selectedPendingPeriod: PendingReviewPeriodItem | null;
  createPeriodOpen: boolean;
  createPeriodPlanId: number | null;
  createPeriodStartDate: string;
  keepPlanPieceCount: boolean;
  customPostCount: string;
  customReelCount: string;
  actionBusy: string | null;
  onSelectPendingPeriod: (period: PendingReviewPeriodItem) => void;
  onToggleCreatePeriodComposer: () => void;
  onCloseCreatePeriodComposer: () => void;
  onCreatePeriodPlanChange: (planId: number) => void;
  onCreatePeriodStartDateChange: (value: string) => void;
  onKeepPlanPieceCountChange: (value: boolean) => void;
  onCustomPostCountChange: (value: string) => void;
  onCustomReelCountChange: (value: string) => void;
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
  customPostCount,
  customReelCount,
  actionBusy,
  onSelectPendingPeriod,
  onToggleCreatePeriodComposer,
  onCloseCreatePeriodComposer,
  onCreatePeriodPlanChange,
  onCreatePeriodStartDateChange,
  onKeepPlanPieceCountChange,
  onCustomPostCountChange,
  onCustomReelCountChange,
  onCreatePeriod,
}: ReviewOverviewProps) {
  const [pendingClientFilter, setPendingClientFilter] = useState("");
  const [completedClientQuery, setCompletedClientQuery] = useState("");
  const [completedMonthFilter, setCompletedMonthFilter] = useState("");
  const [completedYearFilter, setCompletedYearFilter] = useState("");
  const pendingPieces = pendingPeriods.reduce(
    (total, period) => total + period.piezasPendientes,
    0,
  );
  const selectedPlan =
    activePlans.find((plan) => plan.idPlanComercial === createPeriodPlanId) ?? null;
  const selectedPlanTotalPieces = selectedPlan
    ? selectedPlan.cantidadPosts + selectedPlan.cantidadReels
    : 0;
  const pendingClientOptions = useMemo(
    () =>
      Array.from(
        new Map(
          pendingPeriods.map((period) => [
            period.cliente.idCliente,
            period.cliente.nombre,
          ]),
        ),
        ([idCliente, nombre]) => ({ idCliente, nombre }),
      ).sort((left, right) => left.nombre.localeCompare(right.nombre, "es")),
    [pendingPeriods],
  );
  const filteredPendingPeriods =
    pendingClientFilter.length > 0
      ? pendingPeriods.filter(
          (period) => String(period.cliente.idCliente) === pendingClientFilter,
        )
      : pendingPeriods;
  const completedYearOptions = useMemo(() => {
    const years = completedPeriods
      .map((period) => new Date(period.fechaInicio).getUTCFullYear())
      .filter((year) => Number.isInteger(year));

    if (years.length === 0) {
      return [];
    }

    const minYear = Math.min(...years);
    const maxYear = Math.max(...years);
    const options: number[] = [];

    for (let year = maxYear; year >= minYear; year -= 1) {
      options.push(year);
    }

    return options;
  }, [completedPeriods]);
  const normalizedCompletedClientQuery = normalizeFilter(completedClientQuery);
  const filteredCompletedPeriods = completedPeriods.filter((period) => {
    const date = new Date(period.fechaInicio);
    const periodMonth = Number.isNaN(date.getTime())
      ? ""
      : String(date.getUTCMonth() + 1).padStart(2, "0");
    const periodYear = Number.isNaN(date.getTime())
      ? ""
      : String(date.getUTCFullYear());
    const matchesClient =
      normalizedCompletedClientQuery.length === 0 ||
      normalizeFilter(period.cliente.nombre).includes(
        normalizedCompletedClientQuery,
      );
    const matchesMonth =
      completedMonthFilter.length === 0 || periodMonth === completedMonthFilter;
    const matchesYear =
      completedYearFilter.length === 0 || periodYear === completedYearFilter;

    return matchesClient && matchesMonth && matchesYear;
  });

  return (
    <section className="panel review-overview-panel">
      <div className="review-summary-panel">
        <div className="panel-head review-summary-head">
          <div>
            <p className="eyebrow">Revisiones pendientes</p>
            <div className="review-title-row">
              <h2>Periodos en revision</h2>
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
          <div className="review-summary-head-side">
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
                  Se usaran {selectedPlanTotalPieces} piezas del plan activo:{" "}
                  {selectedPlan?.cantidadPosts ?? 0} posts y{" "}
                  {selectedPlan?.cantidadReels ?? 0} reels.
                </p>
              ) : (
                <div className="review-create-period-custom-grid">
                  <label className="field-block review-create-period-custom">
                    <span className="field-label">Posts</span>
                    <input
                      className="field"
                      type="number"
                      min={0}
                      step={1}
                      value={customPostCount}
                      onChange={(event) =>
                        onCustomPostCountChange(event.target.value)
                      }
                    />
                  </label>
                  <label className="field-block review-create-period-custom">
                    <span className="field-label">Reels</span>
                    <input
                      className="field"
                      type="number"
                      min={0}
                      step={1}
                      value={customReelCount}
                      onChange={(event) =>
                        onCustomReelCountChange(event.target.value)
                      }
                    />
                  </label>
                </div>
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

        <div className="period-navigator">
          <div className="period-navigator-head">
            <select
              className="period-filter-field"
              value={pendingClientFilter}
              onChange={(event) => setPendingClientFilter(event.target.value)}
            >
              <option value="">Todos los clientes</option>
              {pendingClientOptions.map((client) => (
                <option key={client.idCliente} value={client.idCliente}>
                  {client.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="period-navigator-list">
            {filteredPendingPeriods.map((period) => {
              const isSelected = selectedPendingPeriod?.idPeriodo === period.idPeriodo;

              return (
                <button
                  key={period.idPeriodo}
                  type="button"
                  className={`period-row${
                    isSelected ? " period-row-selected" : ""
                  }`}
                  onClick={() => onSelectPendingPeriod(period)}
                >
                  <div className="period-row-main">
                    <span className="period-row-kicker">Bloque en curso</span>
                    <div className="period-row-title-line">
                      <strong>{period.cliente.nombre}</strong>
                      {isSelected ? (
                        <span className="review-period-focus-pill">En foco</span>
                      ) : null}
                    </div>
                    <span className="period-row-meta">{period.etiquetaPeriodo}</span>
                  </div>
                  <div className="period-row-status">
                    <strong>{summarizeRevision(period)}</strong>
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
            ) : filteredPendingPeriods.length === 0 ? (
              <div className="empty-state compact-empty review-empty-state">
                <strong>No hay bloques para ese cliente.</strong>
                <p>Elegí otro cliente para volver a ver bloques abiertos.</p>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <details className="review-archive">
        <summary className="review-archive-summary">
          <div>
            <p className="eyebrow">Tareas completadas</p>
            <div className="review-title-row">
              <h2>Bloques ya revisados</h2>
              <article className="review-stat-card review-stat-card-muted">
                <strong>{completedPeriods.length}</strong>
                <span>periodos revisados</span>
              </article>
            </div>
          </div>
          <span className="review-archive-toggle">
            {completedPeriods.length > 0 ? "Ver archivo" : "Sin archivo"}
          </span>
        </summary>

        <div className="review-archive-filters">
          <label className="period-filter-block">
            <span>Cliente</span>
            <input
              className="period-filter-field"
              type="search"
              placeholder="Buscar cliente"
              value={completedClientQuery}
              onChange={(event) => setCompletedClientQuery(event.target.value)}
            />
          </label>
          <label className="period-filter-block">
            <span>Mes</span>
            <select
              className="period-filter-field"
              value={completedMonthFilter}
              onChange={(event) => setCompletedMonthFilter(event.target.value)}
            >
              <option value="">Todos</option>
              {MONTH_OPTIONS.map((month) => (
                <option key={month.value} value={month.value}>
                  {month.label}
                </option>
              ))}
            </select>
          </label>
          <label className="period-filter-block period-filter-block-year">
            <span>Anio</span>
            <select
              className="period-filter-field"
              value={completedYearFilter}
              onChange={(event) => setCompletedYearFilter(event.target.value)}
            >
              <option value="">Todos</option>
              {completedYearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="review-archive-list">
          {filteredCompletedPeriods.map((period) => (
            <article
              key={period.idPeriodo}
              className="period-row period-row-done"
            >
              <div className="period-row-main">
                <span className="period-row-kicker">Archivo reciente</span>
                <strong>{period.cliente.nombre}</strong>
                <span className="period-row-meta">
                  {period.totalPiezas} piezas revisadas
                </span>
              </div>
              <div className="period-row-status period-row-status-done">
                <span className="review-period-focus-pill review-period-focus-pill-done">
                  Cerrado
                </span>
                <strong>{period.etiquetaPeriodo}</strong>
                <span>Bloque completo</span>
              </div>
            </article>
          ))}

          {completedPeriods.length === 0 ? (
            <div className="empty-state compact-empty review-empty-state">
              <strong>Todavia no hay bloques cerrados.</strong>
              <p>Cuando cierres un periodo completo, aparece aca como referencia.</p>
            </div>
          ) : filteredCompletedPeriods.length === 0 ? (
            <div className="empty-state compact-empty review-empty-state">
              <strong>No hay bloques cerrados con esos filtros.</strong>
              <p>Cambia el cliente o el mes para ampliar el archivo.</p>
            </div>
          ) : null}
        </div>
      </details>
    </section>
  );
}
