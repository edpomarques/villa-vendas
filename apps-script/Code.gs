/**
 * Villa Crocante – App de Vendas Externo – servidor (Google Apps Script)
 * Guarda os dados na planilha (abas KM, CLIENTES, VISITAS, PEDIDOS, METAS), as fotos no Google Drive
 * e envia o relatório D-1 por e-mail.
 *
 * v8: coluna "vinculo" na aba VENDEDORES. PJ = representante comercial autônomo: usa o app para clientes,
 * pedidos e agenda, sem KM, rota, pontos, GPS nem controle diário de atividade (evita sinais de vínculo de emprego).
 *
 * v9: vinculo = DISTRIBUIDOR: mesma visão do PJ, mas o pedido fechado vai para o WhatsApp da coluna "central_whatsapp".
 *
 * v10: cadastro completo do cliente e código da Central. O código é registrado na base de comissão (chave BASE_COMISSAO
 * da aba CONFIG; vazia = desligado), na mesma aba que recebe as respostas do formulário de clientes.
 *
 * Primeiro uso: menu "App Vendas" > "1. Configurar planilha" (ou rode a função setup).
 */
const TZ = 'America/Sao_Paulo';
const ST = {
  venda: 'Venda – negócio fechado', deg_ag: 'Degustação agendada', deg_re: 'Degustação realizada',
  negoc: 'Em negociação', nv_preco: 'Não venda – preço', nv_abertura: 'Não venda – sem abertura',
  nv_propria: 'Não venda – produção própria', nv_desist: 'Não venda – desistência'
};
const GRUPO = { venda: 'venda', deg_ag: 'degustacao', deg_re: 'degustacao', negoc: 'negociacao',
  nv_preco: 'nao_venda', nv_abertura: 'nao_venda', nv_propria: 'nao_venda', nv_desist: 'nao_venda' };
const CAB = {
  KM: ['id', 'email', 'vendedor', 'data', 'km_inicial', 'km_final', 'km_rodados', 'hora_inicio', 'hora_fim',
    'fotos_inicio', 'fotos_fim', 'gps_inicio', 'gps_fim', 'atualizado_em', 'json'],
  CLIENTES: ['id', 'email', 'vendedor', 'cliente', 'cidade', 'endereco', 'telefone_loja', 'status', 'status_descricao',
    'ultima_visita', 'contato', 'telefone_contato', 'n_visitas', 'proximo_tipo', 'proximo_data', 'foto_fachada',
    'foto_vitrine', 'criado_em', 'atualizado_em', 'json', 'periodicidade',
    'codigo_central', 'cadastro_enviado_em', 'base_comissao'],
  VISITAS: ['id', 'email', 'vendedor', 'data', 'hora', 'cliente_id', 'cliente', 'cidade', 'status', 'status_descricao',
    'contato', 'telefone_contato', 'cargo', 'fornecedor_atual', 'precos_praticados', 'observacao', 'proximo_tipo',
    'proximo_data', 'fotos_fachada', 'fotos_vitrine', 'gps', 'precisao_gps_m', 'atualizado_em', 'json'],
  RESUMO_DIARIO: ['data', 'vendedor', 'email', 'km_rodados', 'situacao_km', 'visitas', 'vendas', 'degustacoes',
    'negociacoes', 'nao_vendas', 'conversao_%', 'primeira_visita', 'ultima_visita', 'visitas_sem_gps', 'agenda_atrasada',
    'rota_planejada', 'rota_visitada', 'rota_nao_atendida', 'rota_pendente', 'fora_do_raio', 'abordagens_validas', 'meta_abordagens', 'pontos'],
  ROTEIRO: ['id', 'semana', 'data', 'dia', 'ordem', 'email', 'vendedor', 'cliente', 'categoria', 'endereco', 'bairro', 'cidade',
    'telefone', 'lat', 'lng', 'objetivo', 'status', 'visita_id', 'visitado_em', 'resultado', 'pontos', 'dist_m', 'obs',
    'place_id', 'mapa', 'gps_ok', 'foto'],
  PEDIDOS: ['pedido_id', 'item', 'data', 'hora', 'email', 'vendedor', 'cliente_id', 'cliente', 'cidade', 'tabela_preco',
    'produto', 'embalagem', 'quantidade', 'preco_embalagem', 'subtotal', 'total_pedido', 'volumes_pedido', 'condicoes',
    'vigencia_precos', 'atualizado_em'],
  METAS: ['mes', 'email', 'vendedor', 'meta_valor_rs', 'meta_visitas', 'meta_clientes_novos'],
  VENDEDORES: ['email', 'nome', 'ativo', 'perfil', 'vinculo', 'central_whatsapp'],
  CONFIG: ['chave', 'valor']
};
const COLS = { km: 'KM', clientes: 'CLIENTES', visitas: 'VISITAS' };
const ATIVO = /^(sim|s|true|ativo|1)$/i;
const PERIOD = { diario: 'Diário', '2xsem': '2x por semana', semanal: 'Semanal', quinzenal: 'Quinzenal', mensal: 'Mensal' };
const SCHEMA = '7';
/** Gamificação (v7): valores padrão das chaves da aba CONFIG. */
const REGRAS_PADRAO = { META_ABORDAGENS_DIA: '4', PONTOS_VISITA: '1', PONTOS_REGISTRO_COMPLETO: '1', PONTOS_VENDA: '3', PONTOS_ROTA_100: '2', RAIO_GPS_M: '300' };

