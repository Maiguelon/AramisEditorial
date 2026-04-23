import type { ActionOutcome } from "./shared";

type ActionOutcomeConsoleProps = {
  outcome: ActionOutcome | null;
};

export function ActionOutcomeConsole({
  outcome,
}: ActionOutcomeConsoleProps) {
  if (!outcome) {
    return null;
  }

  return (
    <aside className={`console-console tone-${outcome.tone}`}>
      <div className="console-head">
        <p className="eyebrow">Ultima accion</p>
        <strong>{outcome.title}</strong>
      </div>
      <pre>{outcome.detail}</pre>
    </aside>
  );
}
