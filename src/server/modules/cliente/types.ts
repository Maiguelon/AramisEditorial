export type LineamientoClienteInput = {
  tono: string;
  temas: string;
  audiencia: string;
  aEvitar?: string | null;
};

export type CreateClienteInput = {
  nombre: string;
  rubro: string;
  notasGenerales?: string | null;
  notasEstrategicas?: string | null;
  activo?: boolean;
  lineamiento?: LineamientoClienteInput;
};

export type ClienteListItem = {
  idCliente: number;
  nombre: string;
  activo: boolean;
  notasGenerales: string | null;
  notasEstrategicas: string | null;
  rubro: {
    idRubro: number;
    rubro: string;
  };
  lineamiento: {
    idLineamiento: number;
    tono: string;
    temas: string;
    audiencia: string;
    aEvitar: string | null;
  } | null;
};
