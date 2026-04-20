export type PiezaContenidoTipo = "post" | "reel" | "story" | "carousel";

export type CreatePiezaContenidoInput = {
  idPeriodo: number;
  tipoPieza: PiezaContenidoTipo;
  tituloTrabajo: string;
  briefIndicaciones?: string | null;
  draft?: string | null;
  caption?: string | null;
  historias?: string | null;
  ordenCalendario?: number | null;
  fechaPlanificada?: string | null;
  notasInternas?: string | null;
};

export type UpdatePiezaContenidoInput = {
  tituloTrabajo?: string;
  briefIndicaciones?: string | null;
  draft?: string | null;
  caption?: string | null;
  historias?: string | null;
  notasInternas?: string | null;
  estado?: "draft" | "lista_interna" | "con_cambios";
};

export type ListPiezasContenidoFilters = {
  idPeriodo: number;
};

export type PendingPiezaTaskItem = {
  idPieza: number;
  tipoPieza: PiezaContenidoTipo;
  tituloTrabajo: string;
  briefIndicaciones: string | null;
  draft: string | null;
  caption: string | null;
  historias: string | null;
  notasInternas: string | null;
  fechaPlanificada: string | null;
  estado: {
    idEstadoPieza: number;
    estado: string;
  };
  periodo: {
    idPeriodo: number;
    fechaInicio: string;
  };
  cliente: {
    idCliente: number;
    nombre: string;
  };
};

export type PendingReviewPeriodItem = {
  idPeriodo: number;
  fechaInicio: string;
  fechaCierre: string | null;
  etiquetaPeriodo: string;
  totalPiezas: number;
  piezasRevisadas: number;
  piezasPendientes: number;
  firstPendingTaskId: number | null;
  cliente: {
    idCliente: number;
    nombre: string;
  };
};

export type PendingReviewSnapshot = {
  pendingTasks: PendingPiezaTaskItem[];
  pendingPeriods: PendingReviewPeriodItem[];
  completedPeriods: PendingReviewPeriodItem[];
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
