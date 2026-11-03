import type { InputManualListItem } from "@/server/modules/input-manual";

import { formatDate, truncate } from "./shared";

type InputsPanelProps = {
  pendingInputs: InputManualListItem[];
};

export function InputsPanel({ pendingInputs }: InputsPanelProps) {
  return (
    <div className="panel panel-inputs">
      <div className="panel-head">
        <div>
          <p className="eyebrow">Active inputs</p>
          <h2>Pending inputs</h2>
        </div>
      </div>
      <div className="input-list">
        {pendingInputs.map((input) => (
          <article key={input.idInput} className="input-card">
            <div className="piece-topline">
              <span className="pill pill-muted">{input.tipoInput}</span>
              <span className="piece-date">{formatDate(input.fechaInput)}</span>
            </div>
            <h3>
              #{input.idInput} - {input.cliente.nombre}
            </h3>
            <p>{truncate(input.detalle, 140)}</p>
            <div className="piece-meta">
              <span>Source: {input.origen}</span>
              <span>
                Period:{" "}
                {input.periodo ? formatDate(input.periodo.fechaInicio) : "Unassigned"}
              </span>
            </div>
          </article>
        ))}

        {pendingInputs.length === 0 ? (
          <div className="empty-state">
            <strong>No pending inputs.</strong>
            <p>All manual inputs have been processed.</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
