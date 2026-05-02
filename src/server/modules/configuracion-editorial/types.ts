export type ConfiguracionEditorialItem = {
  idConfiguracion: number;
  clave: string;
  vozMarcaBase: string;
  reglasSeguridad: string;
  plannerObjetivo: string;
  plannerCriterioFormato: string;
  plannerCriterioHistorias: string;
  writerDraftEstructura: string;
  writerCaptionEstructura: string;
  storyEstructura: string;
  instruccionesExtraGlobales: string | null;
  instruccionesExtraPlanner: string | null;
  instruccionesExtraWriter: string | null;
  instruccionesExtraStory: string | null;
  updatedAt: string;
};

export type UpdateConfiguracionEditorialInput = Omit<
  ConfiguracionEditorialItem,
  "idConfiguracion" | "clave" | "updatedAt"
>;
