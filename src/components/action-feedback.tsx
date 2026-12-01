export type ActionOutcome = {
  title: string;
  detail: string;
  tone: "neutral" | "success" | "danger";
};

type ActionFeedbackProps = {
  outcome: ActionOutcome | null;
};

export function ActionFeedback({ outcome }: ActionFeedbackProps) {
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
