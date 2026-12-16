/**
 * EntreGrãos Diário — ligação com o Google (Agenda e Drive)
 * Roda na conta do Gustavo. Só mexe na pasta EntreGraos_Backups e em agendas cujo nome tem "EntreGr".
 * Passo único: rode a função "configurar" (menu ▶ Executar) e copie a CHAVE que aparece no registro.
 */
const PASTA_ID = '1XGjaNlgUCrWl52-TKFJD1HvHJrNao7Ig';
const FUSO = 'America/Sao_Paulo';

function configurar() {
  const p = PropertiesService.getScriptProperties();
  let k = p.getProperty('CHAVE');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); p.setProperty('CHAVE', k); }
  // toca na Agenda e no Drive para o Google pedir a autorização agora
  CalendarApp.getAllCalendars().length;
  DriveApp.getFolderById(PASTA_ID).getName();
  Logger.log('CHAVE (copie e cole no EntreGrãos): ' + k);
}

function doGet() { return ContentService.createTextOutput('EntreGrãos: ligação com o Google funcionando.'); }

function doPost(e) {
  let r;
  try {
    const q = JSON.parse(e.postData.contents);
    const chave = PropertiesService.getScriptProperties().getProperty('CHAVE');
    if (!chave || q.chave !== chave) throw { code: 'chave_invalida' };
    r = { ok: true, payload: executar(q.srv, q.tool, q.input || {}) };
  } catch (err) {
    r = { ok: false, code: (err && err.code) || 'tool_error', msg: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function executar(srv, tool, i) {
  if (srv === 'Google Calendar') return agenda(tool, i);
  if (srv === 'Google Drive') return drive(tool, i);
  throw { code: 'tool_error', message: 'serviço desconhecido' };
}

/* ---------------- Agenda ---------------- */
function agendaPermitida(id) {
  const c = CalendarApp.getCalendarById(id);
  if (!c) throw { code: 'tool_error', message: 'agenda não encontrada' };
  if (!/EntreGr/i.test(c.getName())) throw { code: 'agenda_nao_permitida', message: 'Só agendas com "EntreGrãos" no nome' };
  return c;
}
function quando(s) { return Utilities.parseDate(String(s).slice(0, 19), FUSO, "yyyy-MM-dd'T'HH:mm:ss"); }
function evento(c, id) {
  return c.getEventById(id) || (String(id).indexOf('@') < 0 ? c.getEventById(id + '@google.com') : null);
}
function lembretes(ev, i) {
  ev.removeAllReminders();
  (i.overrideReminders || []).forEach(function (r) { ev.addPopupReminder(Math.max(0, Number(r.minutes) || 0)); });
}
function agenda(tool, i) {
  if (tool === 'list_calendars') {
    return { calendars: CalendarApp.getAllCalendars().map(function (c) { return { id: c.getId(), summary: c.getName() }; }) };
  }
  const c = agendaPermitida(i.calendarId);
  if (tool === 'create_event') {
    const ev = c.createEvent(i.summary || '(sem título)', quando(i.startTime), quando(i.endTime), { description: i.description || '' });
    lembretes(ev, i);
    return { id: ev.getId() };
  }
  const ev = evento(c, i.eventId);
  if (!ev) throw { code: 'tool_error', message: 'evento não encontrado' };
  if (tool === 'update_event') {
    if (i.summary !== undefined) ev.setTitle(i.summary);
    if (i.startTime && i.endTime) ev.setTime(quando(i.startTime), quando(i.endTime));
    if (i.description !== undefined) ev.setDescription(i.description);
    if (i.overrideReminders) lembretes(ev, i);
    return { id: ev.getId() };
  }
  if (tool === 'delete_event') { ev.deleteEvent(); return {}; }
  throw { code: 'tool_error', message: 'operação desconhecida' };
}

/* ---------------- Drive (só a pasta EntreGraos_Backups) ---------------- */
function arquivoDaPasta(id) {
  const f = DriveApp.getFileById(id);
  const ps = f.getParents();
  while (ps.hasNext()) if (ps.next().getId() === PASTA_ID) return f;
  throw { code: 'tool_error', message: 'arquivo fora da pasta EntreGraos_Backups' };
}
function drive(tool, i) {
  const pasta = DriveApp.getFolderById(PASTA_ID);
  if (tool === 'search_files') {
    const out = [], it = pasta.getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (f.isTrashed()) continue;
      out.push({ id: f.getId(), title: f.getName(), createdTime: f.getDateCreated().toISOString(), mimeType: f.getMimeType(), fileSize: String(f.getSize()) });
    }
    return { files: out };
  }
  if (tool === 'create_file') {
    const blob = Utilities.newBlob(Utilities.base64Decode(i.base64Content), i.contentMimeType || 'application/octet-stream', i.title);
    return { id: pasta.createFile(blob).getId() };
  }
  if (tool === 'trash_file') { arquivoDaPasta(i.fileId).setTrashed(true); return {}; }
  if (tool === 'download_file_content') { return { content: Utilities.base64Encode(arquivoDaPasta(i.fileId).getBlob().getBytes()) }; }
  throw { code: 'tool_error', message: 'operação desconhecida' };
}
