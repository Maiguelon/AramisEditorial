-- CreateEnum
CREATE TYPE "TipoInput" AS ENUM ('AGREGAR', 'MODIFICAR', 'REEMPLAZAR', 'BLOQUEAR');

-- CreateEnum
CREATE TYPE "TipoPieza" AS ENUM ('POST', 'REEL', 'STORY', 'CAROUSEL');

-- CreateTable
CREATE TABLE "rubro" (
    "id_rubro" SERIAL NOT NULL,
    "rubro" TEXT NOT NULL,

    CONSTRAINT "rubro_pkey" PRIMARY KEY ("id_rubro")
);

-- CreateTable
CREATE TABLE "cliente" (
    "id_cliente" SERIAL NOT NULL,
    "id_rubro" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "notas_generales" TEXT,
    "notas_estrategicas" TEXT,

    CONSTRAINT "cliente_pkey" PRIMARY KEY ("id_cliente")
);

-- CreateTable
CREATE TABLE "lineamiento_cliente" (
    "id_lineamiento" SERIAL NOT NULL,
    "id_cliente" INTEGER NOT NULL,
    "tono" TEXT NOT NULL,
    "temas" TEXT NOT NULL,
    "audiencia" TEXT NOT NULL,
    "a_evitar" TEXT,

    CONSTRAINT "lineamiento_cliente_pkey" PRIMARY KEY ("id_lineamiento")
);

-- CreateTable
CREATE TABLE "plan_comercial" (
    "id_plan_comercial" SERIAL NOT NULL,
    "id_cliente" INTEGER NOT NULL,
    "cantidad_posts" INTEGER NOT NULL,
    "cantidad_reels" INTEGER NOT NULL,
    "incluye_pauta" BOOLEAN NOT NULL DEFAULT false,
    "costo" DECIMAL(10,2),
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "plan_comercial_pkey" PRIMARY KEY ("id_plan_comercial")
);

-- CreateTable
CREATE TABLE "estado_periodo" (
    "id_estado_periodo" SERIAL NOT NULL,
    "estado" TEXT NOT NULL,

    CONSTRAINT "estado_periodo_pkey" PRIMARY KEY ("id_estado_periodo")
);

-- CreateTable
CREATE TABLE "periodo_editorial" (
    "id_periodo" SERIAL NOT NULL,
    "id_plan_comercial" INTEGER NOT NULL,
    "fecha_inicio" DATE NOT NULL,
    "id_estado_periodo" INTEGER NOT NULL,
    "observaciones" TEXT,
    "fecha_generacion" TIMESTAMP(3),

    CONSTRAINT "periodo_editorial_pkey" PRIMARY KEY ("id_periodo")
);

-- CreateTable
CREATE TABLE "input_manual" (
    "id_input" SERIAL NOT NULL,
    "id_cliente" INTEGER NOT NULL,
    "id_periodo" INTEGER,
    "tipo_input" "TipoInput" NOT NULL,
    "detalle" TEXT NOT NULL,
    "origen" TEXT NOT NULL,
    "fecha_input" DATE NOT NULL,
    "aplicado" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "input_manual_pkey" PRIMARY KEY ("id_input")
);

-- CreateTable
CREATE TABLE "tema" (
    "id_tema" SERIAL NOT NULL,
    "id_rubro" INTEGER,
    "tema" TEXT NOT NULL,

    CONSTRAINT "tema_pkey" PRIMARY KEY ("id_tema")
);

-- CreateTable
CREATE TABLE "estado_pieza" (
    "id_estado_pieza" SERIAL NOT NULL,
    "estado" TEXT NOT NULL,

    CONSTRAINT "estado_pieza_pkey" PRIMARY KEY ("id_estado_pieza")
);

-- CreateTable
CREATE TABLE "pieza_contenido" (
    "id_pieza" SERIAL NOT NULL,
    "id_periodo" INTEGER NOT NULL,
    "id_tema" INTEGER,
    "id_estado_pieza" INTEGER NOT NULL,
    "tipo_pieza" "TipoPieza" NOT NULL,
    "titulo_trabajo" TEXT NOT NULL,
    "brief_indicaciones" TEXT,
    "draft" TEXT,
    "caption" TEXT,
    "historias" TEXT,
    "orden_calendario" INTEGER,
    "fecha_planificada" DATE,
    "feedback_cliente" TEXT,
    "fecha_feedback_cliente" DATE,
    "fecha_publicacion" DATE,
    "resultado_publicacion" TEXT,
    "notas_internas" TEXT,

    CONSTRAINT "pieza_contenido_pkey" PRIMARY KEY ("id_pieza")
);