/* ---------------- menu e configuração ---------------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('App Vendas')
    .addItem('1. Configurar planilha', 'setup')
    .addItem('2. Ativar relatório (seg a sex, exceto feriados)', 'instalarGatilho')
    .addItem('Ver próximos disparos', 'verProximosDisparos')
    .addItem('Enviar relatório agora', 'relatorioD1')
    .addItem('Enviar relatório de HOJE (teste)', 'relatorioHoje')
    .addSeparator()
    .addItem('3. Criar linhas de metas do mês', 'criarMetasMes')
    .addItem('Ver rota e pontos da semana', 'verRotaDaSemana')
    .addItem('Atualizar estrutura da planilha', 'migrarAgora')
    .addSeparator()
    .addItem('Testar ligação com a base de comissão', 'testarBaseComissao')
    .addItem('Registrar códigos pendentes na base de comissão', 'registrarCodigosPendentes')
    .addToUi();
}

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId());
  ss.setSpreadsheetTimeZone(TZ);
  Object.keys(CAB).forEach(function (n) { garantirAba(n, ss); });
  ['Página1', 'Sheet1', 'Planilha1'].forEach(function (n) {
    const s = ss.getSheetByName(n);
    if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
  const eu = Session.getEffectiveUser().getEmail();
  if (!getCfg('GOOGLE_CLIENT_ID')) setCfg('GOOGLE_CLIENT_ID', 'COLE_AQUI_O_ID_DO_CLIENTE_OAUTH');
  if (!getCfg('RELATORIO_EMAILS')) setCfg('RELATORIO_EMAILS', eu);
  if (!getCfg('HORA_RELATORIO')) setCfg('HORA_RELATORIO', '7');
  if (!getCfg('PASTA_FOTOS_ID')) setCfg('PASTA_FOTOS_ID', DriveApp.createFolder('Villa Crocante – Fotos App Vendas').getId());
  const v = ss.getSheetByName('VENDEDORES');
  if (v.getLastRow() < 2) v.appendRow([eu, 'Gestor (teste)', 'SIM']);
  try { SpreadsheetApp.getUi().alert('Planilha configurada. Agora preencha GOOGLE_CLIENT_ID na aba CONFIG e cadastre os vendedores na aba VENDEDORES.'); } catch (e) {}
}

function instalarGatilho() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['relatorioD1', 'disparoGerencial'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  // roda todo dia na hora configurada; a função só envia de segunda a sexta, exceto feriados
  ScriptApp.newTrigger('disparoGerencial').timeBased().everyDays(1).atHour(Number(getCfg('HORA_RELATORIO') || 7)).inTimezone(TZ).create();
  try { SpreadsheetApp.getUi().alert('Relatório gerencial ativado: segunda a sexta, exceto feriados, por volta das ' + (getCfg('HORA_RELATORIO') || 7) + 'h, para ' + getCfg('RELATORIO_EMAILS') + '. Na segunda, o e-mail cobre sexta, sábado e domingo; depois de feriado, cobre também o feriado.'); } catch (e) {}
}

/* ---------------- utilidades ---------------- */
let _ss = null, _cfg = null;
function planilha() {
  if (_ss) return _ss;
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  _ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  return _ss;
}
function aba(n) { return planilha().getSheetByName(n); }
/** Cria a aba com o cabeçalho, se ainda não existir (planilhas antigas ganham PEDIDOS sozinhas). */
function garantirAba(n, ss) {
  ss = ss || planilha();
  const sh = ss.getSheetByName(n) || ss.insertSheet(n);
  if (sh.getMaxColumns() < CAB[n].length) sh.insertColumnsAfter(sh.getMaxColumns(), CAB[n].length - sh.getMaxColumns());
  if (sh.getLastRow() === 0) {
    sh.appendRow(CAB[n]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, CAB[n].length).setFontWeight('bold').setBackground('#3a2416').setFontColor('#ffffff');
    const jc = CAB[n].indexOf('json');
    if (jc >= 0) sh.hideColumns(jc + 1);
  } else {
    // planilhas antigas: completa colunas novas no fim do cabeçalho (mede a linha 1, não os dados:
    // ex.: "PJ" digitado na coluna E de VENDEDORES antes da migração)
    const hdr = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
    let w = hdr.length;
    while (w > 0 && (hdr[w - 1] === '' || hdr[w - 1] == null)) w--;
    if (w < CAB[n].length) {
      const novas = CAB[n].slice(w);
      sh.getRange(1, w + 1, 1, novas.length).setValues([novas]).setFontWeight('bold').setBackground('#3a2416').setFontColor('#ffffff');
    }
  }
  return sh;
}
/** Atualiza a estrutura da planilha uma vez por versão do servidor. */
function migrarAgora() { PropertiesService.getScriptProperties().deleteProperty('SCHEMA'); migrar(); avisar('Estrutura atualizada. Na aba CONFIG, a chave FERIADOS recebe os feriados municipais, ex.: 31/08, 15/08/2027'); }
function migrar() {
  const p = PropertiesService.getScriptProperties();
  if (p.getProperty('SCHEMA') === SCHEMA) return;
  Object.keys(CAB).forEach(function (n) { garantirAba(n); });
  if (!aba('CONFIG').getRange('A:A').createTextFinder('FERIADOS').matchEntireCell(true).findNext()) setCfg('FERIADOS', '');
  if (!aba('CONFIG').getRange('A:A').createTextFinder('BASE_COMISSAO').matchEntireCell(true).findNext()) setCfg('BASE_COMISSAO', '');
  Object.keys(REGRAS_PADRAO).forEach(function (k) {
    if (!aba('CONFIG').getRange('A:A').createTextFinder(k).matchEntireCell(true).findNext()) setCfg(k, REGRAS_PADRAO[k]);
  });
  p.setProperty('SCHEMA', SCHEMA);
}
/** Menu: cria uma linha por vendedor ativo para o mês atual na aba METAS (não apaga nada). */
function criarMetasMes() {
  migrar();
  const mes = Utilities.formatDate(new Date(), TZ, 'yyyy-MM');
  const sh = garantirAba('METAS');
  const ja = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getDisplayValues().map(function (r) { return mesNorm(r[0]) + '|' + String(r[1]).trim().toLowerCase(); }) : [];
  // representantes PJ não recebem meta automática (v8)
  const novos = vendedoresAtivos()
    .filter(function (v) { return !v.pj && ja.indexOf(mes + '|' + v.email) < 0; })
    .map(function (v) { return ["'" + mes, v.email, v.nome, '', '', '']; });
  // grava logo abaixo da última linha preenchida na coluna A (a coluna H tem a orientação de preenchimento)
  const ultA = sh.getRange('A1:A').getValues().map(function (r) { return r[0] !== ''; }).lastIndexOf(true) + 1;
  if (novos.length) sh.getRange(ultA + 1, 1, novos.length, 6).setValues(novos);
  avisar(novos.length ? novos.length + ' linha(s) criadas em METAS para ' + mes + '. Preencha meta em R$, visitas e clientes novos.' : 'As metas de ' + mes + ' já existem na aba METAS.');
}
/** Aceita 2026-11, 11/2026 ou 01/11/2026 (quando a planilha converte para data). */
function mesNorm(v) {
  v = String(v).trim().replace(/^'/, '');
  let m = v.match(/^(\d{4})-(\d{1,2})/); if (m) return m[1] + '-' + ('0' + m[2]).slice(-2);
  m = v.match(/^(?:\d{1,2}\/)?(\d{1,2})\/(\d{4})$/); if (m) return m[2] + '-' + ('0' + m[1]).slice(-2);
  return v.slice(0, 7);
}
function lerMetas(filtroEmail) {
  const sh = aba('METAS');
  if (!sh || sh.getLastRow() < 2) return [];
  const num = function (v) { v = Number(String(v).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(v) ? v : 0; };
  return sh.getRange(2, 1, sh.getLastRow() - 1, 6).getDisplayValues()
    .map(function (r) { return { mes: mesNorm(r[0]), email: String(r[1]).trim().toLowerCase(), valor: num(r[3]), visitas: num(r[4]), novos: num(r[5]) }; })
    .filter(function (m) { return /^\d{4}-\d{2}$/.test(m.mes) && m.email && (!filtroEmail || m.email === filtroEmail); });
}
function getCfg(k) {
  if (!_cfg) {
    _cfg = {};
    const sh = aba('CONFIG');
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) { _cfg[String(r[0]).trim()] = String(r[1]).trim(); });
  }
  return _cfg[k] || '';
}
function setCfg(k, v) {
  const sh = aba('CONFIG');
  const f = sh.getRange('A:A').createTextFinder(k).matchEntireCell(true).findNext();
  if (f) sh.getRange(f.getRow(), 2).setValue(v); else sh.appendRow([k, v]);
  _cfg = null;
}
/** Vendedores ativos, sem os gestores. pj = true quando a coluna vinculo da aba VENDEDORES diz PJ. */
function vendedoresAtivos() {
  const sv = aba('VENDEDORES');
  return linhasVendedores(sv)
    .filter(function (r) { return r[0] && ATIVO.test(String(r[2]).trim()) && !/^gestor$/i.test(String(r[3]).trim()); })
    .map(function (r) { return { email: String(r[0]).trim().toLowerCase(), nome: String(r[1] || r[0]).trim(), pj: ehPJ(r[4]), dist: ehDist(r[4]) }; });
}
/** Linhas da aba VENDEDORES até a coluna central_whatsapp (planilhas antigas podem ter menos colunas). */
function linhasVendedores(sh) {
  return sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, Math.min(CAB.VENDEDORES.length, sh.getMaxColumns())).getValues() : [];
}
/** Distribuidor segue as mesmas regras do PJ (sem KM, rota, pontos nem GPS). */
function ehPJ(v) { return /^pj$/i.test(String(v == null ? '' : v).trim()) || ehDist(v); }
function ehDist(v) { return /^distribuidor$/i.test(String(v == null ? '' : v).trim()); }
/** WhatsApp da central só com dígitos e com 55. Número incompleto volta vazio: o app avisa em vez de abrir uma conversa errada. */
function foneCentral(v) {
  const d = String(v == null ? '' : v).replace(/\D/g, '');
  return /^\d{10,11}$/.test(d) ? '55' + d : /^55\d{10,11}$/.test(d) ? d : '';
}
function erro(msg, code) { const e = new Error(msg); e.code = code || 'erro'; return e; }
function saida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function txt(s) { s = s == null ? '' : String(s); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function links(refs) {
  return (refs || []).filter(function (x) { return String(x).indexOf('d:') === 0; })
    .map(function (x) { return 'https://drive.google.com/file/d/' + String(x).slice(2) + '/view'; }).join('\n');
}
function mapa(g) { return g && g.lat != null ? 'https://maps.google.com/?q=' + g.lat + ',' + g.lng : ''; }
function dt(ts) { return ts ? new Date(ts) : ''; }
function hora(ts) { return ts ? Utilities.formatDate(new Date(ts), TZ, 'HH:mm') : ''; }

/* ---------------- web app ---------------- */
function doGet() { return saida({ ok: true, app: 'Villa Crocante Vendas – API' }); }

function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.acao === 'login') return saida(Object.assign({ ok: true }, login(b)));
    migrar();
    const u = sessao(b.token);
    let out;
    if (b.acao === 'dados') out = dados(u);
    else if (b.acao === 'foto') out = salvarFoto(u, b);
    else if (b.acao === 'salvar') out = salvar(u, b);
    else if (b.acao === 'painel') out = painel(u, b);
    else throw erro('Ação inválida', 'negado');
    return saida(Object.assign({ ok: true }, out));
  } catch (err) {
    return saida({ ok: false, erro: String(err && err.message || err), code: err && err.code || 'erro' });
  }
}

