const PERIOD_PIECE_TARGET_PREFIX = "[piece_target:";
const PERIOD_PIECE_MIX_TARGET_PREFIX = "[piece_mix_target:";

export function buildPeriodPieceTargetObservation(totalPieces: number) {
  const normalized = Math.max(1, Math.floor(totalPieces));
  return `${PERIOD_PIECE_TARGET_PREFIX}${normalized}]`;
}

export function buildPeriodPieceMixTargetObservation(params: {
  posts: number;
  reels: number;
}) {
  const posts = Math.max(0, Math.floor(params.posts));
  const reels = Math.max(0, Math.floor(params.reels));

  return `${PERIOD_PIECE_MIX_TARGET_PREFIX}posts=${posts};reels=${reels}]`;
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

export function extractPeriodPieceMixTarget(
  observaciones: string | null | undefined,
) {
  if (!observaciones) {
    return null;
  }

  const match = observaciones.match(
    /\[piece_mix_target:posts=(\d+);reels=(\d+)\]/i,
  );

  if (!match) {
    return null;
  }

  const posts = Number(match[1]);
  const reels = Number(match[2]);

  if (
    !Number.isInteger(posts) ||
    !Number.isInteger(reels) ||
    posts < 0 ||
    reels < 0 ||
    posts + reels <= 0
  ) {
    return null;
  }

  return {
    posts,
    reels,
    total: posts + reels,
  };
}
