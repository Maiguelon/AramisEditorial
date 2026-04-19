export type PiezaContenidoTipo = "post" | "reel" | "story" | "carousel";

export type ListPiezasContenidoFilters = {
  idPeriodo: number;
};

export type PiezaContenidoListItem = {
  idPieza: number;
  tipoPieza: PiezaContenidoTipo;
  tituloTrabajo: string;
  briefIndicaciones: string | null;
  draft: string | null;
  caption: string | null;
  historias: string | null;
  ordenCalendario: number | null;
  fechaPlanificada: string | null;
  feedbackCliente: string | null;
  fechaFeedbackCliente: string | null;
  fechaPublicacion: string | null;
  resultadoPublicacion: string | null;
  notasInternas: string | null;
  estado: {
    idEstadoPieza: number;
    estado: string;
  };
  tema: {
    idTema: number;
    tema: string;
  } | null;
};