/* ---------------- login e sessão ---------------- */
function vendedor(email) {
  const c = CacheService.getScriptCache(), k = 'v9_' + email, h = c.get(k);
  if (h) return h === '-' ? null : JSON.parse(h);
  const sh = aba('VENDEDORES');
  const rows = linhasVendedores(sh);
  const r = rows.find(function (x) { return String(x[0]).trim().toLowerCase() === email && ATIVO.test(String(x[2]).trim()); });
  const v = r ? { nome: String(r[1] || email).trim(), gestor: /^gestor$/i.test(String(r[3]).trim()), pj: ehPJ(r[4]), dist: ehDist(r[4]), central: ehDist(r[4]) ? foneCentral(r[5]) : '' } : null;
  c.put(k, v ? JSON.stringify(v) : '-', v ? 300 : 60);
  return v;
}

function login(b) {
  if (!b.idToken) throw erro('Login ausente', 'auth');
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(b.idToken), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw erro('Login Google inválido. Tente novamente.', 'auth');
  const t = JSON.parse(r.getContentText());
  if (t.aud !== getCfg('GOOGLE_CLIENT_ID')) throw erro('Este login não pertence ao app da Villa Crocante (confira o GOOGLE_CLIENT_ID).', 'auth');
  if (String(t.email_verified) !== 'true') throw erro('E-mail Google não verificado.', 'auth');
  const email = String(t.email).toLowerCase();
  const v = vendedor(email);
  if (!v) throw erro('O e-mail ' + email + ' não está autorizado. Peça ao gestor para cadastrá-lo na aba VENDEDORES.', 'auth');
  const token = Utilities.getUuid() + Utilities.getUuid().slice(0, 8);
  const p = PropertiesService.getScriptProperties();
  p.setProperty('s_' + token, JSON.stringify({ email: email, exp: Date.now() + 30 * 864e5 }));
  const tudo = p.getProperties();
  Object.keys(tudo).forEach(function (k) {
    if (k.indexOf('s_') === 0) { try { if (JSON.parse(tudo[k]).exp < Date.now()) p.deleteProperty(k); } catch (e) { p.deleteProperty(k); } }
  });
  return { token: token, email: email, nome: v.nome, gestor: v.gestor, pj: v.pj, dist: v.dist, central: v.central };
}

function sessao(token) {
  const raw = token && PropertiesService.getScriptProperties().getProperty('s_' + token);
  if (!raw) throw erro('Sessão expirada', 'auth');
  const s = JSON.parse(raw);
  if (s.exp < Date.now()) throw erro('Sessão expirada', 'auth');
  const v = vendedor(s.email);
  if (!v) throw erro('Acesso desativado', 'auth');
  return { email: s.email, nome: v.nome, gestor: v.gestor, pj: !!v.pj, dist: !!v.dist, central: v.central || '' };
}

/* ---------------- dados ---------------- */
function ler(tab) {
  const sh = aba(tab), n = sh.getLastRow();
  if (n < 2) return [];
  const w = CAB[tab].length, jc = CAB[tab].indexOf('json');
  return sh.getRange(2, 1, n - 1, w).getValues().map(function (r) {
    try { const o = JSON.parse(r[jc]); o.id = String(r[0]); o.uid = String(r[1]).toLowerCase(); return o; } catch (e) { return null; }
  }).filter(Boolean);
}

function dados(u) {
  const mine = function (t) { return ler(t).filter(function (o) { return o.uid === u.email; }); };
  const vis = mine('VISITAS').sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); }).slice(0, 600);
  const km = mine('KM').sort(function (a, b) { return a.data < b.data ? 1 : -1; }).slice(0, 120);
  const hojeIso = isoDia(new Date());
  const desde = somaDias(hojeIso, -28);
  // representante PJ não recebe rota (v8)
  const rota = u.pj ? [] : lerRoteiro().filter(function (p) { return p.email === u.email && p.data >= desde; })
    .sort(function (a, b) { return a.data === b.data ? a.ordem - b.ordem : a.data < b.data ? -1 : 1; }).slice(-150);
  return { km: u.pj ? [] : km, clientes: mine('CLIENTES'), visitas: vis, metas: lerMetas(u.email), gestor: u.gestor, pj: u.pj, dist: u.dist, central: u.central,
    rota: rota, regras: regras(), hoje: hojeIso, feriados: feriadosProximos(hojeIso) };
}

