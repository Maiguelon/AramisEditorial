import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startEditorialTestApp } from "./support/editorial-test-app.mjs";

let app;
before(async () => { app = await startEditorialTestApp(); });
after(async () => { await app?.close(); });

const get = (path) => app.request(path);
const post = (path, body, status = 200) => app.request(path, { method: "POST", body, status });
const put = (path, body) => app.request(path, { method: "PUT", body });
const listPieces = (idPeriodo) => get(`/api/piezas-contenido?idPeriodo=${idPeriodo}`);
const createPeriod = (idPlanComercial, fechaInicio, estado) =>
  post("/api/periodos-editoriales", { idPlanComercial, fechaInicio, estado }, 201);

function clientData(name) {
  return {
    nombre: name,
    rubro: "software",
    lineamiento: { tono: "Claro", temas: "Funcionalidades", audiencia: "Clientes nuevos" },
  };
}

async function createFixture(name, quantities = { cantidadPosts: 2, cantidadReels: 1 }) {
  const { idCliente } = await post("/api/clientes", clientData(name), 201);
  const { idPlanComercial } = await post("/api/planes-comerciales", { idCliente, ...quantities }, 201);
  const { idPeriodo } = await createPeriod(idPlanComercial, "2026-04-01");
  return { idCliente, idPlanComercial, idPeriodo };
}

function applyPlan(input, operations, status = 200) {
  return post("/api/planner/apply", {
    input,
    provider: "stub",
    result: { summary: "Proposal reviewed in the integration test.", operations },
  }, status);
}

test("cockpit, clients and settings load, and client and settings edits persist", async () => {
  assert.ok((await get("/")).includes("Editorial"));
  assert.ok((await get("/clientes")).includes("Clients"));
  assert.match(await get("/configuracion"), /<h1>Settings<\/h1>/);

  assert.equal(typeof await post("/api/clientes", {}, 400), "string");
  const data = clientData("Studio Integration");
  const created = await post("/api/clientes", data, 201);
  const modified = { ...data, nombre: "Studio Updated", notasGenerales: "Fixture edit" };
  await put(`/api/clientes/${created.idCliente}`, modified);
  const reloaded = await get(`/api/clientes/${created.idCliente}`);
  assert.equal(reloaded.nombre, modified.nombre);
  assert.equal(reloaded.notasGenerales, modified.notasGenerales);
  assert.equal(reloaded.lineamiento.tono, data.lineamiento.tono);
  assert.ok((await get("/api/clientes")).some(({ idCliente }) => idCliente === created.idCliente));
  assert.ok((await get("/api/rubros")).some(({ rubro }) => rubro === data.rubro));

  const initial = await get("/api/configuracion-editorial");
  await put("/api/configuracion-editorial", { ...initial, instruccionesExtraStory: "Usar tres historias." });
  const settings = await get("/api/configuracion-editorial");
  assert.equal(settings.instruccionesExtraStory, "Usar tres historias.");
});

test("Planner preview, edited proposal, Writer, Stories, and review workflow", async () => {
  const { idCliente, idPlanComercial, idPeriodo } = await createFixture("Studio Planner");
  const plans = await get(`/api/planes-comerciales?idCliente=${idCliente}`);
  assert.deepEqual(plans.map((plan) => plan.idPlanComercial), [idPlanComercial]);
  const periods = await get(`/api/periodos-editoriales?idPlanComercial=${idPlanComercial}`);
  assert.deepEqual(periods.map((period) => period.idPeriodo), [idPeriodo]);

  const input = { mode: "initial_plan", idPeriodo };
  const preview = await post("/api/planner/run", { ...input, persist: false, provider: "stub" });
  assert.equal(preview.persisted, false);
  assert.equal(preview.result.operations.length, 3);
  assert.ok(preview.result.operations.every(({ action }) => action === "create_piece"));
  assert.deepEqual(await listPieces(idPeriodo), []);

  const operations = preview.result.operations.map((operation, index) =>
    index === 0 ? { ...operation, tituloTrabajo: "Título revisado", generateHistorias: true } : operation,
  );
  const applied = await applyPlan(input, operations);
  const plannedPieces = await listPieces(idPeriodo);
  assert.equal(plannedPieces.length, 3);
  assert.equal(applied.writerRuns.length, plannedPieces.length);
  assert.ok(applied.writerRuns.every(({ success }) => success));
  const revised = plannedPieces.find(({ tituloTrabajo }) => tituloTrabajo === "Título revisado");
  assert.ok(revised?.draft && revised.caption && revised.historias);
  assert.ok(applied.storyAdapterRuns.some(({ idPieza, success }) => idPieza === revised.idPieza && success));

  const writer = await post("/api/writer/run", {
    mode: "revise", idPieza: revised.idPieza, persist: false, provider: "stub", instructions: "Acortar el texto",
  });
  assert.match(writer.result.draft, /Acortar el texto/);
  assert.equal((await listPieces(idPeriodo)).find(({ idPieza }) => idPieza === revised.idPieza).draft, revised.draft);

  const story = await post("/api/story-adapter/run", {
    mode: "single_piece", idPieza: revised.idPieza, persist: true, provider: "stub", instructions: "Reservar por mensaje",
  });
  assert.match(story.piece.historias, /Reservar por mensaje/i);
  assert.equal((await listPieces(idPeriodo)).find(({ idPieza }) => idPieza === revised.idPieza).historias, story.piece.historias);

  const beforeReview = await get("/api/piezas-contenido/pendientes");
  assert.ok(beforeReview.pendingPeriods.some((period) => period.idPeriodo === idPeriodo && period.piezasPendientes === 3));
  for (const { idPieza } of plannedPieces) {
    await put(`/api/piezas-contenido/${idPieza}`, { estado: "lista_interna", caption: "Caption revisado" });
  }
  const afterReview = await get("/api/piezas-contenido/pendientes");
  assert.ok(afterReview.completedPeriods.some((period) => period.idPeriodo === idPeriodo && period.piezasRevisadas === 3));
  assert.ok(afterReview.pendingTasks.every((task) => task.periodo.idPeriodo !== idPeriodo));
  assert.ok((await listPieces(idPeriodo)).every((piece) => piece.caption === "Caption revisado"));
});