-- CreateIndex
CREATE UNIQUE INDEX "rubro_rubro_key" ON "rubro"("rubro");

-- CreateIndex
CREATE INDEX "cliente_id_rubro_idx" ON "cliente"("id_rubro");

-- CreateIndex
CREATE UNIQUE INDEX "lineamiento_cliente_id_cliente_key" ON "lineamiento_cliente"("id_cliente");

-- CreateIndex
CREATE INDEX "plan_comercial_id_cliente_idx" ON "plan_comercial"("id_cliente");

-- CreateIndex
CREATE UNIQUE INDEX "estado_periodo_estado_key" ON "estado_periodo"("estado");

-- CreateIndex
CREATE INDEX "periodo_editorial_id_estado_periodo_idx" ON "periodo_editorial"("id_estado_periodo");

-- CreateIndex
CREATE UNIQUE INDEX "periodo_editorial_id_plan_comercial_fecha_inicio_key" ON "periodo_editorial"("id_plan_comercial", "fecha_inicio");

-- CreateIndex
CREATE INDEX "input_manual_id_cliente_idx" ON "input_manual"("id_cliente");

-- CreateIndex
CREATE INDEX "input_manual_id_periodo_idx" ON "input_manual"("id_periodo");

-- CreateIndex
CREATE INDEX "tema_id_rubro_idx" ON "tema"("id_rubro");

-- CreateIndex
CREATE UNIQUE INDEX "estado_pieza_estado_key" ON "estado_pieza"("estado");

-- CreateIndex
CREATE INDEX "pieza_contenido_id_periodo_idx" ON "pieza_contenido"("id_periodo");

-- CreateIndex
CREATE INDEX "pieza_contenido_id_tema_idx" ON "pieza_contenido"("id_tema");

-- CreateIndex
CREATE INDEX "pieza_contenido_id_estado_pieza_idx" ON "pieza_contenido"("id_estado_pieza");

-- AddForeignKey
ALTER TABLE "cliente" ADD CONSTRAINT "cliente_id_rubro_fkey" FOREIGN KEY ("id_rubro") REFERENCES "rubro"("id_rubro") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lineamiento_cliente" ADD CONSTRAINT "lineamiento_cliente_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "cliente"("id_cliente") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_comercial" ADD CONSTRAINT "plan_comercial_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "cliente"("id_cliente") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "periodo_editorial" ADD CONSTRAINT "periodo_editorial_id_plan_comercial_fkey" FOREIGN KEY ("id_plan_comercial") REFERENCES "plan_comercial"("id_plan_comercial") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "periodo_editorial" ADD CONSTRAINT "periodo_editorial_id_estado_periodo_fkey" FOREIGN KEY ("id_estado_periodo") REFERENCES "estado_periodo"("id_estado_periodo") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "input_manual" ADD CONSTRAINT "input_manual_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "cliente"("id_cliente") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "input_manual" ADD CONSTRAINT "input_manual_id_periodo_fkey" FOREIGN KEY ("id_periodo") REFERENCES "periodo_editorial"("id_periodo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tema" ADD CONSTRAINT "tema_id_rubro_fkey" FOREIGN KEY ("id_rubro") REFERENCES "rubro"("id_rubro") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pieza_contenido" ADD CONSTRAINT "pieza_contenido_id_periodo_fkey" FOREIGN KEY ("id_periodo") REFERENCES "periodo_editorial"("id_periodo") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pieza_contenido" ADD CONSTRAINT "pieza_contenido_id_tema_fkey" FOREIGN KEY ("id_tema") REFERENCES "tema"("id_tema") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pieza_contenido" ADD CONSTRAINT "pieza_contenido_id_estado_pieza_fkey" FOREIGN KEY ("id_estado_pieza") REFERENCES "estado_pieza"("id_estado_pieza") ON DELETE RESTRICT ON UPDATE CASCADE;