/* ---------------- rota da semana e pontos (v7) ---------------- */
function regras() {
  const n = function (k) { const v = Number(String(getCfg(k) || REGRAS_PADRAO[k]).replace(',', '.')); return isFinite(v) ? v : Number(REGRAS_PADRAO[k]); };
  return { meta: n('META_ABORDAGENS_DIA'), visita: n('PONTOS_VISITA'), completo: n('PONTOS_REGISTRO_COMPLETO'),
    venda: n('PONTOS_VENDA'), rota100: n('PONTOS_ROTA_100'), raio: n('RAIO_GPS_M'), folgaMax: 200 };
}
/** Feriados de 45 dias para trás até 15 dias à frente (o app usa para não contar a sequência nesses dias). */
function feriadosProximos(hojeIso) {
  const out = [];
  for (let d = somaDias(hojeIso, -45); d <= somaDias(hojeIso, 15); d = somaDias(d, 1)) if (feriados(+d.slice(0, 4))[d]) out.push(d);
  return out;
}
function isoDe(v) {
  if (v instanceof Date) return isoDia(v);
  const s = String(v || '').trim().replace(/^'/, '');
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return s.slice(0, 10);
}
function geo(v) { if (v === '' || v == null) return null; const n = Number(String(v).replace(',', '.')); return isFinite(n) && n !== 0 ? n : null; }
function distM(a, b) {
  const R = 6371000, t = Math.PI / 180, dLat = (b.lat - a.lat) * t, dLng = (b.lng - a.lng) * t;
  const s = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.pow(Math.sin(dLng / 2), 2);
  return Math.round(2 * R * Math.asin(Math.sqrt(s)));
}
/** GPS do registro x coordenadas da parada: válido até RAIO_GPS_M + precisão do GPS (folga de no máximo 200 m). */
function conferirGps(p, g, R) {
  if (!g || g.lat == null) return { dist: null, ok: false, rot: 'SEM GPS' };
  if (p.lat == null || p.lng == null) return { dist: null, ok: true, rot: 'SIM (parada sem coordenadas)' };
  const d = distM({ lat: Number(g.lat), lng: Number(g.lng) }, p);
  const ok = d <= R.raio + Math.min(R.folgaMax, Math.max(0, Number(g.acc) || 0));
  return { dist: d, ok: ok, rot: ok ? 'SIM' : 'NÃO' };
}
/** Abordagem válida: visita da rota com GPS no local da parada; visita fora da rota com GPS. */
function abordagemOk(v) { return v.roteiroId ? v.rotaOk === true : !!(v.gps && v.gps.lat != null); }
function registroCompleto(v) {
  const cargo = String(v.cargo || '').trim(), prox = v.proxTipo && v.proxData, nv = String(v.status || '').indexOf('nv_') === 0;
  return !!cargo && !!(prox || nv);
}
function pontosVisita(v, R) {
  if (!abordagemOk(v)) return 0;
  return R.visita + (registroCompleto(v) ? R.completo : 0) + (v.status === 'venda' ? R.venda : 0);
}
/** Chave FERIAS_VENDEDORES (CONFIG): "email: dd/mm/aaaa a dd/mm/aaaa", várias separadas por ";" ou em linhas repetidas. */
function emFerias(email, iso) {
  const sh = aba('CONFIG');
  const txts = sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues()
    .filter(function (r) { return String(r[0]).trim() === 'FERIAS_VENDEDORES'; }).map(function (r) { return String(r[1]); }) : [];
  return txts.join(';').split(/[;\n]+/).some(function (t) {
    const m = t.match(/^\s*([^:\s]+@[^:\s]+)\s*:\s*(\d{1,2}\/\d{1,2}\/\d{4})\s*(?:a|até|-)\s*(\d{1,2}\/\d{1,2}\/\d{4})/i);
    return m && m[1].toLowerCase() === email && iso >= isoDe(m[2]) && iso <= isoDe(m[3]);
  });
}
/** Lê a aba ROTEIRO pelo nome das colunas (a tarefa semanal grava as paradas). */
function lerRoteiro() {
  const sh = aba('ROTEIRO');
  if (!sh || sh.getLastRow() < 2) return [];
  const H = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  const ix = {}; H.forEach(function (h, i) { if (h && ix[h] == null) ix[h] = i; });
  return sh.getRange(2, 1, sh.getLastRow() - 1, H.length).getValues().map(function (r, k) {
    const g = function (n) { return ix[n] == null ? '' : r[ix[n]]; };
    const ve = g('visitado_em');
    return {
      row: k + 2, id: String(g('id')).trim(), semana: isoDe(g('semana')), data: isoDe(g('data')), dia: String(g('dia')),
      ordem: Number(g('ordem')) || 0, email: String(g('email')).trim().toLowerCase(), vendedor: String(g('vendedor')),
      cliente: String(g('cliente')), categoria: String(g('categoria')), endereco: String(g('endereco')), bairro: String(g('bairro')),
      cidade: String(g('cidade')), telefone: String(g('telefone')), lat: geo(g('lat')), lng: geo(g('lng')), objetivo: String(g('objetivo')),
      status: String(g('status') || 'PLANEJADO').trim().toUpperCase() || 'PLANEJADO', visitaId: String(g('visita_id')),
      visitadoEm: ve instanceof Date ? ve.getTime() : (ve ? new Date(ve).getTime() || null : null), resultado: String(g('resultado')),
      pontos: Number(g('pontos')) || 0, dist: g('dist_m') === '' ? null : Number(g('dist_m')), gpsOk: String(g('gps_ok')),
      obs: String(g('obs')), mapa: String(g('mapa')), placeId: String(g('place_id'))
    };
  }).filter(function (p) { return p.id && p.email; });
}
/** Atualiza colunas de uma parada (por nome de coluna). Deve ser chamada dentro do lock. */
function gravarParada(row, campos) {
  const sh = garantirAba('ROTEIRO');
  const H = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  const rg = sh.getRange(row, 1, 1, H.length), vals = rg.getValues()[0];
  Object.keys(campos).forEach(function (k) { const i = H.indexOf(k); if (i >= 0) vals[i] = campos[k]; });
  rg.setValues([vals]);
}
function paradaDoVendedor(id, email) {
  const p = lerRoteiro().find(function (x) { return x.id === String(id); });
  if (!p) throw erro('Parada da rota não encontrada (' + id + ').', 'negado');
  if (p.email !== email) throw erro('Esta parada da rota pertence a outro vendedor', 'negado');
  return p;
}
/** Visita registrada a partir de uma parada da rota: confere o GPS e calcula os pontos. */
function prepararVisitaRota(o, u, R) {
  delete o.rotaDist; delete o.rotaOk;
  let p = null;
  if (o.roteiroId) {
    try { p = paradaDoVendedor(o.roteiroId, u.email); } catch (e) { delete o.roteiroId; }
  }
  if (p) { const c = conferirGps(p, o.gps, R); o.rotaDist = c.dist; o.rotaOk = c.ok; o.rotaGps = c.rot; }
  o.pontos = pontosVisita(o, R);
  return p;
}
function marcarParadaVisitada(p, id, o, R) {
  const c = conferirGps(p, o.gps, R);
  gravarParada(p.row, { status: 'VISITADO', visita_id: id, visitado_em: new Date(o.ts || Date.now()), resultado: ST[o.status] || o.status,
    pontos: o.pontos, dist_m: c.dist == null ? '' : c.dist, gps_ok: c.rot });
}
/** "Não consegui visitar": exige motivo e foto da fachada. Com GPS no local, a parada sai da conta da meta do dia. */
function naoAtendido(u, b) {
  const o = b.obj || {};
  if (!String(o.motivo || '').trim()) throw erro('Informe o motivo de não ter visitado.', 'negado');
  if (!(o.fotos || []).length) throw erro('A foto da fachada é obrigatória.', 'negado');
  const R = regras();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const p = paradaDoVendedor(b.id, u.email);
    if (p.status === 'VISITADO') return {};
    const c = conferirGps(p, o.gps, R);
    gravarParada(p.row, { status: 'NAO_ATENDIDO', visitado_em: new Date(o.ts || Date.now()), pontos: 0,
      resultado: txt('Não atendido – ' + String(o.motivo).trim() + (String(o.obs || '').trim() ? ': ' + String(o.obs).trim() : '')),
      dist_m: c.dist == null ? '' : c.dist, gps_ok: c.rot, foto: links(o.fotos) });
  } finally { lock.releaseLock(); }
  return {};
}
/** Menu: resumo da rota e dos pontos da semana atual, por vendedor. */
function verRotaDaSemana() {
  migrar();
  const R = regras(), hojeIso = isoDia(new Date()), seg = somaDias(hojeIso, -((diaDe(hojeIso).getDay() + 6) % 7));
  const dias = []; for (let d = seg; d <= hojeIso; d = somaDias(d, 1)) dias.push(d);
  const vis = ler('VISITAS'), par = lerRoteiro();
  const linhas = vendedoresAtivos().filter(function (v) { return !v.pj; })
    .map(function (v) {
      const e = v.email, s = statsRota(e, dias, vis, par, R);
      const futuras = par.filter(function (p) { return p.email === e && p.data > hojeIso && p.data <= somaDias(seg, 6); }).length;
      return v.nome + ': ' + s.plan + ' paradas até hoje (' + s.vis + ' visitadas, ' + s.nao + ' não atendidas, ' + s.pend + ' pendentes, '
        + s.fora + ' fora do raio) · abordagens ' + s.abord + '/' + s.meta + ' · ' + s.pontos + ' pontos · ' + futuras + ' paradas nos próximos dias';
    });
  const t = 'Semana de ' + seg.split('-').reverse().join('/') + ' até hoje\n\n' + linhas.join('\n');
  Logger.log(t);
  avisar(t);
  return t;
}
/** Números de rota e pontos de um vendedor num conjunto de dias. */
function statsRota(email, dias, visitas, paradas, R) {
  const DS = {}; dias.forEach(function (d) { DS[d] = 1; });
  const vv = visitas.filter(function (v) { return v.uid === email && DS[v.data]; });
  const pp = paradas.filter(function (p) { return p.email === email && DS[p.data] && p.status !== 'CANCELADO'; });
  const r = { plan: pp.length, vis: 0, nao: 0, pend: 0, fora: 0, abord: 0, meta: 0, pontos: 0, rota100: 0 };
  pp.forEach(function (p) { if (p.status === 'VISITADO') r.vis++; else if (p.status === 'NAO_ATENDIDO') r.nao++; else r.pend++; });
  vv.forEach(function (v) { if (abordagemOk(v)) r.abord++; if (v.roteiroId && v.rotaOk === false) r.fora++; r.pontos += pontosVisita(v, R); });
  dias.forEach(function (d) {
    const pd = pp.filter(function (p) { return p.data === d; });
    const naoOk = pd.filter(function (p) { return p.status === 'NAO_ATENDIDO' && /^SIM/.test(p.gpsOk); }).length;
    if (pd.length) r.meta += Math.max(0, R.meta - naoOk);
    if (pd.length && pd.every(function (p) { return p.status !== 'PLANEJADO'; })) { r.rota100++; r.pontos += R.rota100; }
  });
  return r;
}

/** Painel do gestor: dados de toda a equipe no mês pedido (somente perfil GESTOR). */
function painel(u, b) {
  if (!u.gestor) throw erro('Acesso restrito ao gestor. Marque GESTOR na coluna perfil da aba VENDEDORES.', 'negado');
  const mes = /^\d{4}-\d{2}$/.test(String(b.mes)) ? String(b.mes) : Utilities.formatDate(new Date(), TZ, 'yyyy-MM');
  const vend = vendedoresAtivos().map(function (v) { v.ferias = !v.pj && emFerias(v.email, isoDia(new Date())); return v; });
  const pjs = {}; vend.forEach(function (v) { if (v.pj) pjs[v.email] = 1; });
  const todas = ler('VISITAS');
  const ultPed = {};
  todas.forEach(function (v) { if (v.pedido && v.pedido.total && (!ultPed[v.clienteId] || v.ts > ultPed[v.clienteId].ts)) ultPed[v.clienteId] = { ts: v.ts, total: v.pedido.total }; });
  const leve = function (v) { const o = Object.assign({}, v); delete o.fotosFachada; delete o.fotosVitrine; delete o.fotoFachada; delete o.fotoVitrine; return o; };
  const clientes = ler('CLIENTES').map(function (c) { const o = leve(c); if (ultPed[c.id]) { o.ultPedido = ultPed[c.id].ts; o.ultPedidoValor = ultPed[c.id].total; } return o; });
  // rota da semana atual (segunda a domingo), mesmo que a semana atravesse a virada do mês
  const hojeIso = isoDia(new Date()), seg = somaDias(hojeIso, -((diaDe(hojeIso).getDay() + 6) % 7)), dom = somaDias(seg, 6);
  const semVis = todas.filter(function (v) { return v.data >= seg && v.data <= dom && !pjs[v.uid]; }).map(function (v) {
    return { uid: v.uid, data: v.data, ts: v.ts, status: v.status, roteiroId: v.roteiroId || null, rotaOk: v.rotaOk, rotaDist: v.rotaDist,
      gps: v.gps ? { lat: v.gps.lat, lng: v.gps.lng, acc: v.gps.acc } : null, cargo: v.cargo, proxTipo: v.proxTipo, proxData: v.proxData, clienteNome: v.clienteNome };
  });
  const semPar = lerRoteiro().filter(function (p) { return p.data >= seg && p.data <= dom && !pjs[p.email]; });
  return {
    mes: mes, vendedores: vend, metas: lerMetas().filter(function (m) { return m.mes === mes; }),
    visitas: todas.filter(function (v) { return String(v.data).slice(0, 7) === mes; }).map(leve),
    km: ler('KM').filter(function (k) { return String(k.data).slice(0, 7) === mes && !pjs[k.uid]; }).map(function (k) { return { uid: k.uid, data: k.data, kmIni: k.kmIni, kmFim: k.kmFim }; }),
    clientes: clientes,
    rota: { seg: seg, dom: dom, hoje: hojeIso, paradas: semPar, visitas: semVis, regras: regras(), feriados: feriadosProximos(hojeIso) }
  };
}