test("Orchestrator starts a period and applies a client input only once", async () => {
  const { idCliente, idPlanComercial, idPeriodo } = await createFixture("Studio Orchestrator");
  const runEvent = (event) => post("/api/orquestador/run", { ...event, plannerProvider: "stub" });

  const started = await runEvent({ eventType: "period_started", idPeriodo });
  assert.equal(started.skipped, false);
  assert.equal(started.resolvedPlan.mode, "initial_plan");
  assert.equal((await listPieces(idPeriodo)).length, 3);
  assert.equal((await runEvent({ eventType: "period_started", idPeriodo })).skipped, true);

  const { idInput } = await post("/api/inputs-manuales", {
    idCliente, tipoInput: "modificar", detalle: "Cambiar el enfoque", origen: "Cliente", fechaInput: "2026-04-07",
  }, 201);
  assert.ok((await get(`/api/inputs-manuales?idCliente=${idCliente}&aplicado=false`)).some((input) => input.idInput === idInput));
  const event = { eventType: "input_created", idInput };
  const handled = await runEvent(event);
  assert.equal(handled.resolvedPlan.idPeriodo, idPeriodo);
  assert.equal(handled.plannerExecution.appliedInputId, idInput);
  assert.ok((await get(`/api/inputs-manuales?idCliente=${idCliente}&aplicado=true`)).some((input) => input.idInput === idInput));
  assert.equal((await runEvent(event)).skipped, true);

  const closed = await createPeriod(idPlanComercial, "2026-05-01", "cerrado");
  assert.equal((await runEvent({ eventType: "period_started", idPeriodo: closed.idPeriodo })).skipped, true);
  assert.deepEqual(await listPieces(closed.idPeriodo), []);
});

test("applying a mixed-period proposal rejects all its operations and does not consume unrelated input", async () => {
  const target = await createFixture("Studio Target");
  const other = await createFixture("Studio Unrelated");
  const { idPeriodo: alternatePeriod } = await createPeriod(target.idPlanComercial, "2026-05-01");
  const foreignPiece = await post("/api/piezas-contenido", {
    idPeriodo: other.idPeriodo, tipoPieza: "post", tituloTrabajo: "Keep me",
  }, 201);
  const newPiece = { action: "create_piece", tipoPieza: "post", tituloTrabajo: "Do not write", reason: "Test", generateHistorias: false };
  const input = { mode: "replan", idPeriodo: target.idPeriodo };
  await applyPlan(input, [newPiece, {
    action: "mark_discarded", pieceId: foreignPiece.idPieza, reason: "Wrong period",
  }], 400);
  assert.deepEqual(await listPieces(target.idPeriodo), []);
  assert.deepEqual(await listPieces(other.idPeriodo), [foreignPiece]);

  for (const foreignInput of [other, { idCliente: target.idCliente, idPeriodo: alternatePeriod }]) {
    const { idInput } = await post("/api/inputs-manuales", {
      ...foreignInput, tipoInput: "modificar", detalle: "Cambiar texto", origen: "Cliente", fechaInput: "2026-04-07",
    }, 201);
    await applyPlan({ ...input, idInput }, [newPiece], 400);
    assert.deepEqual(await listPieces(target.idPeriodo), []);
    const pendingInputs = await get(`/api/inputs-manuales?idCliente=${foreignInput.idCliente}&aplicado=false`);
    assert.ok(pendingInputs.some((pending) => pending.idInput === idInput));
  }
});

test("repeated complete replans preserve an active piece even with the same replacement title", async () => {
  const { idPeriodo } = await createFixture("Studio Full Replan", { cantidadPosts: 1, cantidadReels: 0 });
  const original = await post("/api/piezas-contenido", {
    idPeriodo, tipoPieza: "post", tituloTrabajo: "Repeatable title",
  }, 201);
  let active = original;
  for (let index = 0; index < 2; index++) {
    const discard = { action: "mark_discarded", pieceId: active.idPieza, reason: "Redo period" };
    const replacement = {
      action: "create_piece", replacementForPieceId: active.idPieza, tipoPieza: "post",
      tituloTrabajo: original.tituloTrabajo, reason: "Replacement", generateHistorias: false,
    };
    const input = { mode: "replan", idPeriodo };
    if (index === 0) {
      await applyPlan(input, [discard, replacement]);
    } else {
      await Promise.all([
        applyPlan(input, [replacement, discard]),
        applyPlan(input, [replacement, discard]),
      ]);
    }
    const pieces = await listPieces(idPeriodo);
    const drafts = pieces.filter((piece) => piece.estado.estado === "draft");
    assert.equal(pieces.length, index + 2);
    assert.equal(drafts.length, 1);
    assert.notEqual(drafts[0].idPieza, active.idPieza);
    assert.equal(pieces.find(({ idPieza }) => idPieza === active.idPieza).estado.estado, "descartada");
    active = drafts[0];
  }

  await applyPlan({ mode: "replan", idPeriodo }, [
    { action: "mark_discarded", pieceId: active.idPieza, reason: "Discard the last active piece" },
  ]);
  const preview = await post("/api/planner/run", {
    mode: "initial_plan", idPeriodo, persist: false, provider: "stub",
  });
  assert.deepEqual(preview.result.operations.map(({ action }) => action), ["create_piece"]);
});
