// Base exclusiva de pruebas; nunca conecta a la base configurada en .env.
import test from "node:test";
import assert from "node:assert/strict";
import mysql from "mysql2/promise";

const database = `aguaschol_entregas_test_${process.pid}`;
Object.assign(process.env, {
  DB_HOST: "127.0.0.1", DB_PORT: process.env.ENTREGAS_TEST_PORT || "3317", DB_USER: "root",
  DB_PASSWORD: process.env.ENTREGAS_TEST_PASSWORD || "entregas-local-qa", DB_NAME: database,
  USE_MEMORY_DB: "false", DB_AUTO_START: "false", AUTH_PASSWORD: "entregas-local-qa",
  ENTREGAS_TIMEZONE: "America/Tegucigalpa", ENTREGAS_RECORDATORIO_HORA: "12:00",
  ENTREGAS_PREAVISO_HORA: "16:30", ENTREGAS_FIN_JORNADA: "17:00", TELEGRAM_BOT_TOKEN: ""
});
const db = await import("../config/db.js");
const service = await import("./entregasService.js");
const { enviarRecordatoriosEntregas, jornadaEntregas } = await import("./entregasReminderService.js");
const { addDays } = await import("./entregasRules.js");
const reports = await import("./entregasReportService.js");

test("MySQL real: permisos, cierre concurrente, correcciones, recordatorios y reportes", async () => {
  let pool;
  try {
    await db.ensureDatabaseReady();
    pool = db.getPool();
    const [[adminRow]] = await pool.query("SELECT id FROM app_users WHERE username = 'admin'");
    const admin = { id: adminRow.id, role: "admin", full_name: "Administrador QA" };
    const users = [];
    for (const [username, role] of [["tecnico_qa", "validadora_campo"], ["otro_qa", "transport"], ["gestor_qa", "operator"]]) {
      const [result] = await pool.query("INSERT INTO app_users (username, full_name, email, role, password_hash, is_active) VALUES (?, ?, ?, ?, 'qa', 1)", [username, username, `${username}@example.test`, role]);
      users.push({ id: result.insertId, role, full_name: username });
    }
    const [tecnico, otro, gestor] = users;
    const persona = await service.createPersonal({ nombre_completo: "María Hernández", tipo_personal: "TECNICO", user_id: tecnico.id, activo: true }, admin);
    const jose = await service.createPersonal({ nombre_completo: "José Martínez", tipo_personal: "TECNICO", user_id: otro.id, activo: true }, admin);
    await assert.rejects(service.createPersonal({ nombre_completo: "No permitido" }, gestor), { status: 403 });
    const hoy = jornadaEntregas().fecha;
    const lote = await service.createLote({ responsable_id: persona.id, fecha: hoy, barrio_nombre: "BO. EL CENTRO", tipo_documento: "FACTURA", total_asignadas: 10 }, admin);
    await assert.rejects(service.getLoteDetail(lote.id, otro), { status: 403 });
    assert.equal((await service.listLotes({}, otro)).total, 0);
    assert.equal((await service.getLoteDetail(lote.id, tecnico)).id, lote.id);
    assert.equal((await service.getResumen({ fecha_desde: hoy, fecha_hasta: hoy }, admin)).entregadas, 0);
    await assert.rejects(service.createLote({ ...lote, total_asignadas: 2.5 }, admin));
    await assert.rejects(service.updateLote(lote.id, { estado: "CERRADO" }, admin));
    await assert.rejects(service.cerrarLote(lote.id, { total_sobrantes: 1, forzar_cierre: true }, admin));
    await assert.rejects(service.cerrarLote(lote.id, { total_sobrantes: 0.5 }, tecnico));
    await assert.rejects(service.cerrarLote(lote.id, { total_sobrantes: 11 }, tecnico));
    await assert.rejects(service.cerrarLote(lote.id, { total_sobrantes: 0 }, otro), { status: 403 });
    await service.updateLote(lote.id, { observacion_responsable: "Recorrido interrumpido por lluvia" }, tecnico);
    const [[nota]] = await pool.query("SELECT COUNT(*) AS total FROM audit_logs WHERE entity_type = 'entrega' AND entity_id = ? AND action = 'LOTE_EDITADO'", [String(lote.id)]);
    assert.equal(nota.total, 1);
    const noon = new Date(`${hoy}T18:00:00Z`);
    assert.equal(await enviarRecordatoriosEntregas(noon), 1);
    assert.equal(await enviarRecordatoriosEntregas(noon), 0);
    const concurrent = await Promise.all([enviarRecordatoriosEntregas(new Date(`${hoy}T22:30:00Z`)), enviarRecordatoriosEntregas(new Date(`${hoy}T22:30:00Z`))]);
    assert.equal(concurrent.reduce((a, b) => a + b, 0), 1);
    assert.equal(await enviarRecordatoriosEntregas(new Date(`${hoy}T23:00:00Z`)), 1);
    const nextDay = new Date(`${addDays(hoy, 1)}T14:00:00Z`);
    assert.equal(await enviarRecordatoriosEntregas(nextDay), 3); // responsable, admin y gestor
    assert.equal(await enviarRecordatoriosEntregas(nextDay), 0);
    const [[unread]] = await pool.query("SELECT COUNT(*) AS total FROM user_profile_messages WHERE recipient_user_id = ? AND read_at IS NULL", [tecnico.id]);
    assert.equal(unread.total, 1);
    const withDetail = await service.createNoEntregadas(lote.id, { items: [{ numero_abonado: "10001", motivo: "CASA_CERRADA" }, { numero_abonado: "10002", motivo: "CASA_CERRADA" }] }, tecnico);
    const consulta={sugerir:"1",campo:"abonado",prefijo:"1000",lote:lote.id+1};
    assert.deepEqual((await service.listNoEntregadas(consulta,tecnico)).map(f=>f.numero_abonado),["10002","10001"]);
    assert.deepEqual(await service.listNoEntregadas({...consulta,lote:lote.id},tecnico),[]);
    assert.deepEqual(await service.listNoEntregadas(consulta,otro),[]);
    await assert.rejects(service.updateLote(lote.id, { total_asignadas: 1 }, admin));
    const attempts = await Promise.allSettled([service.cerrarLote(lote.id, { total_sobrantes: 2 }, tecnico), service.cerrarLote(lote.id, { total_sobrantes: 2 }, tecnico)]);
    assert.equal(attempts.filter((item) => item.status === "fulfilled").length, 1);
    const cerrado = await service.getLoteDetail(lote.id, tecnico);
    assert.equal(cerrado.total_entregadas, 8);
    assert.equal(cerrado.closed_by, tecnico.id);
    assert.ok(cerrado.closed_at);
    assert.equal(await enviarRecordatoriosEntregas(nextDay), 0);
    const [[resolved]] = await pool.query("SELECT COUNT(*) AS total FROM user_profile_messages WHERE read_at IS NULL");
    assert.equal(resolved.total, 0);
    await assert.rejects(service.deleteNoEntregada(withDetail.no_entregadas[0].id, tecnico), { status: 403 });
    await service.registrarIntento(withDetail.no_entregadas[0].id, { resultado: "ENTREGADO", fecha: hoy }, tecnico);
    assert.equal((await service.getNoEntregadaDetail(withDetail.no_entregadas[0].id, tecnico)).estado, "REENTREGADA");
    await assert.rejects(service.createNoEntregadas(lote.id, { items: [{ numero_abonado: "10003", motivo: "OTRO", observacion: "Prueba" }] }, tecnico));
    await service.createNoEntregadas(lote.id, { correccion_admin: true, items: [{ numero_abonado: "10003", motivo: "OTRO", observacion: "Prueba" }] }, admin);
    assert.equal((await service.getLoteDetail(lote.id, admin)).total_sobrantes, 3);
    // Saldo del padrón y avisos al técnico: administración y Gerencia sí; el técnico no ve montos.
    const padron = await import("./claveLookupService.js");
    const padronPrevio = padron.getMasterRecords();
    padron.activateMasterRecordsInMemory([
      { clave_catastral: "05-12-003-01", abonado: "10001", valor: 300, intereses: 50 },
      { clave_catastral: "05-12-003-02", abonado: "10002", valor: 200, intereses: 75.5 }
    ]);
    const [gerenteRow] = await pool.query("INSERT INTO app_users (username, full_name, email, role, password_hash, is_active) VALUES ('gerente_qa', 'Gerente QA', 'gerente_qa@example.test', 'gerente', 'qa', 1)");
    const gerente = { id: gerenteRow.insertId, role: "gerente", full_name: "Gerente QA" };
    assert.deepEqual((await service.getLoteDetail(lote.id, gerente)).saldo_sobrantes, { cuentas: 3, con_saldo: 2, sin_padron: 1, capital: 500, mora: 125.5, total: 625.5, total_pendiente: 275.5 });
    const vistaTecnico = await service.getLoteDetail(lote.id, tecnico);
    assert.equal(vistaTecnico.saldo_sobrantes, undefined);
    assert.equal(vistaTecnico.no_entregadas[0].saldo, undefined);
    assert.equal((await service.listLotes({}, admin)).items.find((item) => item.id === lote.id).saldo_sobrantes.total, 625.5);
    assert.equal((await service.listNoEntregadas({ q: "10002" }, gerente)).items[0].saldo.mora, 75.5);
    const pendiente = withDetail.no_entregadas[1];
    await assert.rejects(service.avisarTecnicoDocumento(pendiente.id, { plantilla: "ENTREGAR_HOY" }, gestor), { status: 403 });
    await assert.rejects(service.avisarTecnicoDocumento(pendiente.id, { plantilla: "ENTREGAR_HOY" }, { ...gerente, preview: {} }), { status: 403 });
    await assert.rejects(service.avisarTecnicoDocumento(pendiente.id, { plantilla: "OTRO" }, gerente), /mínimo 5/);
    const avisado = await service.avisarTecnicoDocumento(pendiente.id, { plantilla: "EN_PERSONA", nota: "Hoy mismo" }, gerente);
    assert.equal(avisado.avisos.length, 1);
    assert.equal(avisado.avisos[0].leido, false);
    assert.doesNotMatch(avisado.avisos[0].body, /275|75\.5/);
    const [[mensaje]] = await pool.query("SELECT recipient_user_id FROM user_profile_messages WHERE id = ?", [avisado.avisos[0].id]);
    assert.equal(mensaje.recipient_user_id, tecnico.id);
    assert.equal((await service.getNoEntregadaDetail(pendiente.id, tecnico)).avisos.length, 1);
    if (padronPrevio.length) padron.activateMasterRecordsInMemory(padronPrevio);
    const report = await reports.generarReporteSemanal({ fecha_inicio: hoy, fecha_fin: hoy }, admin);
    const snapshot = JSON.stringify(report.snapshot);
    assert.equal((await service.getLoteDetail(lote.id, admin)).estado, "REVISADO");
    await assert.rejects(service.registrarIntento(withDetail.no_entregadas[1].id, { resultado: "ENTREGADO" }, tecnico));
    await service.updateLote(lote.id, { observacion_inicial: "Cambio posterior" }, admin);
    assert.equal(JSON.stringify((await reports.getReporteSemanal(report.id, admin)).snapshot), snapshot);
    for (let i = 0; i < 14; i++) await service.createLote({ responsable_id: persona.id, fecha: i < 2 ? addDays(hoy, -2) : hoy, barrio_nombre: i % 2 ? "BO. LA LIBERTAD" : "COL. JULIO MIDENCE", tipo_documento: i % 2 ? "NOTA_COBRO" : "FACTURA", total_asignadas: 30 + i }, admin);
    const page = await service.listLotes({ limit: 2 }, admin);
    assert.equal(page.items.length, 2);
    assert.equal(page.total, 15);
    assert.equal(page.resumen.total, 15);
    assert.equal(page.resumen.abiertos, 14);
    assert.equal((await service.listLotes({ estado: "ABIERTO", fecha_hasta: addDays(hoy, -1) }, admin)).total, 2);
    assert.equal((await service.listNoEntregadas({ q: "10003", sin_intentos: "1" }, admin)).total, 1);
    // Una vez emitido el informe, sus cifras siguen congeladas.
    assert.equal(JSON.stringify((await reports.getReporteSemanal(report.id, admin)).snapshot), snapshot);
    // Marcha atras administrativa: reabrir para corregir, borrar lo cargado por error.
    const errado = await service.createLote({ responsable_id: persona.id, fecha: hoy, barrio_nombre: "BO. EL CENTRO", tipo_documento: "FACTURA", total_asignadas: 5 }, admin);
    await assert.rejects(service.deleteLote(errado.id, { motivo: "eh" }, admin));
    await assert.rejects(service.deleteLote(errado.id, { motivo: "Cargado por error" }, gestor), { status: 403 });
    await service.cerrarLote(errado.id, { total_sobrantes: 0 }, admin);
    await assert.rejects(service.deleteLote(errado.id, { motivo: "Cargado por error" }, admin), { status: 409 });
    await assert.rejects(service.reabrirLote(errado.id, { motivo: "Cierre equivocado" }, tecnico), { status: 403 });
    const reabierto = await service.reabrirLote(errado.id, { motivo: "Cierre equivocado en campo" }, admin);
    assert.equal(reabierto.estado, "ABIERTO");
    assert.equal(reabierto.closed_by, null);
    await assert.rejects(service.reabrirLote(errado.id, { motivo: "Ya quedó abierto" }, admin), { status: 409 });
    assert.equal((await service.updateLote(errado.id, { total_asignadas: 7 }, admin)).total_asignadas, 7);
    assert.equal((await service.deleteLote(errado.id, { motivo: "Lote duplicado por error" }, admin)).deleted, true);
    await assert.rejects(service.getLoteDetail(errado.id, admin), { status: 404 });
    // Un lote ya revisado tambien vuelve atras: el informe emitido no se toca.
    assert.equal((await service.reabrirLote(lote.id, { motivo: "Corrección posterior al informe" }, admin)).estado, "ABIERTO");
    assert.equal(JSON.stringify((await reports.getReporteSemanal(report.id, admin)).snapshot), snapshot);
    const [[trazas]] = await pool.query("SELECT COUNT(*) AS total FROM audit_logs WHERE entity_type = 'entrega' AND action IN ('LOTE_REABIERTO', 'LOTE_ELIMINADO')");
    assert.equal(trazas.total, 3);
    const duplicado = await service.createLote({ responsable_id: persona.id, fecha: hoy, barrio_nombre: "BO. EL CENTRO", tipo_documento: "FACTURA", total_asignadas: 5 }, admin);
    const borrado = { motivo: "Registro duplicado", estado_esperado: "CERRADO" };
    await assert.rejects(service.deleteLote(duplicado.id, borrado, admin), { status: 409 });
    await service.cerrarLote(duplicado.id, { total_sobrantes: 0 }, admin);
    await assert.rejects(service.deleteLote(duplicado.id, borrado, gestor), { status: 403 });
    await assert.rejects(service.deleteLote(duplicado.id, { ...borrado, estado_esperado: "ABIERTO" }, admin), { status: 409 });
    assert.equal((await service.deleteLote(duplicado.id, borrado, admin)).deleted, true);
    await assert.rejects(service.getLoteDetail(duplicado.id, admin), { status: 404 });
    // Barrios ordenados por sobrante, con la tasa sobre lo asignado.
    const conBarrios = await service.getResumen({ fecha_desde: addDays(hoy, -7), fecha_hasta: hoy }, admin);
    assert.ok(conBarrios.por_barrio.length >= 2);
    assert.ok(conBarrios.por_barrio[0].sobrantes >= conBarrios.por_barrio[1].sobrantes);
    // "BO. EL CENTRO" escrito a mano se guarda con el codigo y el nombre del catalogo.
    const centro = conBarrios.por_barrio.find((fila) => fila.barrio_codigo === "14");
    assert.equal(centro.barrio_nombre, "Barrio El Centro");
    assert.equal(centro.sobrantes, 3);
    assert.equal(centro.asignadas, 10);
    assert.equal(centro.tasa_sobrante, 30);
    // Un barrio sin sobrantes aparece igual, en cero, no desaparece del ranking.
    const libertad = conBarrios.por_barrio.find((fila) => fila.barrio_codigo === "24");
    assert.equal(libertad.sobrantes, 0);
    assert.ok(libertad.asignadas > 0);

    // Ciclo mensual: al emitirse las facturas nuevas, los pendientes del ciclo
    // anterior quedan sin efecto, pero las cifras del lote cerrado NO se mueven.
    const previo = await service.createLote({ responsable_id: persona.id, fecha: addDays(hoy, -20), barrio_nombre: "BO. EL CENTRO", tipo_documento: "FACTURA", total_asignadas: 6 }, admin);
    await service.createNoEntregadas(previo.id, { items: [{ numero_abonado: "20001", motivo: "CASA_CERRADA" }, { numero_abonado: "20002", motivo: "CASA_CERRADA" }] }, admin);
    await service.cerrarLote(previo.id, { total_sobrantes: 2 }, admin);
    const antes = await service.getLoteDetail(previo.id, admin);
    assert.equal(antes.total_entregadas, 4);
    assert.equal(antes.total_sobrantes, 2);

    await assert.rejects(service.cerrarCicloEntregas({ motivo: "Emisión de octubre" }, gestor), { status: 403 });
    await assert.rejects(service.cerrarCicloEntregas({ motivo: "no" }, admin));
    await assert.rejects(service.cerrarCicloEntregas({ motivo: "Emisión futura", fecha_corte: addDays(hoy, 1) }, admin));
    const ciclo = await service.cerrarCicloEntregas({ motivo: "Emisión de facturas del mes nuevo", fecha_corte: addDays(hoy, -1) }, admin);
    assert.ok(ciclo.documentos_vencidos >= 2);
    assert.equal(ciclo.fecha_inicio, hoy);
    await assert.rejects(service.cerrarCicloEntregas({ motivo: "Corte repetido", fecha_corte: addDays(hoy, -1) }, admin), { status: 409 });

    // La foto del lote cerrado es exactamente la misma despues del corte.
    const despues = await service.getLoteDetail(previo.id, admin);
    assert.equal(despues.total_entregadas, antes.total_entregadas);
    assert.equal(despues.total_sobrantes, antes.total_sobrantes);
    assert.equal(despues.no_entregadas.every((item) => item.estado === "VENCIDA"), true);
    // Y salen de la cola de seguimiento, sin admitir nuevos intentos.
    assert.equal((await service.listNoEntregadas({ estado: "PENDIENTE", fecha_hasta: addDays(hoy, -1) }, admin)).total, 0);
    assert.equal((await service.listNoEntregadas({ estado: "VENCIDA" }, admin)).total, ciclo.documentos_vencidos);
    await assert.rejects(service.registrarIntento(despues.no_entregadas[0].id, { resultado: "ENTREGADO" }, admin));
    // El informe ya emitido tampoco se movio.
    assert.equal(JSON.stringify((await reports.getReporteSemanal(report.id, admin)).snapshot), snapshot);
    assert.equal((await service.getEntregasConfig(admin)).ciclo.ultimo_corte.fecha_corte, addDays(hoy, -1));
    // Personal sin usuario: cualquier técnico con usuario guarda sus lotes, y solo
    // en un barrio que el reparto le dio a ese responsable.
    const { listBarrioCodes } = await import("./barrioCodeService.js");
    const [barrioA, barrioB] = (await listBarrioCodes()).filter((item) => item.activo && item.codigo);
    const sinUsuario = await service.createPersonal({ nombre_completo: "Pedro Sin Usuario", tipo_personal: "TECNICO", activo: true }, admin);
    await pool.query("INSERT INTO entrega_reparto_barrios (barrio_codigo, responsable_id) VALUES (?, ?), (?, ?)", [barrioA.codigo, sinUsuario.id, barrioB.codigo, persona.id]);
    const configTecnico = await service.getEntregasConfig(tecnico);
    assert.equal(configTecnico.permissions.can_create_lote, true);
    assert.deepEqual(configTecnico.barrios_por_responsable[sinUsuario.id], [String(barrioA.codigo)]);
    assert.deepEqual(configTecnico.barrios_por_responsable[persona.id], [String(barrioB.codigo)]);
    assert.equal(configTecnico.barrios_por_responsable[jose.id], undefined);
    assert.equal((await service.getEntregasConfig(admin)).barrios_por_responsable, null);
    assert.deepEqual((await service.listPersonal({}, tecnico)).map((item) => item.id).sort(), [persona.id, sinUsuario.id].sort());
    const loteSinUsuario = { responsable_id: sinUsuario.id, fecha: hoy, tipo_documento: "FACTURA", total_asignadas: 5 };
    await assert.rejects(service.createLote({ ...loteSinUsuario, barrio_codigo: barrioB.codigo }, tecnico), { status: 403 });
    await assert.rejects(service.createLote({ ...loteSinUsuario, responsable_id: jose.id, barrio_codigo: barrioA.codigo }, tecnico), { status: 403 });
    await assert.rejects(service.createLote({ ...loteSinUsuario, responsable_id: persona.id, barrio_codigo: barrioA.codigo }, tecnico), { status: 403 });
    const delOtro = await service.createLote({ ...loteSinUsuario, barrio_codigo: barrioA.codigo }, tecnico);
    assert.equal((await service.getLoteDetail(delOtro.id, otro)).id, delOtro.id);
    assert.ok((await service.listLotes({ fecha_desde: hoy, fecha_hasta: hoy }, tecnico)).items.some((item) => item.id === delOtro.id));
    assert.equal((await service.cerrarLote(delOtro.id, { total_sobrantes: 0 }, tecnico)).estado, "CERRADO");
    // La oficina no queda limitada por el reparto.
    assert.ok((await service.createLote({ ...loteSinUsuario, barrio_codigo: barrioB.codigo }, gestor)).id);
    // Avance del mes: los barrios del reparto y su estado en el ciclo, contra MySQL real.
    const avanceMes = await service.getAvanceMes(admin);
    assert.ok(avanceMes.total >= 1);
    assert.equal(avanceMes.entregados + avanceMes.en_curso + avanceMes.pendientes, avanceMes.total);
    assert.ok(avanceMes.barrios.every((fila) => ["entregado", "en_curso", "pendiente"].includes(fila.estado) && fila.responsable_nombre));
    await assert.rejects(service.getAvanceMes(otro), { status: 403 });
    // Total de facturas de un barrio corregido a mano: cambia el cuadre y el avance hasta quitarlo.
    const { corregirTotalBarrio, listCuadre, quitarTotalBarrio } = await import("./entregasCuadreService.js");
    const conCuadre = (await listCuadre(admin)).tecnicos.flatMap((grupo) => grupo.barrios).find((fila) => avanceMes.barrios.some((barrio) => barrio.codigo === fila.codigo));
    const enCuadre = async () => (await listCuadre(admin)).tecnicos.flatMap((grupo) => grupo.barrios).find((fila) => fila.codigo === conCuadre.codigo);
    const enAvance = async () => (await service.getAvanceMes(admin)).barrios.find((fila) => fila.codigo === conCuadre.codigo);
    await assert.rejects(corregirTotalBarrio(conCuadre.codigo, { facturas: 5 }, gestor), { status: 403 });
    await assert.rejects(corregirTotalBarrio(conCuadre.codigo, { facturas: 0 }, admin), { status: 400 });
    await assert.rejects(corregirTotalBarrio("99999", { facturas: 5 }, admin), { status: 404 });
    await corregirTotalBarrio(conCuadre.codigo, { facturas: 7777, nota: "Venían repetidas" }, admin);
    const corregido = await enCuadre();
    assert.deepEqual([corregido.facturas, corregido.automatico, corregido.corregido.nota, corregido.corregido.por], [7777, conCuadre.facturas, "Venían repetidas", "Administrador QA"]);
    assert.equal((await enAvance()).total.corregido.facturas, 7777);
    await quitarTotalBarrio(conCuadre.codigo, { ...gestor, role: "reclamos" });
    assert.equal((await enCuadre()).facturas, conCuadre.facturas);
    assert.equal((await enAvance()).total.corregido, null);
    // Completado: con sus barrios cerrados hay un solo aviso por ciclo, aunque se corrija un lote.
    const enSusBarrios = (await pool.query("SELECT id FROM entrega_lotes WHERE barrio_codigo = ? AND estado = 'ABIERTO'", [barrioB.codigo]))[0];
    for (const { id } of enSusBarrios) await service.cerrarLote(id, { total_sobrantes: 0 }, admin);
    const avisosCompletado = async () => (await pool.query("SELECT COUNT(*) AS total FROM entrega_recordatorios WHERE fase = 'COMPLETADO'"))[0][0].total;
    const completos = (await service.getAvanceMes(admin)).completados;
    assert.deepEqual(completos.map((fila) => fila.responsable_id).sort(), [persona.id, sinUsuario.id].sort());
    assert.equal(await avisosCompletado(), 2);
    await service.reabrirLote(enSusBarrios[0].id, { motivo: "Prueba de corrección" }, admin);
    assert.equal((await service.getAvanceMes(admin)).completados.length, 1);
    await service.cerrarLote(enSusBarrios[0].id, { total_sobrantes: 0 }, admin);
    assert.equal(await avisosCompletado(), 2);
    assert.deepEqual((await service.getAvanceMes(admin)).completados, completos);
    // Difusión: cada "Completado" le llega al resto del equipo una sola vez y felicita a quien terminó.
    const { difundir, getDifusion } = await import("./difusionService.js");
    const copias = async (id) => (await pool.query("SELECT m.id, m.body FROM difusion_avisos d INNER JOIN user_profile_messages m ON m.id = d.message_id WHERE m.recipient_user_id = ? ORDER BY m.id", [id]))[0];
    for (const { id } of users) assert.equal((await copias(id)).filter(({ body }) => body.startsWith("Nuevo ciclo")).length, 1);
    for (const { id } of users) assert.equal((await copias(id)).length, 3);
    assert.equal((await copias(tecnico.id)).filter(({ body }) => body.startsWith("¡Felicidades, María Hernández!")).length, 1);
    assert.equal((await copias(otro.id)).filter(({ body }) => body.startsWith("¡Felicidades")).length, 0);
    // Administración ya recibe su propio "Completado", que abre el lote: por difusión solo el nuevo ciclo.
    assert.deepEqual((await copias(admin.id)).map(({ body }) => body.slice(0, 11)), ["Nuevo ciclo"]);
    // Los perfiles que no son de campo también la reciben.
    const deOficina = [];
    for (const role of ["gerente", "comercializacion"]) {
      const [fila] = await pool.query("INSERT INTO app_users (username, full_name, email, role, password_hash, is_active) VALUES (?, ?, ?, ?, 'qa', 1)", [`${role}_dif`, `${role}_dif`, `${role}_dif@example.test`, role]);
      deOficina.push(fila.insertId);
    }
    const envios = await Promise.allSettled([difundir({ body: "Reunión a las 7" }, admin), difundir({ body: "Reunión a las 7" }, admin)]);
    assert.deepEqual(envios.map((envio) => envio.status).sort(), ["fulfilled", "rejected"]);
    assert.equal(envios.find((envio) => envio.reason).reason.status, 409);
    await assert.rejects(difundir({ body: "Hola a todos" }, gestor), { status: 403 });
    await assert.rejects(getDifusion({ ...admin, preview: true }), { status: 403 });
    const { getProfile, markProfileMessageRead } = await import("./profileService.js");
    const recibido = (await getProfile({ authUser: tecnico })).messages.find((mensaje) => mensaje.body === "Reunión a las 7");
    assert.equal(recibido.difusion, true);
    // Quien escribe ve una sola copia, ya leída; no cuenta entre los destinatarios (más abajo).
    const propias = (await getProfile({ authUser: admin })).messages.filter((mensaje) => mensaje.body === "Reunión a las 7");
    assert.deepEqual(propias.map((mensaje) => [mensaje.titulo, mensaje.detalle, mensaje.difusion, Boolean(mensaje.read_at), mensaje.recipient_user_id]), [["Enviaste a todo el equipo", "Reunión a las 7", true, true, admin.id]]);
    const { avisosPersonales } = await import("./profileService.js");
    for (const id of deOficina) {
      const [aviso] = await avisosPersonales(id);
      assert.deepEqual([aviso.body, Boolean(aviso.difusion)], ["Reunión a las 7", true]);
    }
    // Quitar de la campana: lo que es para todos no sale sin "Entendido"; lo ajeno, nunca.
    const { quitarAvisos } = await import("./profileService.js");
    const { emitProfileMessage } = await import("./profileRealtimeService.js");
    const suyo = async (id) => (await getProfile({ authUser: tecnico })).messages.find((mensaje) => mensaje.id === id);
    assert.equal((await quitarAvisos({ authUser: tecnico, ids: [recibido.id] })).quitados, 0);
    const [propio] = await pool.query("INSERT INTO user_profile_messages (sender_user_id, recipient_user_id, body) VALUES (?, ?, 'Nueva inspección asignada\\nINS-2099-0001\\nBarrio')", [admin.id, tecnico.id]);
    emitProfileMessage({ id: propio.insertId, sender_user_id: admin.id, recipient_user_id: tecnico.id, body: "x", push: { title: "Te asignaron una inspección", body: "Barrio" } });
    for (let i = 0; i < 40 && !(await suyo(propio.insertId)).titulo; i += 1) await new Promise((listo) => setTimeout(listo, 25));
    const corto = await suyo(propio.insertId);
    assert.deepEqual([corto.titulo, corto.detalle, corto.inspeccion_id, corto.quitado], ["Te asignaron una inspección", "Barrio", null, false]);
    assert.equal((await quitarAvisos({ authUser: otro, ids: [propio.insertId] })).quitados, 0);
    assert.equal((await quitarAvisos({ authUser: tecnico, ids: [propio.insertId, propio.insertId] })).quitados, 1);
    const fuera = await suyo(propio.insertId);
    assert.deepEqual([fuera.quitado, Boolean(fuera.read_at)], [true, true]);
    assert.equal(Boolean((await avisosPersonales(tecnico.id)).find(({ id }) => id === propio.insertId).quitado), true);
    await quitarAvisos({ authUser: tecnico, ids: [propio.insertId], quitado: false });
    assert.equal((await suyo(propio.insertId)).quitado, false);
    await assert.rejects(quitarAvisos({ authUser: tecnico, ids: [] }), { status: 400 });
    await pool.query("DELETE FROM user_profile_messages WHERE id = ?", [propio.insertId]);
    await markProfileMessageRead({ authUser: tecnico, messageId: recibido.id });
    assert.equal((await quitarAvisos({ authUser: tecnico, ids: [recibido.id] })).quitados, 1);
    const { recientes, tecnicos } = await getDifusion(admin);
    assert.equal(tecnicos.length, 6); // los tres de campo, dos de oficina y la gerencia creada arriba
    assert.deepEqual([recientes[0].destinatarios, recientes[0].leidos, recientes[0].faltan.length], [6, 1, 5]);
    await pool.query("DELETE FROM app_users WHERE id IN (?)", [deOficina]);
    const { getMiDia } = await import("./miDiaService.js");
    const { completados } = await getMiDia({}, tecnico);
    assert.equal(completados.primeros.length, 2);
    assert.equal(completados.propio.nombre, "María Hernández");
    const {expedienteClave,agregarReclamos}=await import("./expedienteClave.js");
    const clave="91-22-03-04";
    const [alta]=await pool.query("INSERT INTO inmuebles_clandestinos(clave_catastral,clave_norm,accion_inspeccion,comentarios) VALUES (?,?,'','')",[clave,clave]);
    const [[ficha]]=await pool.query("SELECT * FROM inmuebles_clandestinos WHERE id=?",[alta.insertId]);
    assert.equal(ficha.conexion_agua,"Por verificar");
    await pool.query("INSERT INTO historial_estados(entidad_tipo,entidad_id,estado_nuevo) VALUES ('ficha',?,'visit')",[ficha.id]);
    await pool.query("INSERT INTO banco_clandestinos(origen_ref,clave_catastral,asignado_a) VALUES ('qa-expediente',?,?)",[clave,tecnico.id]);
    await pool.query(`INSERT INTO entrega_reclamos(clave_catastral,motivo,estado) VALUES
      ('91-22-003-4','OTRO','SIN_RESPUESTA'),('91-22-03-04','OTRO','CERRADO'),('91-22-03','OTRO','RESPONDIDO')`);
    await agregarReclamos([ficha],admin);
    assert.equal(ficha.reclamos_abiertos,1);
    const expediente=await expedienteClave("91-22-3-4",admin);
    assert.equal(expediente.reclamos,2);
    assert.equal(expediente.fichas[0].id,ficha.id);
    assert.ok(expediente.eventos.some(e=>e.detalle==="En visita"));
    const campo=await expedienteClave(clave,tecnico);
    assert.equal(campo.reclamos,1);
    assert.equal(campo.banco.length,1);
    assert.equal((await expedienteClave(clave,gestor)).banco.length,0);
    await assert.rejects(expedienteClave(clave,otro),{status:403});
    // Reclamos: fecha, técnico y quién registró, y la bandeja del perfil Reclamos en vista previa.
    const { listReclamos, crearReclamo } = await import("./entregasReclamosService.js");
    await pool.query("DELETE FROM entrega_reclamos");
    const alta2 = (estado, nombre, responsable, cuando) => pool.query(`INSERT INTO entrega_reclamos(clave_catastral, motivo, estado, responsable_id, created_by_nombre, created_at, cerrado_en)
      VALUES ('99-01-01', 'OTRO', ?, ?, ?, ?, ?)`, [estado, responsable, nombre, new Date(cuando), estado === "CERRADO" ? new Date(cuando) : null]);
    await alta2("SIN_RESPUESTA", "Ana", persona.id, "2026-10-01T05:59:00Z"); // 30 de septiembre, 11:59 p. m. en Honduras
    await alta2("SIN_RESPUESTA", "Ana", persona.id, "2026-10-01T06:00:00Z"); // 1 de octubre
    await alta2("RESPONDIDO", "Beto", jose.id, "2026-10-20T15:00:00Z");
    await alta2("CERRADO", "Ana", jose.id, "2026-10-21T15:00:00Z");
    await alta2("CERRADO", "Ana", null, "2025-12-31T15:00:00Z");
    const ver = async (consulta, quien = { id: admin.id, role: "reclamos" }) => (await listReclamos(consulta, quien)).total;
    assert.equal(await ver({ estado: "TODOS" }), 5);
    assert.equal(await ver({ estado: "TODOS", fecha: "2026-10" }), 3);
    assert.equal(await ver({ estado: "TODOS", fecha: "2026-09-30" }), 1);
    assert.equal(await ver({ estado: "TODOS", fecha: "2026" }), 4);
    assert.equal(await ver({ estado: "TODOS", fecha: "2026-10", registro: "Ana", responsable: String(jose.id) }), 1);
    const vista = await listReclamos({ estado: "ABIERTOS", fecha: "2026-10" }, { id: admin.id, role: "reclamos", preview: { read_only: true } });
    assert.deepEqual(vista.conteos, { SIN_RESPUESTA: 1, RESPONDIDO: 1, CERRADO: 1 });
    assert.deepEqual(vista.por_registro, [{ nombre: "Ana", total: 2 }, { nombre: "Beto", total: 1 }]);
    assert.equal(vista.primero, "2025-12-31T15:00:00.000Z");
    assert.equal(vista.abiertos.length, 3);
    assert.deepEqual(vista.permisos, { registrar: false, responder: false, cerrar: false, archivo: true });
    await assert.rejects(crearReclamo({}, { id: admin.id, role: "reclamos", preview: { read_only: true } }), { status: 403 });
    const delTecnico = await listReclamos({ estado: "TODOS", fecha: "2025" }, tecnico);
    assert.equal(delTecnico.total, 3); // el técnico no usa estos filtros ni ve el archivo
    assert.equal(delTecnico.por_registro, undefined);
    // La oficina asigna, recuerda, devuelve y archiva; la solución vive en el historial.
    const oficina = { id: admin.id, role: "reclamos", full_name: "Supervisor QA" };
    const acciones = await import("./entregasReclamosService.js");
    await pool.query("DELETE FROM entrega_reclamos");
    await alta2("SIN_RESPUESTA", "Ana", null, new Date(Date.now() - 6 * 86400000).toISOString());
    const reclamoId = (await acciones.listReclamos({ estado: "ABIERTOS" }, oficina)).items[0].id;
    const [[{ servicio }]] = await pool.query("SELECT COUNT(*) AS servicio FROM servicio_reclamos WHERE estado <> 'RESUELTO'");
    assert.deepEqual(await acciones.conteoReclamos(oficina), { entrega: 1, servicio });
    await assert.rejects(acciones.conteoReclamos({ id: admin.id, role: "operator" }), { status: 403 });
    const portada = await acciones.listReclamos({ estado: "ABIERTOS", atrasados: "1" }, oficina);
    assert.deepEqual([portada.total, portada.cifras.atrasados, portada.cifras.hoy, portada.cifras.dias_promedio], [1, 1, 0, null]);
    assert.deepEqual(portada.tramos, { atrasados: 1, por_archivar: 0, hoy: 0, a_tiempo: 0 });
    await assert.rejects(acciones.recordarReclamos({ ids: [reclamoId] }, oficina), { status: 409 });
    assert.equal((await acciones.asignarReclamo(reclamoId, { responsable_id: persona.id }, oficina)).responsable.id, persona.id);
    await assert.rejects(acciones.asignarReclamo(reclamoId, { responsable_id: persona.id }, tecnico), { status: 403 });
    const recordado = await acciones.recordarReclamos({ ids: [reclamoId, 999999] }, oficina);
    assert.deepEqual([recordado.recordados, recordado.tecnicos.length, recordado.omitidos], [1, 1, 1]);
    await assert.rejects(acciones.recordarReclamos({ ids: [reclamoId] }, oficina), { status: 409 });
    await assert.rejects(acciones.devolverReclamo(reclamoId, { nota: "Falta llevarla." }, oficina), { status: 409 });
    await acciones.responderReclamo(reclamoId, { respuesta: "No había nadie en casa." }, tecnico);
    const devuelto = await acciones.devolverReclamo(reclamoId, { nota: "Vuelve por la tarde." }, oficina);
    assert.deepEqual([devuelto.estado, devuelto.respuesta || "", devuelto.devuelto.nota, devuelto.devuelto.respuesta], ["SIN_RESPUESTA", "", "Vuelve por la tarde.", "No había nadie en casa."]);
    assert.equal((await acciones.listReclamos({ estado: "TODOS" }, tecnico)).items[0].devuelto.nota, "Vuelve por la tarde.");
    await assert.rejects(acciones.cerrarReclamo(reclamoId, { solucion: "NO_PROCEDIA" }, oficina), { status: 400 });
    const archivado = await acciones.cerrarReclamo(reclamoId, { solucion: "ENTREGADA", nota: "La recibió la hija." }, oficina);
    assert.deepEqual([archivado.estado, archivado.solucion.etiqueta, archivado.nota_cierre, archivado.avisado], ["CERRADO", "Se entregó la factura", "La recibió la hija.", false]);
    assert.equal((await acciones.avisadoReclamo(reclamoId, oficina)).avisado, true);
    const hoyHn = new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10);
    const cerradoHoy = await acciones.listReclamos({ estado: "CERRADO", segun: "cierre", fecha: hoyHn }, oficina);
    assert.deepEqual([cerradoHoy.total, cerradoHoy.cerrados_hoy.length, cerradoHoy.cifras.archivados_hoy, cerradoHoy.cifras.dias_promedio], [1, 1, 1, 6]);
    assert.equal((await acciones.listReclamos({ estado: "CERRADO", fecha: hoyHn }, oficina)).total, 0);
    assert.equal((await acciones.reabrirReclamo(reclamoId, {}, oficina)).estado, "SIN_RESPUESTA");
    const historial = await acciones.historialReclamo(reclamoId, oficina);
    assert.deepEqual(historial.eventos.map((evento) => evento.tipo), ["asignado", "recordado", "respondido", "devuelto", "cerrado", "avisado", "reabierto"]);
    await assert.rejects(acciones.historialReclamo(reclamoId, tecnico), { status: 403 });
    // Reclamos de servicio: se suman por barrio, el mismo abonado no se cuenta dos veces y se resuelven juntos.
    const servicios = await import("./serviciosReclamosService.js");
    const supervisor = { id: admin.id, role: "reclamos", full_name: "Supervisor QA" };
    const [barrioQa] = await servicios.barriosServicios(supervisor);
    if (barrioQa) {
      const conBarrio = { barrio_codigo: barrioQa.codigo, abonado_nombre: "Vecino QA" };
      const uno = await servicios.crearServicio({ ...conBarrio, tipo: "AGUA" }, supervisor);
      const dos = await servicios.crearServicio({ ...conBarrio, tipo: "AGUA", abonado_nombre: "Otra vecina" }, supervisor);
      assert.deepEqual([uno.van, dos.van, dos.repetido], [1, 2, false]);
      const { getMasterRecords } = await import("./claveLookupService.js");
      const cuenta = getMasterRecords().find((item) => String(item.abonado || "").trim() && /^0*[1-9]\d{0,2}-/.test(item.clave_catastral));
      const abonado = { numero_abonado: String(cuenta.abonado).trim(), clave_catastral: cuenta.clave_catastral };
      const primera = await servicios.crearServicio({ ...abonado, tipo: "BASURA" }, supervisor);
      const segunda = await servicios.crearServicio({ ...abonado, tipo: "BASURA", detalle: "Volvió a llamar" }, supervisor);
      assert.deepEqual([segunda.id, segunda.repetido, segunda.llamadas, segunda.van], [primera.id, true, 2, primera.van]);
      const hallado = await servicios.buscarAbonado({ q: abonado.numero_abonado }, supervisor);
      assert.ok(hallado.coincidencias.some((item) => item.abiertos.some((abierto) => abierto.tipo === "BASURA")));
      const lista = await servicios.listServicios({}, supervisor);
      assert.deepEqual([lista.total, lista.personas], [3, 3]);
      const grupo = lista.por_barrio.find((fila) => fila.tipo === "AGUA");
      assert.equal(grupo.total, 2);
      const tres = await servicios.crearServicio({ ...conBarrio, tipo: "AGUA" }, supervisor); // entra después de ver la pantalla
      assert.equal((await servicios.cambiarServicio({ grupo, estado: "RESUELTO", nota: "Se reparó la bomba" }, supervisor)).cambiados, 2);
      // Un cierre equivocado se deshace completo, y se puede volver a cerrar con su solución.
      await servicios.cambiarServicio({ ids: [uno.id, dos.id], estado: "PENDIENTE", deshacer: true }, supervisor);
      assert.equal((await servicios.listServicios({ tipo: "AGUA" }, supervisor)).total, 3);
      const cierre = await servicios.cambiarServicio({ grupo, estado: "RESUELTO", solucion: "REPARADO", nota: "Cambiaron la bomba" }, supervisor);
      assert.deepEqual(cierre.ids.sort((a, b) => a - b), [uno.id, dos.id]);
      const cerrado = (await servicios.listServicios({ estado: "RESUELTO", tipo: "AGUA" }, supervisor)).items.find((item) => item.id === uno.id);
      assert.equal(cerrado.nota, "Se reparó. Cambiaron la bomba");
      assert.ok(cerrado.resuelto_por_nombre);
      const quedan = await servicios.listServicios({ tipo: "AGUA" }, supervisor);
      assert.deepEqual(quedan.items.map((item) => item.id), [tres.id]);
      assert.deepEqual(quedan.conteos, { PENDIENTE: 2, RESUELTO: 2 });
      await servicios.cambiarServicio({ id: primera.id, estado: "RESUELTO" }, supervisor);
      const nueva = await servicios.crearServicio({ ...abonado, tipo: "BASURA" }, supervisor); // ya resuelto: cuenta como otro
      assert.equal(nueva.repetido, false);
      await assert.rejects(servicios.cambiarServicio({ id: primera.id, estado: "PENDIENTE" }, supervisor), { status: 409 });
      await servicios.eliminarServicio(nueva.id, supervisor);
      assert.equal((await servicios.cambiarServicio({ id: primera.id, estado: "PENDIENTE" }, supervisor)).cambiados, 1);
      assert.equal((await servicios.listServicios({ estado: "TODOS", fecha: "2020" }, supervisor)).total, 0);
      await assert.rejects(servicios.crearServicio({ ...conBarrio, tipo: "AGUA" }, { ...supervisor, preview: { read_only: true } }), { status: 403 });
      // Varios problemas en una llamada: cada uno cuenta y se resuelve aparte, y es una sola persona.
      const antes = await servicios.listServicios({}, supervisor);
      const varios = await servicios.crearServicio({ ...conBarrio, tipos: ["FUGA", "BARRIDO"], abonado_nombre: "Zutano Doble" }, supervisor);
      assert.deepEqual(varios.reclamos.map((item) => [item.tipo, item.repetido]), [["FUGA", false], ["BARRIDO", false]]);
      const despues = await servicios.listServicios({}, supervisor);
      assert.deepEqual([despues.total - antes.total, despues.personas - antes.personas], [2, 1]);
      const hoy = new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10);
      assert.equal(despues.por_dia[hoy], (await servicios.listServicios({ fecha: hoy }, supervisor)).total);
      await servicios.cambiarServicio({ id: varios.reclamos[0].id, estado: "RESUELTO" }, supervisor);
      assert.equal((await servicios.listServicios({ tipo: "BARRIDO" }, supervisor)).total, 1);
      // Páginas, búsqueda por palabras y la versión que avisa que algo cambió.
      const { version } = servicios.versionServicios(supervisor);
      const [uno1, dos1] = await Promise.all([1, 2].map((pagina) => servicios.listServicios({ solo: "lista", filas: "1", pagina }, supervisor)));
      assert.deepEqual([uno1.items.length, uno1.por_pagina, uno1.version], [1, 1, version]);
      assert.notEqual(uno1.items[0].id, dos1.items[0].id);
      const barrioPalabra = barrioQa.nombre.split(" ").at(-1);
      assert.equal((await servicios.listServicios({ q: `${barrioPalabra} zutano` }, supervisor)).total, 1);
      assert.equal((await servicios.listServicios({ q: "100%" }, supervisor)).total, 0);
      const mezcla = await servicios.crearServicio({ ...abonado, tipos: ["BASURA", "CALIDAD"] }, supervisor);
      assert.deepEqual(mezcla.reclamos.map((item) => item.repetido), [true, false]);
      assert.notEqual(servicios.versionServicios(supervisor).version, version);
      // Ventanilla de Comercialización: busca, registra de los dos tipos y ve en qué quedaron, sin poder cerrarlos.
      const ventanilla = await import("./reclamosComercialService.js");
      const comercial = { id: admin.id, role: "comercializacion", full_name: "Comercial QA" };
      const inicial = await ventanilla.listComercial({ estado: "TODOS" }, comercial);
      const deFactura = (await ventanilla.crearComercial({ ...abonado, clase: "entrega", motivo: "NO_LLEGO", responsable_id: persona.id }, comercial)).reclamos[0];
      assert.deepEqual([deFactura.clase, deFactura.que_etiqueta, deFactura.estado, deFactura.created_by_nombre], ["entrega", "No le llegó", "SIN_RESPUESTA", "Comercial QA"]);
      const deServicio = (await ventanilla.crearComercial({ ...abonado, clase: "servicio", tipos: ["BASURA", "FUGA"], telefono: "9999-0000" }, comercial)).reclamos;
      assert.deepEqual(deServicio.map((item) => [item.que, item.repetido]).sort(), [["BASURA", true], ["FUGA", false]]);
      const encontrado = (await ventanilla.buscarComercial(abonado.numero_abonado, comercial)).coincidencias.find((item) => item.numero_abonado === abonado.numero_abonado);
      assert.ok(encontrado.reclamos.some((item) => item.clase === "entrega" && item.id === deFactura.id) && encontrado.reclamos.some((item) => item.clase === "servicio"));
      const luego = await ventanilla.listComercial({ estado: "TODOS" }, comercial);
      assert.deepEqual([luego.total - inicial.total, luego.conteos.ABIERTOS + luego.conteos.CERRADOS], [2, luego.total]);
      await acciones.responderReclamo(deFactura.id, { respuesta: "Se la dejé al vecino." }, tecnico);
      const [avisoRespuesta] = (await pool.query("SELECT a.recipient_user_id FROM entrega_reclamo_avisos a WHERE a.reclamo_id = ? ORDER BY a.message_id DESC", [deFactura.id]))[0];
      assert.ok(avisoRespuesta, "quien registró se entera de la respuesta");
      await acciones.cerrarReclamo(deFactura.id, { solucion: "ENTREGADA", nota: "Ya la tiene." }, supervisor);
      const [terminado] = (await ventanilla.listComercial({ reclamo: deFactura.id }, comercial)).items;
      assert.deepEqual([terminado.estado, terminado.respuesta, terminado.solucion, terminado.nota_cierre], ["CERRADO", "Se la dejé al vecino.", "Se entregó la factura", "Ya la tiene."]);
      await ventanilla.crearComercial({ clase: "entrega", clave_catastral: abonado.clave_catastral, motivo: "OTRO", detalle: "" }, comercial).then(() => assert.fail(), (error) => assert.equal(error.status, 400));
      await assert.rejects(ventanilla.crearComercial({ ...abonado, clase: "entrega", motivo: "NO_LLEGO" }, { ...comercial, preview: { read_only: true } }), { status: 403 });
      await assert.rejects(ventanilla.crearComercial({ ...abonado, clase: "servicio", tipos: ["AGUA"] }, { ...comercial, preview: { read_only: true } }), { status: 403 });
      await assert.rejects(ventanilla.listComercial({}, { id: admin.id, role: "operator" }), { status: 403 });
      await assert.rejects(acciones.cerrarReclamo(deFactura.id, {}, comercial), { status: 403 });
      await assert.rejects(acciones.responderReclamo(deFactura.id, { respuesta: "No debería." }, comercial), { status: 403 });
      await assert.rejects(servicios.cambiarServicio({ id: deServicio[0].id, estado: "RESUELTO" }, comercial), { status: 403 });
      const [[{ fugaId }]] = await pool.query("SELECT id AS fugaId FROM servicio_reclamos WHERE tipo = 'FUGA' ORDER BY id DESC LIMIT 1");
      await servicios.eliminarServicio(fugaId, supervisor);
      // La alerta diaria: solo lo que pasa de 7 días, una vez por persona y día.
      const { enviarAlertaServicios } = await import("./serviciosAlertaService.js");
      const { avisosPersonales } = await import("./profileService.js");
      assert.equal(await enviarAlertaServicios(), 0);
      assert.equal((await servicios.listServicios({}, supervisor)).atrasados, 0);
      await pool.query("UPDATE servicio_reclamos SET created_at = created_at - INTERVAL 20 DAY WHERE id = ?", [tres.id]);
      const viejos = await servicios.listServicios({ estado: "ATRASADOS", q: barrioPalabra, tipo: "AGUA", barrio: conBarrio.barrio_codigo }, supervisor);
      assert.deepEqual([viejos.estado, viejos.atrasados, viejos.personas, viejos.items.map((item) => item.id)], ["ATRASADOS", 1, 1, [tres.id]]);
      const [[{ esperados }]] = await pool.query("SELECT COUNT(*) AS esperados FROM app_users WHERE is_active = 1 AND role IN ('admin', 'reclamos')");
      assert.ok(esperados > 0);
      assert.equal(await enviarAlertaServicios(), esperados);
      assert.equal(await enviarAlertaServicios(), 0);
      const [[{ quien }]] = await pool.query("SELECT MIN(recipient_user_id) AS quien FROM servicio_alertas");
      assert.equal(await enviarAlertaServicios(new Date(Date.now() + 86400000)), esperados);
      const suyas = (await avisosPersonales(quien)).filter((item) => item.servicio_alerta);
      assert.deepEqual([suyas.length, suyas.filter((item) => !item.read_at).length], [2, 1]); // la de ayer queda leída
      assert.match(suyas[0].body, /^1 reclamo lleva más de 7 días sin resolver\. Es: No llega el agua, .+, 21 días\.$/);
    } else console.warn("Sin padrón: no se probaron los reclamos de servicio.");
    // Los técnicos no ven estos reclamos: son de otro departamento.
    for (const role of ["operator", "validadora_campo", "transport", "gerente", "comercializacion"]) {
      await assert.rejects(servicios.listServicios({}, { id: 1, role }), { status: 403 });
      assert.throws(() => servicios.versionServicios({ id: 1, role }), { status: 403 });
    }
    console.log(`QA MySQL verificado: ${database}`);
  } finally {
    if (pool) await pool.end();
    if (process.env.ENTREGAS_QA_KEEP !== "1") {
      assert.match(database, /^aguaschol_entregas_test_\d+$/);
      const connection = await mysql.createConnection({ host: "127.0.0.1", port: Number(process.env.DB_PORT), user: "root", password: process.env.DB_PASSWORD });
      await connection.query(`DROP DATABASE IF EXISTS \`${database}\``);
      await connection.end();
    }
  }
});
