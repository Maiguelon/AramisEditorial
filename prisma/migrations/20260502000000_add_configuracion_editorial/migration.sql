-- CreateTable
CREATE TABLE "configuracion_editorial" (
    "id_configuracion" SERIAL NOT NULL,
    "clave" TEXT NOT NULL DEFAULT 'global',
    "voz_marca_base" TEXT NOT NULL,
    "reglas_seguridad" TEXT NOT NULL,
    "planner_objetivo" TEXT NOT NULL,
    "planner_criterio_formato" TEXT NOT NULL,
    "planner_criterio_historias" TEXT NOT NULL,
    "writer_draft_estructura" TEXT NOT NULL,
    "writer_caption_estructura" TEXT NOT NULL,
    "story_estructura" TEXT NOT NULL,
    "instrucciones_extra_globales" TEXT,
    "instrucciones_extra_planner" TEXT,
    "instrucciones_extra_writer" TEXT,
    "instrucciones_extra_story" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "configuracion_editorial_pkey" PRIMARY KEY ("id_configuracion")
);

-- CreateIndex
CREATE UNIQUE INDEX "configuracion_editorial_clave_key" ON "configuracion_editorial"("clave");
