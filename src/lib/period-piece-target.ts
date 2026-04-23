const PERIOD_PIECE_TARGET_PREFIX = "[piece_target:";

export function buildPeriodPieceTargetObservation(totalPieces: number) {
  const normalized = Math.max(1, Math.floor(totalPieces));
  return `${PERIOD_PIECE_TARGET_PREFIX}${normalized}]`;
}

export function extractPeriodPieceTarget(observaciones: string | null | undefined) {
  if (!observaciones) {
    return null;
  }

  const match = observaciones.match(/\[piece_target:(\d+)\]/i);

  if (!match) {
    return null;
  }

  const parsed = Number(match[1]);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
}
