import { useMemo, useState } from "react";

import type { PendingReviewPeriodItem } from "@/server/modules/pieza-contenido";
import type { PlanComercialListItem } from "@/server/modules/plan-comercial";

import { formatReviewPeriodLabel } from "./shared";

function normalizeFilter(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const MONTH_OPTIONS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

type ReviewOverviewProps = {
  pendingPeriods: PendingReviewPeriodItem[];
  completedPeriods: PendingReviewPeriodItem[];
  activePlans: PlanComercialListItem[];
  selectedPeriodId: number | null;
  createPeriodOpen: boolean;
  createPeriodPlanId: number | null;
  createPeriodStartDate: string;
  keepPlanPieceCount: boolean;
  customPostCount: string;
  customReelCount: string;
  actionBusy: string | null;
  onSelectPeriod: (period: PendingReviewPeriodItem) => void;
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
  selectedPeriodId,
  createPeriodOpen,
  createPeriodPlanId,
  createPeriodStartDate,
  keepPlanPieceCount,
  customPostCount,
  customReelCount,
  actionBusy,
  onSelectPeriod,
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
      ).sort((left, right) => left.nombre.localeCompare(right.nombre, "en")),
    [pendingPeriods],
  );
  const activeClientFilter = pendingClientOptions.some(
    (client) => String(client.idCliente) === pendingClientFilter,
  ) ? pendingClientFilter : "";
  const filteredPendingPeriods = activeClientFilter
    ? pendingPeriods.filter((period) => String(period.cliente.idCliente) === activeClientFilter)
    : pendingPeriods;
  const selectedPendingPeriod = pendingPeriods.find((period) => period.idPeriodo === selectedPeriodId);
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
    <aside className="panel review-overview-panel" aria-labelledby="review-queue-heading">
      <div className="review-summary-panel">
        <div className="review-summary-head">
          <div>
            <h2 id="review-queue-heading">Review queue</h2>
            <p>{pendingPieces} {pendingPieces === 1 ? "piece" : "pieces"} to review</p>
          </div>
            <button
              className="mini-action"
              type="button"
              disabled={activePlans.length === 0 || actionBusy != null}
              onClick={onToggleCreatePeriodComposer}
              aria-expanded={createPeriodOpen}
            >
              {createPeriodOpen ? "Close" : "Create period"}
            </button>
        </div>

        {createPeriodOpen ? (
          <div className="review-create-period-box">
            <div className="review-create-period-grid">
              <label className="field-block">
                <span className="field-label">Client</span>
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
                <span className="field-label">Start date</span>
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
                <span className="field-label">Use the plan&apos;s content quantities</span>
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
                  Use {selectedPlanTotalPieces}  pieces from the active plan:{" "}
                  {selectedPlan?.cantidadPosts ?? 0}  posts and{" "}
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
                Cancel
              </button>
              <button
                className="mini-action mini-action-primary"
                type="button"
                disabled={
                  createPeriodPlanId == null ||
                  createPeriodStartDate.trim().length === 0 ||
                  actionBusy != null
                }
                onClick={onCreatePeriod}
              >
                {actionBusy === "period-create" ? "Creating..." : "Create period"}
              </button>
            </div>
          </div>
        ) : null}

        <select
          className="period-filter-field mobile-period-select"
          aria-label="Open a period"
          value={selectedPendingPeriod?.idPeriodo ?? ""}
          disabled={pendingPeriods.length === 0}
          onChange={(event) => {
            const period = pendingPeriods.find((option) => option.idPeriodo === Number(event.target.value));
            if (period) onSelectPeriod(period);
          }}
        >
          <option value="" disabled>
            {pendingPeriods.length === 0 ? "No periods to review" : "Choose a period"}
          </option>
          {pendingPeriods.map((period) => (
            <option key={period.idPeriodo} value={period.idPeriodo}>
              {period.cliente.nombre} · {formatReviewPeriodLabel(period)} · {period.piezasPendientes} left
            </option>
          ))}
        </select>

        <div className="period-navigator">
          <div className="period-navigator-head">
            <select
              className="period-filter-field"
              aria-label="Filter review queue by client"
              value={activeClientFilter}
              onChange={(event) => setPendingClientFilter(event.target.value)}
            >
              <option value="">All clients</option>
              {pendingClientOptions.map((client) => (
                <option key={client.idCliente} value={client.idCliente}>
                  {client.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="period-navigator-list">
            {filteredPendingPeriods.map((period) => {
              const isSelected = selectedPeriodId === period.idPeriodo;

              return (
                <button
                  key={period.idPeriodo}
                  type="button"
                  className={`period-row${
                    isSelected ? " period-row-selected" : ""
                  }`}
                  aria-current={isSelected ? "true" : undefined}
                  onClick={() => onSelectPeriod(period)}
                >
                  <div className="period-row-main">
                    <strong>{period.cliente.nombre}</strong>
                    <span className="period-row-meta">{formatReviewPeriodLabel(period)}</span>
                  </div>
                  <div className="period-row-status">
                    <span>{period.piezasPendientes} left</span>
                  </div>
                </button>
              );
            })}

            {pendingPeriods.length === 0 ? (
              <div className="empty-state compact-empty review-empty-state">
                <strong>No periods awaiting review.</strong>
                <p>All generated content has been reviewed for now.</p>
              </div>
            ) : filteredPendingPeriods.length === 0 ? (
              <div className="empty-state compact-empty review-empty-state">
                <strong>No open periods for this client.</strong>
                <p>Choose another client to view open periods.</p>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {completedPeriods.length > 0 ? <details className="review-archive">
        <summary className="review-archive-summary">
          Reviewed periods <span>({completedPeriods.length})</span>
        </summary>

        <div className="review-archive-filters">
          <label className="period-filter-block">
            <span>Client</span>
            <input
              className="period-filter-field"
              type="search"
              placeholder="Search clients"
              value={completedClientQuery}
              onChange={(event) => setCompletedClientQuery(event.target.value)}
            />
          </label>
          <label className="period-filter-block">
            <span>Month</span>
            <select
              className="period-filter-field"
              value={completedMonthFilter}
              onChange={(event) => setCompletedMonthFilter(event.target.value)}
            >
              <option value="">All</option>
              {MONTH_OPTIONS.map((month) => (
                <option key={month.value} value={month.value}>
                  {month.label}
                </option>
              ))}
            </select>
          </label>
          <label className="period-filter-block period-filter-block-year">
            <span>Year</span>
            <select
              className="period-filter-field"
              value={completedYearFilter}
              onChange={(event) => setCompletedYearFilter(event.target.value)}
            >
              <option value="">All</option>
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
            <button
              key={period.idPeriodo}
              type="button"
              className={`period-row${selectedPeriodId === period.idPeriodo ? " period-row-selected" : ""}`}
              aria-current={selectedPeriodId === period.idPeriodo ? "true" : undefined}
              onClick={() => onSelectPeriod(period)}
            >
              <div className="period-row-main">
                <strong>{period.cliente.nombre}</strong>
                <span className="period-row-meta">{formatReviewPeriodLabel(period)}</span>
              </div>
            </button>
          ))}

          {filteredCompletedPeriods.length === 0 ? (
            <div className="empty-state compact-empty review-empty-state">
              <strong>No completed periods match these filters.</strong>
              <p>Change the client or month to see more archived periods.</p>
            </div>
          ) : null}
        </div>
      </details> : null}
    </aside>
  );
}