function linha(tab, id, o, u) {
  const now = new Date();
  const J = JSON.stringify(o);
  if (tab === 'KM') return [id, u.email, u.nome, o.data, o.kmIni, o.kmFim == null ? '' : o.kmFim,
    o.kmFim == null ? '' : o.kmFim - o.kmIni, dt(o.hIni), dt(o.hFim), links(o.fotosIni), links(o.fotosFim),
    mapa(o.gpsIni), mapa(o.gpsFim), now, J];
  if (tab === 'CLIENTES') return [id, u.email, u.nome, txt(o.nome), txt(o.cidade), txt(o.endereco), txt(o.telefoneLoja),
    o.status || '', ST[o.status] || '', dt(o.ultima), txt(o.contatoNome), txt(o.contatoTel), o.nVisitas || 0,
    o.proxTipo || '', o.proxData ? String(o.proxData).replace('T', ' ') : '', links([o.fotoFachada]), links([o.fotoVitrine]),
    dt(o.criado), now, J, PERIOD[o.periodicidade] || '', txt(o.codigoCentral), dt(o.cadEnviadoEm), o.vinculo ? VINC[o.vinculo.st] || '' : ''];
  return [id, u.email, u.nome, o.data, hora(o.ts), o.clienteId, txt(o.clienteNome), txt(o.cidade), o.status, ST[o.status] || '',
    txt(o.contatoNome), txt(o.contatoTel), txt(o.cargo), txt(o.fornecedor), txt(o.precos), txt(o.obs), o.proxTipo || '',
    o.proxData ? String(o.proxData).replace('T', ' ') : '', links(o.fotosFachada), links(o.fotosVitrine), mapa(o.gps),
    o.gps ? o.gps.acc : '', now, J];
}

function salvar(u, b) {
  if (u.pj && (b.col === 'rota' || b.col === 'km')) throw erro('Representante PJ não registra KM nem rota no app.', 'negado');
  if (b.col === 'rota') return naoAtendido(u, b);
  const tab = COLS[b.col];
  if (!tab) throw erro('Tipo de registro inválido', 'negado');
  const id = String(b.id || '');
  if (!id) throw erro('Registro sem identificação', 'negado');
  const o = b.obj || {};
  delete o.id; o.uid = u.email;
  if (tab === 'KM' && o.kmFim != null && Number(o.kmFim) < Number(o.kmIni)) throw erro('KM final menor que o inicial', 'negado');
  if (tab === 'VISITAS' && !ST[o.status]) throw erro('Status de visita inválido', 'negado');
  if (tab === 'VISITAS') o.pedido = limparPedido(o.pedido);
  // representante PJ: a planilha não guarda localização, rota nem pontos (v8)
  if (tab === 'VISITAS' && u.pj) { ['gps', 'roteiroId', 'rotaOk', 'rotaDist', 'rotaGps', 'pontos'].forEach(function (k) { delete o[k]; }); o.pj = true; }
  const R = regras();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const parada = tab === 'VISITAS' && !u.pj ? prepararVisitaRota(o, u, R) : null;
    const sh = aba(tab);
    const hit = sh.getRange('A:A').createTextFinder(id).matchEntireCell(true).findNext();
    if (hit) {
      const dono = String(sh.getRange(hit.getRow(), 2).getValue()).toLowerCase();
      if (dono !== u.email) throw erro('Este registro pertence a outro vendedor', 'negado');
    }
    if (tab === 'CLIENTES') {
      // o vínculo é controlado só pelo servidor: vale o que está na planilha, não o que veio do celular
      let ant = null;
      if (hit) { try { ant = JSON.parse(sh.getRange(hit.getRow(), CAB.CLIENTES.indexOf('json') + 1).getValue()).vinculo; } catch (e) {} }
      delete o.vinculo;
      // distribuidor não tem comissão da Villa: nada vai para a base
      if (u.dist) delete o.codigoCentral;
      if (o.codigoCentral) o.vinculo = vincularComissao(id, o, u.nome, ant);
    }
    const row = linha(tab, id, o, u);
    if (hit) {
      sh.getRange(hit.getRow(), 1, 1, row.length).setValues([row]);
    } else sh.appendRow(row);
    if (tab === 'VISITAS') gravarPedido(id, o, u);
    if (parada) marcarParadaVisitada(parada, id, o, R);
  } finally { lock.releaseLock(); }
  if (tab === 'CLIENTES') return o.vinculo ? { vinculo: o.vinculo } : {};
  return tab === 'VISITAS' && !u.pj ? { pontos: o.pontos, rotaOk: o.rotaOk, rotaDist: o.rotaDist } : {};
}

/* ---------------- base de comissão (v10) ---------------- */
/** A base é a aba que recebe as respostas do formulário de clientes. O cálculo da comissão procura o código e usa a
 *  PRIMEIRA linha encontrada (vendedor e data). Por isso: nunca repete um código, nunca altera linha que não foi
 *  criada pelo app e localiza as colunas pelo cabeçalho. A linha do app leva a marca "APP VENDAS <id do cliente>". */
const VINC = { ok: 'REGISTRADO', outro: 'CÓDIGO DE OUTRO VENDEDOR', pend: 'PENDENTE' };
const BC = { cod: 'CÓDIGO CLIENTE', data: 'Carimbo de data/hora', usu: 'USUARIO', lanc: 'TIPO LANÇAMENTO', obs: 'OBSERVAÇÕES',
  tipo: 'TIPO DE VENDA', nome: 'RAZÃO SOCIAL / CLIENTE' };
