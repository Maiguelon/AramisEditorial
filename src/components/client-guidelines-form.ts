type ClientGuidelinesFields = {
  tono: string;
  temas: string;
  audiencia: string;
  aEvitar: string;
};

export const clientGuidelinesError =
  "Enter a tone, topics, and an audience to save editorial guidelines.";

export function readClientGuidelines(
  fields: ClientGuidelinesFields,
  hasExistingGuidelines = false,
) {
  const lineamiento = {
    tono: fields.tono.trim(),
    temas: fields.temas.trim(),
    audiencia: fields.audiencia.trim(),
    aEvitar: fields.aEvitar.trim() || null,
  };

  if (!hasExistingGuidelines && Object.values(lineamiento).every((value) => !value)) {
    return { valid: true, lineamiento: undefined } as const;
  }

  if (!lineamiento.tono || !lineamiento.temas || !lineamiento.audiencia) {
    return { valid: false } as const;
  }

  return { valid: true, lineamiento } as const;
}
