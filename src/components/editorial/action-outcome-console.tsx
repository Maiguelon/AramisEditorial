import type { ActionOutcome } from "./shared";

type ActionOutcomeConsoleProps = {
  outcome: ActionOutcome | null;
};

export function ActionOutcomeConsole({
  outcome,
}: ActionOutcomeConsoleProps) {
  return (
    <div className="workspace-feedback" role="status" aria-atomic="true">
      {outcome && (
        <div className={`workspace-feedback-message tone-${outcome.tone}`}>
          <strong>{outcome.title}</strong>
          <p>{outcome.detail}</p>
        </div>
      )}
    </div>
  );
}