function abrirBaseComissao() {
  const v = getCfg('BASE_COMISSAO');
  if (!v) return null;
  const m = v.match(/[-\w]{25,}/);
  if (!m) throw erro('BASE_COMISSAO inválida: cole o link da planilha.');
  const shs = SpreadsheetApp.openById(m[0]).getSheets();
  for (let i = 0; i < shs.length; i++) {
    if (!shs[i].getLastColumn()) continue;
    const h = shs[i].getRange(1, 1, 1, shs[i].getLastColumn()).getValues()[0].map(function (x) { return String(x).trim(); });
    const c = {};
    Object.keys(BC).forEach(function (k) { c[k] = h.indexOf(BC[k]) + 1; });
    if (Object.keys(c).every(function (k) { return c[k] > 0; })) return { sh: shs[i], c: c };
  }
  throw erro('Nenhuma aba da base de comissão tem as colunas ' + Object.keys(BC).map(function (k) { return BC[k]; }).join(', ') + '.');
}
function colBase(b, k) { return b.sh.getRange(1, b.c[k], b.sh.getLastRow(), 1).getValues().map(function (r) { return r[0]; }); }
/** Registra o código do cliente. Falha aqui não impede salvar o cliente: volta como pendente. Chamar dentro do lock. */
function vincularComissao(id, o, nome, ant) {
  const cod = String(o.codigoCentral).trim(), tipo = String(o.tipoVenda || 'CLIENTE NOVO');
  const r = function (st, msg) { return { st: st, codigo: cod, tipo: tipo, em: Date.now(), msg: msg || '' }; };
  if (ant && ant.st === 'ok' && ant.codigo === cod && ant.tipo === tipo) return ant;
  if (!/^\d{1,6}$/.test(cod)) return r('pend', 'Código inválido');
  try {
    const b = abrirBaseComissao();
    if (!b) return r('pend', 'BASE_COMISSAO não configurada');
    const usu = String(nome).trim().toUpperCase(), marca = 'APP VENDAS ' + id;
    const cods = colBase(b, 'cod'), usus = colBase(b, 'usu'), datas = colBase(b, 'data'), obs = colBase(b, 'obs');
    const minha = obs.indexOf(marca);
    const dono = cods.findIndex(function (x, i) { return i > 0 && i !== minha && String(x).trim() === cod; });
    if (dono > 0) {
      const mesmo = String(usus[dono]).trim().toUpperCase() === usu;
      // código corrigido para um já registrado: a linha antiga do app deixa de apontar para o cliente errado
      if (minha > 0) b.sh.getRange(minha + 1, b.c.cod).setValue('');
      return r(mesmo ? 'ok' : 'outro', mesmo ? 'Já estava registrado' : 'Código já registrado por outro vendedor');
    }
    let ln = minha + 1;
    if (minha < 1) {
      ln = cods.length;
      while (ln > 1 && cods[ln - 1] === '' && usus[ln - 1] === '' && datas[ln - 1] === '') ln--;
      ln++;
      if (ln > b.sh.getMaxRows()) b.sh.insertRowAfter(b.sh.getMaxRows());
      b.sh.getRange(ln, b.c.data).setValue(new Date(o.codigoEm || Date.now()));
      b.sh.getRange(ln, b.c.usu).setValue(usu);
      b.sh.getRange(ln, b.c.lanc).setValue('VENDA');
      b.sh.getRange(ln, b.c.obs).setValue(marca);
    }
    b.sh.getRange(ln, b.c.tipo).setValue(txt(tipo));
    b.sh.getRange(ln, b.c.nome).setValue(txt(o.razaoSocial || o.nome));
    b.sh.getRange(ln, b.c.cod).setValue(Number(cod));
    SpreadsheetApp.flush();
    return r('ok');
  } catch (e) { return r('pend', String(e && e.message || e)); }
}
/** Menu: só leitura. Confere se a base abre e se as colunas existem. */
function testarBaseComissao() {
  migrar();
  let t;
  try {
    const b = abrirBaseComissao();
    t = b ? 'Ligação certa com a aba ' + b.sh.getName() + ' (' + colBase(b, 'cod').filter(String).length + ' códigos, contando o cabeçalho). Nada foi gravado.'
      : 'Cole o link da planilha da base na chave BASE_COMISSAO da aba CONFIG e teste de novo.';
  } catch (e) { t = 'A ligação falhou: ' + (e && e.message || e); }
  avisar(t); return t;
}
/** Menu: tenta de novo os códigos que ainda não chegaram à base (ex.: digitados antes de configurar BASE_COMISSAO). */
function registrarCodigosPendentes() {
  migrar();
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let ok = 0, resto = 0;
  try {
    const sh = aba('CLIENTES'), n = sh.getLastRow(), jc = CAB.CLIENTES.indexOf('json') + 1;
    for (let i = 2; i <= n; i++) {
      let o; try { o = JSON.parse(sh.getRange(i, jc).getValue()); } catch (e) { continue; }
      if (!o.codigoCentral || (o.vinculo && o.vinculo.codigo === String(o.codigoCentral) && o.vinculo.st !== 'pend')) continue;
      o.vinculo = vincularComissao(String(sh.getRange(i, 1).getValue()), o, String(sh.getRange(i, 3).getValue()), o.vinculo);
      sh.getRange(i, jc).setValue(JSON.stringify(o));
      sh.getRange(i, CAB.CLIENTES.indexOf('base_comissao') + 1).setValue(VINC[o.vinculo.st]);
      if (o.vinculo.st === 'ok') ok++; else resto++;
    }
  } finally { lock.releaseLock(); }
  const t = ok + ' código(s) registrados' + (resto ? '; ' + resto + ' não registrados (veja a coluna base_comissao da aba CLIENTES)' : '') + '.';
  avisar(t); return t;
}

/* ---------------- pedidos ---------------- */
/** Confere o pedido vindo do app e recalcula subtotais e total no servidor. */
function limparPedido(p) {
  if (!p || !Array.isArray(p.itens)) return null;
  const n = function (x) { x = Number(x); return isFinite(x) ? x : NaN; };
  const r2 = function (x) { return Math.round(x * 100) / 100; };
  const itens = p.itens.map(function (i) {
    const q = n(i.qtd), pr = n(i.preco);
    if (!(q > 0) || q !== Math.floor(q) || q > 9999 || !(pr >= 0) || pr > 99999) throw erro('Item de pedido inválido', 'negado');
    return { produto: String(i.produto || ''), msg: String(i.msg || i.produto || ''), emb: String(i.emb || ''), qtd: q, preco: r2(pr), sub: r2(q * pr), ordem: n(i.ordem) || 0 };
  });
  if (!itens.length) return null;
  return { tabela: String(p.tabela || ''), vigencia: String(p.vigencia || ''), cond: String(p.cond || ''), itens: itens,
    total: r2(itens.reduce(function (s, i) { return s + i.sub; }, 0)), volumes: itens.reduce(function (s, i) { return s + i.qtd; }, 0) };
}

/** Uma linha por item na aba PEDIDOS; regrava as linhas se a visita for reenviada. */
function gravarPedido(id, o, u) {
  const sh = garantirAba('PEDIDOS');
  const achados = sh.getRange('A:A').createTextFinder(id).matchEntireCell(true).findAll();
  achados.map(function (c) { return c.getRow(); }).filter(function (r) { return r > 1; })
    .sort(function (a, b) { return b - a; }).forEach(function (r) { sh.deleteRow(r); });
  const p = o.pedido;
  if (!p) return;
  const now = new Date();
  const rows = p.itens.map(function (i, k) {
    return [id, k + 1, o.data, hora(o.ts), u.email, u.nome, o.clienteId, txt(o.clienteNome), txt(o.cidade), txt(p.tabela),
      txt(i.msg), txt(i.emb), i.qtd, i.preco, i.sub, p.total, p.volumes, txt(p.cond), txt(p.vigencia), now];
  });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

function salvarFoto(u, b) {
  const m = String(b.data || '').match(/^data:(image\/[\w+.-]+);base64,(.+)$/);
  if (!m) throw erro('Foto inválida', 'negado');
  const nome = String(b.lid || Utilities.getUuid()).replace(/[^\w-]/g, '') + '.jpg';
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    let pasta = DriveApp.getFolderById(getCfg('PASTA_FOTOS_ID'));
    [u.nome, Utilities.formatDate(new Date(), TZ, 'yyyy-MM')].forEach(function (n) {
      const it = pasta.getFoldersByName(n); pasta = it.hasNext() ? it.next() : pasta.createFolder(n);
    });
    const ex = pasta.getFilesByName(nome);
    if (ex.hasNext()) return { id: ex.next().getId() };
    const f = pasta.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], nome));
    try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    f.setDescription(u.email + ' · ' + (b.tipo || ''));
    return { id: f.getId() };
  } finally { lock.releaseLock(); }
}

/* ---------------- relatório D-1 ---------------- */
/* ---------------- calendário do disparo: segunda a sexta, exceto feriados ---------------- */
function isoDia(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }
function diaDe(iso) { const p = iso.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }
function somaDias(iso, n) { const d = diaDe(iso); d.setDate(d.getDate() + n); return isoDia(d); }
function pascoa(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mes = Math.floor((h + l - 7 * m + 114) / 31),
    dia = ((h + l - 7 * m + 114) % 31) + 1;
  return isoDia(new Date(y, mes - 1, dia, 12));
}
/** Feriados nacionais + Carnaval (seg e ter), Sexta-feira Santa e Corpus Christi + datas da chave FERIADOS na aba CONFIG. */
function feriados(y) {
  const f = {};
  ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].forEach(function (md) { f[y + '-' + md] = 1; });
  const p = pascoa(y);
  [-48, -47, -2, 60].forEach(function (n) { f[somaDias(p, n)] = 1; });
  String(getCfg('FERIADOS') || '').split(/[,;\s]+/).forEach(function (t) {
    const m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
    if (m && (!m[3] || +m[3] === y)) f[y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2)] = 1;
  });
  return f;
}
function diaDeDisparo(iso) { const w = diaDe(iso).getDay(); return w >= 1 && w <= 5 && !feriados(+iso.slice(0, 4))[iso]; }
/** Dias cobertos por um disparo em "hoje": do último dia de disparo anterior até ontem. Ex.: segunda cobre sexta, sábado e domingo. */
function periodoDoDisparo(hojeIso) {
  let ini = somaDias(hojeIso, -1), n = 0;
  while (!diaDeDisparo(ini) && n++ < 15) ini = somaDias(ini, -1);
  const dias = [];
  for (let d = ini; d < hojeIso; d = somaDias(d, 1)) dias.push(d);
  return dias;
}
/** Gatilho diário (HORA_RELATORIO): só envia em dia de disparo. */
function disparoGerencial() {
  const hojeIso = isoDia(new Date());
  if (!diaDeDisparo(hojeIso)) return;
  gerarRelatorio(periodoDoDisparo(hojeIso), false);
}
/** Menu: mostra os próximos 10 disparos e o período que cada um cobre. */
function verProximosDisparos() {
  const out = []; let d = isoDia(new Date()), n = 0;
  const br = function (iso) { return Utilities.formatDate(diaDe(iso), TZ, 'EEE dd/MM'); };
  while (out.length < 10 && n++ < 60) {
    if (diaDeDisparo(d)) { const p = periodoDoDisparo(d); out.push(br(d) + ' ' + (getCfg('HORA_RELATORIO') || 7) + 'h → ' + (p.length > 1 ? br(p[0]) + ' a ' + br(p[p.length - 1]) : br(p[0]))); }
    d = somaDias(d, 1);
  }
  const ativo = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'disparoGerencial' || t.getHandlerFunction() === 'relatorioD1'; });
  avisar((ativo ? 'Disparo automático ATIVO.' : 'Disparo automático DESATIVADO: use o item 2 do menu.') + '\nSegunda a sexta, exceto feriados (nacionais, Carnaval, Sexta-feira Santa, Corpus Christi e os da chave FERIADOS na aba CONFIG).\n\nPróximos envios:\n' + out.join('\n'));
}

