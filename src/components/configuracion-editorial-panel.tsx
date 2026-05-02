"use client";

import { useMemo, useState, type FormEvent } from "react";

import { AppTabs } from "@/components/app-tabs";
import type {
  ConfiguracionEditorialItem,
  UpdateConfiguracionEditorialInput,
} from "@/server/modules/configuracion-editorial";

type ConfiguracionEditorialPanelProps = {
  initialConfig: ConfiguracionEditorialItem;
  defaultConfig: UpdateConfiguracionEditorialInput;
};

type ConfiguracionFormState = Record<
  keyof UpdateConfiguracionEditorialInput,
  string
>;

type ActionOutcome = {
  title: string;
  detail: string;
  tone: "success" | "danger";
};

const POST_ONLY_FORMAT_RULE =
  "Usar post para piezas estaticas de feed. No proponer carousel/carrousel salvo que el pedido manual lo pida explicitamente.";

function inferCarouselEnabled(formatRule: string) {
  const normalized = formatRule.toLowerCase();

  return !(
    normalized.includes("solo post") ||
    normalized.includes("no proponer carousel") ||
    normalized.includes("no proponer carrousel")
  );
}

function configToFormState(
  config: UpdateConfiguracionEditorialInput,
): ConfiguracionFormState {
  return {
    vozMarcaBase: config.vozMarcaBase,
    reglasSeguridad: config.reglasSeguridad,
    plannerObjetivo: config.plannerObjetivo,
    plannerCriterioFormato: config.plannerCriterioFormato,
    plannerCriterioHistorias: config.plannerCriterioHistorias,
    writerDraftEstructura: config.writerDraftEstructura,
    writerCaptionEstructura: config.writerCaptionEstructura,
    storyEstructura: config.storyEstructura,
    instruccionesExtraGlobales: config.instruccionesExtraGlobales ?? "",
    instruccionesExtraPlanner: config.instruccionesExtraPlanner ?? "",
    instruccionesExtraWriter: config.instruccionesExtraWriter ?? "",
    instruccionesExtraStory: config.instruccionesExtraStory ?? "",
  };
}

function formStateToPayload(
  form: ConfiguracionFormState,
): UpdateConfiguracionEditorialInput {
  return {
    vozMarcaBase: form.vozMarcaBase,
    reglasSeguridad: form.reglasSeguridad,
    plannerObjetivo: form.plannerObjetivo,
    plannerCriterioFormato: form.plannerCriterioFormato,
    plannerCriterioHistorias: form.plannerCriterioHistorias,
    writerDraftEstructura: form.writerDraftEstructura,
    writerCaptionEstructura: form.writerCaptionEstructura,
    storyEstructura: form.storyEstructura,
    instruccionesExtraGlobales: form.instruccionesExtraGlobales || null,
    instruccionesExtraPlanner: form.instruccionesExtraPlanner || null,
    instruccionesExtraWriter: form.instruccionesExtraWriter || null,
    instruccionesExtraStory: form.instruccionesExtraStory || null,
  };
}

function formatUpdatedAt(value: string) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

async function fetchJson<T>(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    cache: "no-store",
    ...init,
  });
  const payload = (await response.json()) as { data?: T; error?: string };

  if (!response.ok) {
    throw new Error(payload.error ?? "La solicitud devolvio un error.");
  }

  return payload.data as T;
}

