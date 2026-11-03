// Translate display labels while preserving the values used by the API and database.
const statusLabels: Record<string, string> = {
  borrador: "Draft",
  generado: "Generated",
  en_revision: "Under review",
  cerrado: "Closed",
  draft: "Draft",
  lista_interna: "Ready internally",
  enviada_cliente: "Sent to client",
  con_cambios: "Changes requested",
  aprobada: "Approved",
  publicada: "Published",
  descartada: "Discarded",
  reprogramada: "Rescheduled",
};

const industryLabels: Record<string, string> = {
  clinica_estetica: "Aesthetic medicine",
  desarrollo_inmobiliario: "Real estate development",
  saas_b2b: "B2B SaaS",
  estudio_juridico: "Legal services",
  gastronomia: "Food and hospitality",
};

export function formatStatusLabel(value: string) {
  return statusLabels[value] ?? value.replace(/_/g, " ");
}

export function formatIndustryLabel(value: string) {
  return industryLabels[value] ?? value.replace(/_/g, " ");
}