function relatorioHoje() { gerarRelatorio([isoDia(new Date())], true); }

function avisar(t) { try { SpreadsheetApp.getUi().alert(t); } catch (e) {} }

/** Menu "Enviar relatório agora": envia o período que o disparo de hoje cobriria. Chamado por gatilho antigo: respeita o calendário. */
function relatorioD1(arg) {
  if (typeof arg === 'string') return gerarRelatorio([arg], false);
  if (arg && typeof arg === 'object') return disparoGerencial();
  gerarRelatorio(periodoDoDisparo(isoDia(new Date())), false);
}

function gerarRelatorio(dias, teste) {
  teste = teste === true;
  if (!dias || !dias.length) return;
  const DS = {}; dias.forEach(function (d) { DS[d] = 1; });
  const br = function (iso) { return iso.split('-').reverse().slice(0, 2).join('/'); };
  const sem = function (iso) { return Utilities.formatDate(diaDe(iso), TZ, 'EEE'); };
  const multi = dias.length > 1;
  const diaBr = multi ? sem(dias[0]) + ' ' + br(dias[0]) + ' a ' + sem(dias[dias.length - 1]) + ' ' + br(dias[dias.length - 1]) : br(dias[0]) + '/' + dias[0].slice(0, 4);
  const agora = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm");
  const todosV = vendedoresAtivos();
  // atividade diária (KM, visitas, horários, rota, alertas e RESUMO_DIARIO) só da equipe CLT; PJ entra só com resultado (v8)
  const vend = todosV.filter(function (v) { return !v.pj; }), reps = todosV.filter(function (v) { return v.pj; });
  const kmT = ler('KM').filter(function (o) { return DS[o.data]; });
  const visT = ler('VISITAS').filter(function (o) { return DS[o.data]; });
  const cli = ler('CLIENTES');
  const R = regras(), par = lerRoteiro();
  const quando = function (ts) { return ts ? Utilities.formatDate(new Date(ts), TZ, multi ? 'dd/MM HH:mm' : 'HH:mm') : ''; };

  const calc = function (v, km, vis, ds) {
    const kk = km.filter(function (x) { return x.uid === v.email; });
    const vv = vis.filter(function (x) { return x.uid === v.email; }).sort(function (a, b) { return a.ts - b.ts; });
    const g = function (s) { return vv.filter(function (x) { return GRUPO[x.status] === s; }).length; };
    const abertos = kk.filter(function (k) { return k.kmFim == null; }).length;
    const kmR = kk.filter(function (k) { return k.kmFim != null; }).reduce(function (s, k) { return s + (k.kmFim - k.kmIni); }, 0);
    return {
      v: v, kmR: kk.length ? kmR : '', kmSt: abertos ? 'Não encerrado' + (abertos > 1 ? ' (' + abertos + ' dias)' : '') : !kk.length ? 'Não iniciado' : 'OK',
      n: vv.length, venda: g('venda'), deg: g('degustacao'), neg: g('negociacao'), nv: g('nao_venda'),
      conv: vv.length ? Math.round(g('venda') / vv.length * 100) : 0,
      ini: vv.length ? quando(vv[0].ts) : '', fim: vv.length ? quando(vv[vv.length - 1].ts) : '',
      semGps: vv.filter(function (x) { return !x.gps; }).length,
      atras: cli.filter(function (c) { return c.uid === v.email && c.proxData && c.proxData < agora; }).length,
      ped: vv.reduce(function (s, x) { return s + (x.pedido && x.pedido.total || 0); }, 0),
      rota: statsRota(v.email, ds, vis, par, R),
      ferias: ds.every(function (d) { return emFerias(v.email, d); })
    };
  };
  // o período sempre começa num dia útil: todos os vendedores aparecem, com alerta se não trabalharam
  const L = vend.map(function (v) { return calc(v, kmT, visT, dias); });
  const km = kmT, vis = visT;

  // histórico na aba RESUMO_DIARIO: uma linha por vendedor e por dia (o teste de hoje não grava)
  const rs = aba('RESUMO_DIARIO');
  if (!teste) dias.forEach(function (dia) {
    const kmD = kmT.filter(function (o) { return o.data === dia; }), visD = visT.filter(function (o) { return o.data === dia; });
    const LD = vend.map(function (v) { return calc(v, kmD, visD, [dia]); });
    if (!diaDeDisparo(dia) && !LD.some(function (x) { return x.n || x.kmR !== '' || x.kmSt !== 'Não iniciado'; })) return; // fim de semana/feriado sem atividade
    if (rs.getLastRow() > 1) {
      const datas = rs.getRange(2, 1, rs.getLastRow() - 1, 1).getDisplayValues();
      for (let i = datas.length - 1; i >= 0; i--) if (datas[i][0] === dia || datas[i][0] === dia.split('-').reverse().join('/')) rs.deleteRow(i + 2);
    }
    LD.forEach(function (x) {
      const r = x.rota;
      rs.appendRow(["'" + dia, x.v.nome, x.v.email, x.kmR, x.kmSt, x.n, x.venda, x.deg, x.neg, x.nv, x.conv, x.ini, x.fim, x.semGps, x.atras,
        r.plan, r.vis, r.nao, r.pend, r.fora, r.abord, r.meta, r.pontos]);
    });
  });

  // e-mail
  const T = L.reduce(function (a, x) { a.km += Number(x.kmR || 0); a.n += x.n; a.venda += x.venda; a.deg += x.deg; a.neg += x.neg; a.nv += x.nv; return a; },
    { km: 0, n: 0, venda: 0, deg: 0, neg: 0, nv: 0 });
  const reais = function (v) { return 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  T.ped = L.reduce(function (s, x) { return s + x.ped; }, 0);
  const conv = T.n ? Math.round(T.venda / T.n * 100) : 0;
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  const th = 'style="text-align:left;padding:8px;background:#3a2416;color:#fff;font-size:12px"';
  const td = 'style="padding:8px;border-bottom:1px solid #e4dacb;font-size:13px"';
  const tdr = 'style="padding:8px;border-bottom:1px solid #e4dacb;font-size:13px;text-align:right"';
  const card = function (rot, val) { return '<td style="padding:10px 14px;background:#f4f1ec;border-radius:8px;text-align:center"><div style="font-size:22px;font-weight:800">' + val + '</div><div style="font-size:12px;color:#6f5e50">' + rot + '</div></td>'; };
  const alerta = function (x) {
    if (x.ferias && !x.n) return '<span style="color:#6f5e50">Férias</span>';
    const a = [];
    if (x.kmSt !== 'OK') a.push('KM ' + x.kmSt.toLowerCase());
    if (x.n === 0) a.push('sem visitas');
    if (x.semGps) a.push(x.semGps + ' sem GPS');
    if (x.atras) a.push(x.atras + ' agenda(s) atrasada(s)');
    if (x.rota.pend) a.push(x.rota.pend + ' parada(s) da rota sem registro');
    if (x.rota.fora) a.push(x.rota.fora + ' fora do raio');
    return a.length ? '<span style="color:#b42318">' + a.join(' · ') + '</span>' : '<span style="color:#1f7a45">OK</span>';
  };
  let h = '<div style="font-family:Arial,sans-serif;color:#22160d;max-width:760px">';
  h += '<div style="background:#3a2416;color:#fff;padding:16px 18px;border-radius:10px 10px 0 0"><div style="font-size:20px;font-weight:800">Vendas externas · ' + diaBr + '</div><div style="font-size:13px;opacity:.8">' + (teste ? 'TESTE · dados de hoje até ' + agora.slice(11) + ' (parcial)' : multi ? 'Relatório do período (' + dias.length + ' dias, desde o último dia útil)' : 'Relatório D-1') + ' · Villa Crocante</div></div>';
  h += '<table style="border-collapse:separate;border-spacing:8px;margin:8px 0"><tr>' + card('Visitas', T.n) + card('Vendas', T.venda) + card('Conversão', conv + '%') + card('Degustações', T.deg) + card('Não vendas', T.nv) + card('KM rodados', T.km) + card('Pedidos', reais(T.ped)) + '</tr></table>';
  h += '<h3 style="margin:16px 0 6px">Por vendedor</h3><table style="border-collapse:collapse;width:100%"><tr><th ' + th + '>Vendedor</th><th ' + th + '>KM</th><th ' + th + '>Visitas</th><th ' + th + '>Vendas</th><th ' + th + '>Degust.</th><th ' + th + '>Negoc.</th><th ' + th + '>Não venda</th><th ' + th + '>Conv.</th><th ' + th + '>' + (multi ? 'Pedidos' : '1ª / última') + '</th><th ' + th + '>Alertas</th></tr>';
  L.forEach(function (x) {
    h += '<tr><td ' + td + '><b>' + esc(x.v.nome) + '</b></td><td ' + tdr + '>' + (x.kmR === '' ? '–' : x.kmR) + '</td><td ' + tdr + '>' + x.n + '</td><td ' + tdr + '>' + x.venda + '</td><td ' + tdr + '>' + x.deg + '</td><td ' + tdr + '>' + x.neg + '</td><td ' + tdr + '>' + x.nv + '</td><td ' + tdr + '>' + x.conv + '%</td><td ' + td + '>' + (multi ? (x.ped ? reais(x.ped) : '–') : x.ini ? x.ini + ' – ' + x.fim : '–') + '</td><td ' + td + '>' + alerta(x) + '</td></tr>';
  });
  h += '</table>';
  const LR = L.filter(function (x) { return x.rota.plan || x.rota.abord; });
  if (LR.length) {
    h += '<h3 style="margin:18px 0 6px">Rota e pontos</h3><table style="border-collapse:collapse;width:100%"><tr><th ' + th + '>Vendedor</th><th ' + th + '>Paradas</th><th ' + th + '>Visitadas</th><th ' + th + '>Não atendidas</th><th ' + th + '>Pendentes</th><th ' + th + '>Fora do raio</th><th ' + th + '>Abordagens / meta</th><th ' + th + '>Pontos</th></tr>';
    LR.forEach(function (x) {
      const r = x.rota, bate = r.meta ? r.abord >= r.meta : true;
      h += '<tr><td ' + td + '><b>' + esc(x.v.nome) + '</b></td><td ' + tdr + '>' + r.plan + '</td><td ' + tdr + '>' + r.vis + '</td><td ' + tdr + '>' + r.nao + '</td><td ' + tdr + '>' + (r.pend ? '<span style="color:#b42318">' + r.pend + '</span>' : 0) + '</td><td ' + tdr + '>' + (r.fora ? '<span style="color:#b42318">' + r.fora + '</span>' : 0) + '</td><td ' + tdr + '><span style="color:' + (bate ? '#1f7a45' : '#b42318') + '">' + r.abord + ' / ' + r.meta + '</span></td><td ' + tdr + '><b>' + r.pontos + '</b>' + (r.rota100 ? ' <span style="color:#6f5e50">(' + r.rota100 + 'x rota 100%)</span>' : '') + '</td></tr>';
    });
    h += '</table><p style="font-size:12px;color:#6f5e50;margin:6px 0 0">Abordagem válida: visita da rota com GPS a até ' + R.raio + ' m da parada (mais a precisão do GPS) ou visita fora da rota com GPS. Pontos: visita ' + R.visita + ', registro completo +' + R.completo + ', venda +' + R.venda + ', rota do dia 100% +' + R.rota100 + '.</p>';
  }
  if (reps.length) {
    h += '<h3 style="margin:18px 0 6px">Representantes PJ e distribuidores · resultado</h3><table style="border-collapse:collapse;width:100%"><tr><th ' + th + '>Representante</th><th ' + th + '>Pedidos</th><th ' + th + '>Valor</th><th ' + th + '>Clientes novos</th></tr>';
    reps.forEach(function (v) {
      const pv = vis.filter(function (x) { return x.uid === v.email && x.pedido && x.pedido.total; });
      const val = pv.reduce(function (s, x) { return s + x.pedido.total; }, 0);
      const nov = cli.filter(function (c) { return c.uid === v.email && c.criado && DS[isoDia(new Date(c.criado))]; }).length;
      h += '<tr><td ' + td + '><b>' + esc(v.nome) + '</b>' + (v.dist ? ' (distribuidor)' : '') + '</td><td ' + tdr + '>' + pv.length + '</td><td ' + tdr + '>' + (val ? reais(val) : '–') + '</td><td ' + tdr + '>' + nov + '</td></tr>';
    });
    h += '</table><p style="font-size:12px;color:#6f5e50;margin:6px 0 0">Representantes PJ e distribuidores aparecem só com resultado comercial: sem KM, horários, rota, pontos ou alertas de atividade. Os valores não entram nos totais acima.</p>';
  }
  const nv = vis.filter(function (x) { return GRUPO[x.status] === 'nao_venda'; });
  if (nv.length) {
    const mot = {};
    nv.forEach(function (x) { mot[x.status] = (mot[x.status] || 0) + 1; });
    h += '<h3 style="margin:18px 0 6px">Motivos de não venda</h3><table style="border-collapse:collapse;width:100%">';
    Object.keys(mot).sort(function (a, b) { return mot[b] - mot[a]; }).forEach(function (k) { h += '<tr><td ' + td + '>' + esc(ST[k]) + '</td><td ' + tdr + '><b>' + mot[k] + '</b></td></tr>'; });
    h += '</table>';
  }
  const pr = vis.filter(function (x) { return x.status === 'nv_preco'; });
  if (pr.length) {
    const nomeDe = function (e) { const v = todosV.find(function (y) { return y.email === e; }); return v ? v.nome : e; };
    h += '<h3 style="margin:18px 0 6px">Concorrência – perdas por preço</h3><table style="border-collapse:collapse;width:100%"><tr><th ' + th + '>Cliente</th><th ' + th + '>Fornecedor atual</th><th ' + th + '>Preços praticados</th><th ' + th + '>Vendedor</th></tr>';
    pr.forEach(function (x) { h += '<tr><td ' + td + '>' + esc(x.clienteNome) + '<br><span style="color:#6f5e50">' + esc(x.cidade) + '</span></td><td ' + td + '>' + esc(x.fornecedor) + '</td><td ' + td + '>' + esc(x.precos) + '</td><td ' + td + '>' + esc(nomeDe(x.uid)) + '</td></tr>'; });
    h += '</table>';
  }
  const vendas = vis.filter(function (x) { return x.status === 'venda'; });
  if (vendas.length) {
    h += '<h3 style="margin:18px 0 6px">Negócios fechados</h3><ul style="font-size:13px;padding-left:18px">';
    vendas.forEach(function (x) { h += '<li>' + esc(x.clienteNome) + ' (' + esc(x.cidade) + ')' + (x.pedido ? ' – <b>pedido ' + reais(x.pedido.total) + '</b>, ' + x.pedido.volumes + ' vol., tabela ' + esc(x.pedido.tabela) : ' – sem pedido') + (x.obs ? ' – ' + esc(x.obs) : '') + '</li>'; });
    h += '</ul>';
  }
  h += '<p style="font-size:12px;color:#6f5e50;margin-top:18px">Detalhes, fotos e localização nas abas VISITAS, PEDIDOS, KM e RESUMO_DIARIO da planilha: <a href="' + planilha().getUrl() + '">abrir planilha</a>.</p></div>';

  const para = getCfg('RELATORIO_EMAILS');
  if (!para) return avisar('Relatório não enviado: preencha RELATORIO_EMAILS na aba CONFIG.');
  MailApp.sendEmail({ to: para, subject: (teste ? '[TESTE] ' : '') + 'Villa Crocante · Vendas externas · ' + (teste ? 'HOJE ' : multi ? '' : 'D-1 ') + diaBr + ' · ' + T.n + ' visitas, ' + T.venda + ' vendas', htmlBody: h, name: 'App Vendas Villa Crocante' });
  avisar('Relatório ' + (teste ? 'de teste (hoje, ' : '(') + diaBr + ') enviado para: ' + para);
}