export function ConfiguracionEditorialPanel({
  initialConfig,
  defaultConfig,
}: ConfiguracionEditorialPanelProps) {
  const [config, setConfig] = useState(initialConfig);
  const [form, setForm] = useState<ConfiguracionFormState>(() =>
    configToFormState(initialConfig),
  );
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionOutcome, setActionOutcome] = useState<ActionOutcome | null>(null);
  const requiredFieldsComplete = useMemo(
    () =>
      [
        form.vozMarcaBase,
        form.reglasSeguridad,
        form.plannerObjetivo,
        form.plannerCriterioFormato,
        form.plannerCriterioHistorias,
        form.writerDraftEstructura,
        form.writerCaptionEstructura,
        form.storyEstructura,
      ].every((value) => value.trim().length > 0),
    [form],
  );

  function updateField(
    field: keyof UpdateConfiguracionEditorialInput,
    value: string,
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function updateCarouselEnabled(enabled: boolean) {
    updateField(
      "plannerCriterioFormato",
      enabled ? defaultConfig.plannerCriterioFormato : POST_ONLY_FORMAT_RULE,
    );
  }

  function restoreDefaults() {
    setForm(configToFormState(defaultConfig));
    setActionOutcome(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionBusy("save");
    setActionOutcome(null);

    try {
      const nextConfig = await fetchJson<ConfiguracionEditorialItem>(
        "/api/configuracion-editorial",
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(formStateToPayload(form)),
        },
      );

      setConfig(nextConfig);
      setForm(configToFormState(nextConfig));
      setActionOutcome({
        title: "Configuracion guardada",
        detail: "Los agentes van a usar estos lineamientos en las proximas generaciones.",
        tone: "success",
      });
    } catch (error) {
      setActionOutcome({
        title: "Guardado fallo",
        detail:
          error instanceof Error ? error.message : "Ocurrio un error inesperado.",
        tone: "danger",
      });
    } finally {
      setActionBusy(null);
    }
  }

  return (
    <main className="cabina-shell">
      <section className="cabina-topbar config-topbar">
        <AppTabs />
        <div className="cabina-heading config-heading">
          <div>
            <p className="eyebrow">Sistema editorial</p>
            <h1>Configuracion</h1>
          </div>
          <div className="config-heading-meta">
            <span>Actualizado {formatUpdatedAt(config.updatedAt)}</span>
          </div>
        </div>
      </section>

      <form className="config-form" onSubmit={handleSave}>
        <section className="panel config-panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Base</p>
              <h2>Reglas globales</h2>
            </div>
          </div>
          <div className="config-field-grid">
            <label className="client-field config-field-large">
              <span className="client-field-label">Voz base</span>
              <textarea
                className="field field-textarea"
                value={form.vozMarcaBase}
                onChange={(event) =>
                  updateField("vozMarcaBase", event.target.value)
                }
              />
            </label>
            <label className="client-field config-field-large">
              <span className="client-field-label">Reglas de seguridad</span>
              <textarea
                className="field field-textarea"
                value={form.reglasSeguridad}
                onChange={(event) =>
                  updateField("reglasSeguridad", event.target.value)
                }
              />
            </label>
            <label className="client-field config-field-full">
              <span className="client-field-label">Extra global</span>
              <textarea
                className="field field-textarea field-textarea-compact"
                value={form.instruccionesExtraGlobales}
                onChange={(event) =>
                  updateField("instruccionesExtraGlobales", event.target.value)
                }
                placeholder="Ajustes temporales para todos los agentes"
              />
            </label>
          </div>
        </section>

        <div className="config-agent-grid">
          <section className="panel config-panel">
            <div className="panel-head">
              <div>
                <p className="eyebrow">Planner</p>
                <h2>Planificacion</h2>
              </div>
            </div>
            <div className="config-field-stack">
              <label className="client-field">
                <span className="client-field-label">Objetivo del plan</span>
                <textarea
                  className="field field-textarea field-textarea-compact"
                  value={form.plannerObjetivo}
                  onChange={(event) =>
                    updateField("plannerObjetivo", event.target.value)
                  }
                />
              </label>
              <div className="config-toggle-card">
                <div className="config-toggle-copy">
                  <div className="config-label-with-help">
                    <span className="client-field-label">Formatos de feed</span>
                    <button
                      className="config-help"
                      type="button"
                      aria-label="Ayuda sobre formatos de feed"
                      data-tooltip="Activo: el Planner puede elegir post o carrousel segun la idea. Inactivo: prioriza solo posts de una placa, salvo pedido manual explicito."
                    >
                      ?
                    </button>
                  </div>
                  <strong>
                    {inferCarouselEnabled(form.plannerCriterioFormato)
                      ? "Posts + carrouseles"
                      : "Solo posts"}
                  </strong>
                </div>
                <label className="config-switch">
                  <input
                    type="checkbox"
                    checked={inferCarouselEnabled(form.plannerCriterioFormato)}
                    onChange={(event) =>
                      updateCarouselEnabled(event.target.checked)
                    }
                  />
                  <span className="config-switch-track">
                    <span className="config-switch-thumb" />
                  </span>
                </label>
              </div>
              <label className="client-field">
                <span className="client-field-label">Historias</span>
                <textarea
                  className="field field-textarea field-textarea-compact"
                  value={form.plannerCriterioHistorias}
                  onChange={(event) =>
                    updateField("plannerCriterioHistorias", event.target.value)
                  }
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Extra Planner</span>
                <textarea
                  className="field field-textarea field-textarea-compact"
                  value={form.instruccionesExtraPlanner}
                  onChange={(event) =>
                    updateField("instruccionesExtraPlanner", event.target.value)
                  }
                  placeholder="Ajuste puntual de planificacion"
                />
              </label>
            </div>
          </section>

          <section className="panel config-panel">
            <div className="panel-head">
              <div>
                <p className="eyebrow">Writer</p>
                <h2>Draft y caption</h2>
              </div>
            </div>
            <div className="config-field-stack">
              <label className="client-field">
                <span className="client-field-label">Draft</span>
                <textarea
                  className="field field-textarea field-textarea-compact"
                  value={form.writerDraftEstructura}
                  onChange={(event) =>
                    updateField("writerDraftEstructura", event.target.value)
                  }
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Caption</span>
                <textarea
                  className="field field-textarea field-textarea-compact"
                  value={form.writerCaptionEstructura}
                  onChange={(event) =>
                    updateField("writerCaptionEstructura", event.target.value)
                  }
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Extra Writer</span>
                <textarea
                  className="field field-textarea field-textarea-compact"
                  value={form.instruccionesExtraWriter}
                  onChange={(event) =>
                    updateField("instruccionesExtraWriter", event.target.value)
                  }
                  placeholder="Ajuste puntual de redaccion"
                />
              </label>
            </div>
          </section>

          <section className="panel config-panel">
            <div className="panel-head">
              <div>
                <p className="eyebrow">Story Adapter</p>
                <h2>Historias</h2>
              </div>
            </div>
            <div className="config-field-stack">
              <label className="client-field">
                <span className="client-field-label">Estructura</span>
                <textarea
                  className="field field-textarea field-textarea-compact"
                  value={form.storyEstructura}
                  onChange={(event) =>
                    updateField("storyEstructura", event.target.value)
                  }
                />
              </label>
              <label className="client-field">
                <span className="client-field-label">Extra Story</span>
                <textarea
                  className="field field-textarea field-textarea-compact"
                  value={form.instruccionesExtraStory}
                  onChange={(event) =>
                    updateField("instruccionesExtraStory", event.target.value)
                  }
                  placeholder="Ajuste puntual de historias"
                />
              </label>
            </div>
          </section>
        </div>

        <section className="config-actions">
          <button
            className="mini-action"
            type="button"
            disabled={actionBusy === "save"}
            onClick={restoreDefaults}
          >
            Restaurar base
          </button>
          <button
            className="action-button"
            type="submit"
            disabled={!requiredFieldsComplete || actionBusy === "save"}
          >
            {actionBusy === "save" ? "Guardando..." : "Guardar configuracion"}
          </button>
        </section>
      </form>

      {actionOutcome ? (
        <aside className={`console-console tone-${actionOutcome.tone}`}>
          <div className="console-head">
            <p className="eyebrow">Ultima accion</p>
            <strong>{actionOutcome.title}</strong>
          </div>
          <pre>{actionOutcome.detail}</pre>
        </aside>
      ) : null}
    </main>
  );
}
