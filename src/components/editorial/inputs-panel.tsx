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
          <p className="eyebrow">Señales activas</p>
          <h2>Inputs pendientes</h2>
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
              <span>Origen: {input.origen}</span>
              <span>
                Periodo:{" "}
                {input.periodo ? formatDate(input.periodo.fechaInicio) : "sin asignar"}
              </span>
            </div>
          </article>
        ))}

        {pendingInputs.length === 0 ? (
          <div className="empty-state">
            <strong>No hay inputs pendientes.</strong>
            <p>La cola de señales manuales esta limpia por ahora.</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
