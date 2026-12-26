const $ = i => document.getElementById(i), app = $('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const guarda = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { } } };
const liso = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dBR = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '';
const pl = (n, s, p) => n.toLocaleString('pt-BR') + ' ' + (n === 1 ? s : p);
const cpfBR = c => c ? c.replace(/(\d{3})(\d{3})(\d{3})(\d\d)/, '$1.$2.$3-$4') : '';
const PASSOS = ['Cadastro', 'Documentos', 'Medição', 'Projeto', 'Edital', 'CRF', 'Cartório', 'Registrado', 'Entregue'];
const CAMINHOS = ['REURB-S do bairro', 'REURB-S de lote avulso', 'REURB-E por advogado', 'REURB-E particular'];
const TIPOS = ['Reunião de lançamento', 'Reunião', 'Apresentação', 'Entrega de escrituras', 'Visita ou medição', 'Edital', 'Cartório', 'Processo', 'Outro'];
/* Lista do requerimento de regularização fundiária da SEMDURB. */
const DOCS = { rg: 'Identidade (e do cônjuge)', cpf: 'CPF (e do cônjuge)', residencia: 'Comprovante de residência', renda: 'Comprovante de renda atualizado', certidao: 'Certidão de nascimento ou casamento', quitacao: 'Comprovante de quitação do contrato', iptu: 'Comprovante de IPTU, se tiver', cnd: 'Certidão negativa de débito municipal', cadunico: 'Cadastro Único atualizado', aquisicao: 'Documento de compra ou doação do imóvel', autonomo: 'Declaração de trabalho autônomo, se for o caso', moradia: 'Declaração de moradia, sem documento do imóvel', uniao: 'Declaração de união estável', desprovimento: 'Declaração de que não tem outro imóvel', provimento: 'Declaração de que tem outro imóvel', outros: 'Outros documentos' };
const SD = { ok: ['Entregue', '#1f7a43'], falta: ['Falta', '#b9540a'], prob: ['Problema', '#b3261e'], nao: ['Não precisa', '#6b7690'] };
const corP = p => p === 'Entregue' ? '#1f7a43' : p === 'Registrado' ? '#2452b5' : p ? '#b9540a' : '#6b7690';
const semP = 'Passo a conferir';
let D = null, tela = 'painel', Q = { t: '', bairro: '', etapa: '', caminho: '', passo: '', so: '' }, lim = 60, aberto = null, EV = { bairro: '', tipo: '' }, volta = 0;

async function chama(a, p = {}) {
  let r;
  try { r = await (await fetch(API, { method: 'POST', body: JSON.stringify({ a, t: guarda.get('rj_t'), ...p }) })).json(); }
  catch { throw new Error('Sem conexão. O que você preencheu continua aqui: tente de novo.'); }
  if (r.ok) return r.d;
  const e = new Error(r.erro); if (r.sair) { guarda.set('rj_t', null); e.sair = true; } throw e;
}
const posso = (...ps) => ps.includes(D.eu.papel), edita = () => posso('gestor', 'equipe');
function avisa(t) { $('aviso').textContent = t; $('aviso').hidden = !t; clearTimeout(avisa.t); if (t) avisa.t = setTimeout(() => $('aviso').hidden = true, 5000); }
const docs = f => { try { return JSON.parse(f.docs || '{}'); } catch { return {}; } };
const pend = f => Object.entries(docs(f)).filter(([, d]) => d.s === 'falta' || d.s === 'prob');
const ops = (l, v, z) => `<option value="">${z}</option>` + l.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
const bairros = () => [...new Set([...D.fichas, ...D.reurbs].map(x => x.bairro).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
const etapas = () => [...new Set([...D.fichas, ...D.reurbs].map(x => x.etapa).filter(Boolean))].sort((a, b) => parseInt(a) - parseInt(b));

/* ----- entrada ----- */
function entrada(msg) {
  D = null; $('nav').hidden = $('atualiza').hidden = true; $('quem').textContent = '';
  app.innerHTML = `<form class="ent" id="fe"><img src="logo.png" alt="Regulariza João Neiva" width="640" height="339"><p class="m">Controle das REURBs. Uso da equipe da SEMDURB.</p><label for="cod">Código de acesso</label><input id="cod" inputmode="numeric" autocomplete="off" maxlength="12" required><p class="er" role="alert">${esc(msg || '')}</p><button class="b p g">Entrar</button></form>`;
  $('fe').onsubmit = async e => { e.preventDefault(); await faz(e.submitter, async () => { const r = await chama('entrar', { codigo: $('cod').value }); guarda.set('rj_t', r.t); await carrega(); }); };
}
async function carrega() { D = await chama('dados'); $('quem').textContent = D.eu.nome; $('nav').hidden = $('atualiza').hidden = false; desenha(); }
/* Um botão por vez, com o erro escrito perto dele. */
async function faz(b, f) {
  const lin = b && b.closest('.lin'), cx = b && b.closest('.doc,form,dialog');
  const p = (cx && cx.querySelector('.er')) || (lin && lin.nextElementSibling && lin.nextElementSibling.matches('.er') ? lin.nextElementSibling : null); if (p) p.textContent = ''; const t = b && b.textContent;
  if (b) { b.disabled = true; if (b.tagName === 'BUTTON') b.textContent = 'Aguarde…'; }
  try { await f(); return true; } catch (e) { if (e.sair) { fechaD(); entrada(e.message); } else if (p && p.isConnected) p.textContent = e.message; else avisa(e.message); return false; }
  finally { if (b && b.isConnected) { b.disabled = false; if (b.tagName === 'BUTTON') b.textContent = t; } }
}
const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const NAV = { painel: ['Painel', I('<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6"/>')], pessoas: ['Pessoas', I('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>')], eventos: ['Eventos', I('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>')], memoria: ['Memória', I('<path d="M12 7c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V5c-4 0-7 0-9 2zM12 7v14"/>')], mais: ['Mais', I('<path d="M4 6h16M4 12h16M4 18h16"/>')] };
function desenha() {
  $('nav').innerHTML = Object.entries(NAV).map(([k, [n, i]]) => `<button data-tela="${k}" ${k === tela ? 'aria-current="page"' : ''}>${i}${n}</button>`).join('');
  if (aberto) { const f = D.fichas.find(x => x.id === aberto); if (f) return verFicha(f); aberto = null; }
  ({ painel, pessoas, eventos, memoria, mais })[tela]();
}

/* ----- painel ----- */
const conta = l => ({ n: l.length, reg: l.filter(f => f.passo === 'Registrado' || f.passo === 'Entregue').length, ent: l.filter(f => f.passo === 'Entregue').length, pen: l.filter(f => pend(f).length).length, res: l.filter(f => f.resgate).length, conf: l.filter(f => f.conferir).length });
function painel() {
  const t = conta(D.fichas), al = D.fichas.filter(f => f.allan), px = D.eventos.filter(e => e.st === 'Marcado' && e.data >= D.hoje).sort((a, b) => a.data.localeCompare(b.data)).slice(0, 4), pz = D.reurbs.filter(r => r.prazo).sort((a, b) => a.prazo.localeCompare(b.prazo)).slice(0, 5);
  const bs = [...bairros(), ''].map(b => { const l = D.fichas.filter(f => (f.bairro || '') === b), rs = D.reurbs.filter(r => r.bairro === b).sort((x, y) => (y.protocolo || '').localeCompare(x.protocolo || '')); return { b, c: conta(l), rs, tr: rs.find(r => r.trava) }; }).filter(x => x.c.n || x.rs.length);
  app.innerHTML = `<div class="pag"><h1>Todas as REURBs</h1>
<div class="num"><button data-so=""><b>${t.n}</b>fichas de moradores</button><button data-so="reg"><b>${t.reg}</b>com matrícula registrada</button><button data-so="ent"><b>${t.ent}</b>escrituras com entrega anotada</button><button data-so="pen"><b>${t.pen}</b>com documento pendente</button><button data-so="res"><b>${t.res}</b>na lista de resgate</button><button data-so="conf"><b>${t.conf}</b>para conferir</button><button data-so="allan"><b>${al.length}</b>precisam do Allan</button><button data-tela="eventos"><b>${px.length}</b>próximos eventos</button></div>
<p class="m">Os números de registro e entrega só contam o que foi conferido pela equipe. Processo arquivado não prova escritura entregue.</p>
${al.length ? `<h2>Precisa do Allan</h2><div class="lst">${al.slice(0, 20).map(f => `<button class="pes" data-ficha="${f.id}"><b>${esc(f.nome || f.processo)}</b><span class="tr">${esc(f.motivo)}</span></button>`).join('')}</div>` : ''}
${px.length ? `<h2>Próximos eventos</h2>${px.map(linEv).join('')}` : ''}
${pz.length ? `<h2>Prazos</h2>${pz.map(r => `<p><b>${dBR(r.prazo)}</b> ${esc(nomeR(r))}${r.proximo ? ': ' + esc(r.proximo) : ''}${r.prazo < D.hoje ? ' <span class="tr">vencido</span>' : ''}</p>`).join('')}` : ''}
<div class="topo"><h2>Por bairro</h2>${edita() ? '<button class="b" data-reurb="">Nova REURB</button>' : ''}</div>
${bs.map(({ b, c, rs, tr }) => `<details class="bai"><summary><b>${esc(b || 'Bairro não informado')}</b><span>${pl(c.n, 'ficha', 'fichas')}${c.reg ? `, ${c.reg} com matrícula` : ''}${c.pen ? `, ${c.pen} com pendência` : ''}${rs.length ? `, ${pl(rs.length, 'REURB', 'REURBs')}` : ''}${tr ? '<br><span class="tr">Trava: ' + esc(tr.trava) + '</span>' : ''}</span><i>Abrir</i></summary><div class="cx">${c.n ? `<div class="lin"><button class="b p" data-bairro="${esc(b || '-')}">Ver as ${c.n} fichas</button></div>` : ''}${rs.map(linR).join('')}</div></details>`).join('')}</div>`;
}
const nomeR = r => r.bairro + (r.etapa ? ', ' + r.etapa + ' etapa' : '');
const linR = r => `<div class="doc"><h3>${esc(nomeR(r))}</h3><p class="m">Processo geral ${esc(r.geral || 'não informado')}${r.protocolo ? ', de ' + dBR(r.protocolo) : ''}${r.caminho ? ' · ' + esc(r.caminho) : ''}</p>${r.parceria ? `<p>Parceria: ${esc(r.parceria)}</p>` : ''}<p><span class="et" style="--c:${corP(r.passo)}">${esc(r.passo || semP)}</span></p>${[r.imoveis && r.imoveis + ' imóveis', r.matricula && 'matrícula-mãe ' + r.matricula].filter(Boolean).length ? `<p>${esc([r.imoveis && r.imoveis + ' imóveis', r.matricula && 'matrícula-mãe ' + r.matricula].filter(Boolean).join(', '))}</p>` : ''}${r.trava ? `<p class="tr">Trava: ${esc(r.trava)}</p>` : ''}${r.proximo ? `<p>Próximo passo: ${esc(r.proximo)}${r.prazo ? ' até ' + dBR(r.prazo) : ''}</p>` : ''}${r.resumo ? `<p class="m">${esc(r.resumo)}</p>` : ''}${edita() ? `<div class="lin"><button class="b" data-reurb="${r.id}">Atualizar esta REURB</button></div>` : ''}</div>`;

/* ----- pessoas: busca, filtros e tabela geral ----- */
const SO = { reg: ['Com matrícula registrada', f => ['Registrado', 'Entregue'].includes(f.passo)], ent: ['Com entrega anotada', f => f.passo === 'Entregue'], pen: ['Com documento pendente', f => pend(f).length], res: ['Lista de resgate', f => f.resgate], conf: ['Para conferir', f => f.conferir], allan: ['Precisam do Allan', f => f.allan], tel: ['Sem telefone', f => !f.telefone] };
function acha() {
  const t = liso(Q.t).trim(), n = Q.t.replace(/\D/g, ''), ps = t.split(/\s+/).filter(Boolean), soNum = /^[\d.\-\/\s]+$/.test(Q.t.trim());
  return D.fichas.filter(f => {
    if (Q.bairro && (f.bairro || '-') !== Q.bairro) return false; if (Q.etapa && f.etapa !== Q.etapa) return false; if (Q.caminho && f.caminho !== Q.caminho) return false;
    if (Q.passo && (f.passo || semP) !== Q.passo) return false; if (Q.so && !SO[Q.so][1](f)) return false; if (!t) return true;
    if (soNum) return (n.length > 2 && (f.cpf || '').includes(n)) || (f.processo || '').includes(Q.t.trim()) || (f.matricula || '') === n || (n.length > 5 && (f.telefone || '').includes(n));
    const a = liso([f.nome, f.endereco, f.particular].join(' ')); return ps.every(p => a.includes(p));
  }).sort((a, b) => (a.nome || '\uffff').localeCompare(b.nome || '\uffff', 'pt'));
}
function pessoas() {
  const sel = (k, l, z) => `<select data-q="${k}" aria-label="${z}">${ops(l, Q[k], z)}</select>`;
  app.innerHTML = `<div class="pag"><div class="topo"><h1>Pessoas</h1>${edita() ? '<button class="b p" data-nova>Nova ficha</button>' : ''}</div>
<div class="busca"><input id="busca" type="search" placeholder="Nome, CPF, processo ou matrícula" aria-label="Buscar por nome, CPF, processo ou matrícula" value="${esc(Q.t)}" autocomplete="off">
<div class="fil"><select data-q="bairro" aria-label="Bairro"><option value="">Todos os bairros</option>${bairros().map(b => `<option ${b === Q.bairro ? 'selected' : ''}>${esc(b)}</option>`).join('')}<option value="-" ${Q.bairro === '-' ? 'selected' : ''}>Bairro não informado</option></select>${sel('etapa', etapas(), 'Todas as etapas')}${sel('passo', [semP, ...PASSOS], 'Todos os passos')}${sel('caminho', CAMINHOS, 'Todos os caminhos')}<select data-q="so" aria-label="Situação"><option value="">Todas as situações</option>${Object.entries(SO).map(([k, [n]]) => `<option value="${k}" ${k === Q.so ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div><div id="res"></div></div>`; resultado();
}
const et = f => `<span class="et" style="--c:${corP(f.passo)}">${esc(f.passo || semP)}</span>`;
function resultado() {
  const l = acha(), v = l.slice(0, lim), filtrou = Object.values(Q).some(Boolean);
  $('res').innerHTML = `<div class="lin"><b>${pl(l.length, 'ficha', 'fichas')}</b>${filtrou ? '<button class="b" data-limpa>Limpar busca</button>' : ''}${posso('gestor') && l.length ? '<button class="b" data-planilha>Baixar em planilha</button>' : ''}</div>${l.length ? `
<div class="lst fichas-cel">${v.map(f => `<button class="pes" data-ficha="${f.id}"><b>${esc(f.nome || 'Sem nome no sistema')}</b><span class="m">${esc([f.bairro || 'Bairro não informado', f.etapa && f.etapa + ' etapa', f.processo, f.matricula && 'matrícula ' + f.matricula].filter(Boolean).join(' · '))}</span><br>${et(f)}${pend(f).length ? ` <span class="tr">${pl(pend(f).length, 'documento pendente', 'documentos pendentes')}</span>` : ''}</button>`).join('')}</div>
<div class="rol"><table><thead><tr><th>Beneficiário</th><th>Bairro</th><th>Etapa</th><th>Processo</th><th>Matrícula</th><th>Telefone</th><th>Situação</th><th>Data do registro</th><th>Pendências e observações</th></tr></thead><tbody>${v.map(f => `<tr><td><button data-ficha="${f.id}">${esc(f.nome || 'Sem nome')}</button></td><td>${esc(f.bairro)}</td><td>${esc(f.etapa)}</td><td>${esc(f.processo)}</td><td>${esc(f.matricula)}</td><td>${esc(f.telefone)}</td><td>${et(f)}</td><td>${dBR(f.registro)}</td><td>${esc([pend(f).map(([k, d]) => DOCS[k] + (d.s === 'prob' ? ' (problema)' : '')).join(', '), f.obs, f.conferir].filter(Boolean).join('. '))}</td></tr>`).join('')}</tbody></table></div>
${l.length > lim ? `<div class="lin"><button class="b" data-mais>Mostrar mais ${Math.min(60, l.length - lim)}</button></div>` : ''}` : '<p class="car">Ninguém encontrado. Tente só o primeiro nome ou limpe os filtros. Se a ficha ainda não tem CPF, procure pelo nome.</p>'}`;
}
function planilha() {
  const c = [['Beneficiário', 'nome'], ['CPF', 'cpf'], ['Bairro', 'bairro'], ['Etapa', 'etapa'], ['Matrícula', 'matricula'], ['Telefone', 'telefone'], ['Situação', 'passo'], ['Observações', 'obs'], ['Data do registro', 'registro'], ['Processo individual', 'processo'], ['Processo geral', 'geral'], ['Caminho', 'caminho'], ['Endereço', 'endereco'], ['Quadra', 'quadra'], ['Lote', 'lote'], ['CRF', 'crf'], ['Escritura entregue em', 'entregue'], ['Recebida por', 'recebeu'], ['Responsável', 'responsavel']];
  /* Aspas simples na frente de = + - @ impedem que um texto vire fórmula na planilha. */
  const cel = v => { v = String(v ?? '').replace(/^\d{4}-\d\d-\d\d$/, dBR); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const x = [c.map(k => cel(k[0])).concat('"Documentos pendentes"').join(';'), ...acha().map(f => c.map(k => cel(f[k[1]])).concat(cel(pend(f).map(([k]) => DOCS[k]).join(', '))).join(';'))].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + x], { type: 'text/csv' })); a.download = 'regulariza-jn-' + D.hoje + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ----- ficha ----- */
function verFicha(f) {
  const d = docs(f), i = PASSOS.indexOf(f.passo), pd = pend(f), campo = (n, v) => v ? `<dt>${n}</dt><dd>${esc(v)}</dd>` : '';
  app.innerHTML = `<div class="pag est"><button class="b" data-volta>Voltar</button><h1 style="margin-top:14px">${esc(f.nome || 'Sem nome no sistema')}</h1><p>${et(f)} ${f.resgate ? '<span class="et" style="--c:#b9540a">Lista de resgate</span>' : ''}</p>
${f.allan ? `<p class="tr">Precisa do Allan: ${esc(f.motivo)}</p>` : ''}${f.conferir ? `<p class="tr">Conferir: ${esc(f.conferir)}</p>` : ''}
<ol class="pas">${PASSOS.map((p, k) => `<li class="${k < i ? 'f' : k === i ? 'a' : ''}">${p}</li>`).join('')}</ol>
${edita() ? `<div class="lin">${i < 6 ? `<button class="b p" data-passo="${PASSOS[i + 1]}">${i < 0 ? 'Começar em Cadastro' : 'Avançar para ' + PASSOS[i + 1]}</button>` : ''}<button class="b" data-edita>${i >= 6 && i < 8 ? 'Preencher ' + (i === 6 ? 'registro' : 'entrega') : 'Alterar ficha'}</button></div><p class="er" role="alert"></p>` : ''}
<dl>${campo('Bairro', f.bairro)}${campo('Etapa', f.etapa)}${campo('Caminho', f.caminho)}${campo('CPF', cpfBR(f.cpf))}${campo('Telefone', f.telefone)}${campo('Processo individual', f.processo)}${campo('Processo geral', f.geral)}${campo('Endereço', f.endereco)}${campo('Quadra e lote', [f.quadra, f.lote].filter(Boolean).join(', '))}${campo('Área', f.area && f.area + ' m²')}${campo('Inscrição imobiliária', f.inscricao)}${campo('Matrícula', f.matricula)}${campo('Data do registro', dBR(f.registro))}${campo('CRF', f.crf)}${campo('Título', f.titulo)}${campo('Habite-se', f.habitese)}${campo('Escritura entregue', f.entregue && dBR(f.entregue) + (f.recebeu ? ', recebida por ' + f.recebeu : ''))}${campo('Responsável', f.responsavel)}${campo('Particularidade', f.particular)}${campo('Observações', f.obs)}${campo('No sistema', [f.situacao, f.setor].filter(Boolean).join(', '))}${campo('Protocolo', dBR(f.protocolo))}${campo('Resumo no sistema', f.resumo)}</dl>
${edita() ? `<h2>Documentos</h2><p class="m">${Object.keys(d).length ? `${Object.values(d).filter(x => x.s === 'ok').length} entregues, ${pd.length} pendentes, ${Object.keys(DOCS).length - Object.keys(d).length} sem conferir.` : 'Nenhum documento conferido ainda.'}</p>
<div class="lin"><button class="b z" data-zap="Recibo de documentos">Recibo no WhatsApp</button>${pd.length ? '<button class="b z" data-zap="Lembrete de documentos">Lembrar o que falta</button>' : ''}</div><p class="m">O aplicativo abre a mensagem pronta. Quem envia é você.</p>
${Object.entries(DOCS).map(([k, n]) => { const x = d[k] || {}; return `<div class="doc" data-doc="${k}"><h3>${n}</h3>${x.s ? `<p class="m">${SD[x.s][0]} em ${dBR(x.d)}, por ${esc(x.q)}${x.n ? '. ' + esc(x.n) : ''}</p>` : ''}<div class="lin">${Object.entries(SD).map(([s, [t, c]]) => `<button class="b" data-sd="${s}" aria-pressed="${x.s === s}" style="--c:${c}">${t}</button>`).join('')}<label class="b up">Anexar<input type="file" accept="image/*,application/pdf" data-anexo="${k}"></label>${(x.f || []).map((a, q) => `<button class="b" data-ver="${esc(a)}">Ver arquivo ${q + 1}</button>`).join('')}</div><p class="er" role="alert"></p></div>`; }).join('')}
<h2>Histórico</h2><div id="hist"><button class="b" data-hist="${f.id}">Mostrar histórico</button></div>${posso('gestor') ? '<h2>Retirar ficha</h2><button class="b r" data-tira>Retirar do sistema</button>' : ''}` : ''}</div>`;
}
const linH = h => `<div class="it"><div><b>${esc(h.acao)}</b>${h.sobre ? ' · ' + esc(h.sobre) : ''}<p>${esc(h.texto)}</p><p class="m">${dBR(h.quando)} às ${h.quando.slice(11, 16)}, por ${esc(h.quem)}</p></div></div>`;
let dono = null;
function dlg(h) { fechaD(); const d = document.createElement('dialog'); d.innerHTML = h; document.body.append(d); d.addEventListener('close', () => d.remove()); d.showModal(); return dono = d; }
function fechaD() { if (dono && dono.isConnected) dono.close(); dono = null; }
const cp = (k, n, v, x = '') => `<div><label for="i-${k}">${n}</label><input id="i-${k}" name="${k}" value="${esc(v)}" ${x}></div>`;
const cs = (k, n, l, v, z) => `<div><label for="i-${k}">${n}</label><select id="i-${k}" name="${k}">${ops(l, v, z)}</select></div>`;
const lerF = f => { const o = Object.fromEntries(new FormData(f)); for (const c of f.querySelectorAll('[type=checkbox]')) o[c.name] = c.checked ? 'sim' : ''; return o; };
function editaFicha(f) {
  const v = f || { bairro: Q.bairro === '-' ? '' : Q.bairro, passo: 'Cadastro' };
  const d = dlg(`<form><h1>${f ? 'Alterar ficha' : 'Nova ficha'}</h1>${cp('nome', 'Nome do beneficiário', v.nome, 'autocomplete="off"')}<div class="dois">${cp('cpf', 'CPF', cpfBR(v.cpf), 'inputmode="numeric" autocomplete="off"')}${cp('telefone', 'Telefone com DDD', v.telefone, 'inputmode="tel" autocomplete="off"')}${cp('bairro', 'Bairro', v.bairro, 'list="lb"')}${cp('etapa', 'Etapa', v.etapa, 'list="le" placeholder="1ª"')}${cp('processo', 'Processo individual', v.processo, 'placeholder="1234/2026"')}${cp('geral', 'Processo geral', v.geral, 'list="lg" placeholder="1234/2026"')}</div><datalist id="lb">${bairros().map(b => `<option value="${esc(b)}">`).join('')}</datalist><datalist id="le">${etapas().map(b => `<option value="${esc(b)}">`).join('')}</datalist><datalist id="lg">${D.reurbs.map(r => `<option value="${esc(r.geral)}">${esc(nomeR(r))}</option>`).join('')}</datalist>
${cs('caminho', 'Caminho', CAMINHOS, v.caminho, 'A definir')}${cs('passo', 'Passo atual', PASSOS, v.passo, semP)}
<h2>Imóvel</h2>${cp('endereco', 'Endereço', v.endereco)}<div class="dois">${cp('quadra', 'Quadra', v.quadra)}${cp('lote', 'Lote', v.lote)}${cp('area', 'Área em m²', v.area)}${cp('inscricao', 'Inscrição imobiliária', v.inscricao)}</div>
<h2>Registro e entrega</h2><div class="dois">${cp('matricula', 'Matrícula', v.matricula, 'inputmode="numeric"')}${cp('registro', 'Data do registro', v.registro, `type="date" max="${D.hoje}"`)}${cp('crf', 'CRF', v.crf)}${cp('titulo', 'Título', v.titulo)}${cp('habitese', 'Habite-se', v.habitese)}${cp('entregue', 'Escritura entregue em', v.entregue, `type="date" max="${D.hoje}"`)}</div><p class="m" id="dica"></p>${cp('recebeu', 'Quem recebeu a escritura', v.recebeu)}
<h2>Acompanhamento</h2><div class="dois">${cp('responsavel', 'Responsável na equipe', v.responsavel)}${cp('particular', 'Particularidade', v.particular, 'placeholder="Laje, espólio, usufruto"')}</div><label for="i-obs">Observações e pendências</label><textarea id="i-obs" name="obs" maxlength="1500">${esc(v.obs)}</textarea>
<label class="marca"><input type="checkbox" name="resgate" ${v.resgate ? 'checked' : ''}>Ficou fora da etapa: pôr na lista de resgate</label><label class="marca"><input type="checkbox" name="allan" ${v.allan ? 'checked' : ''}>Precisa do Allan</label>${cp('motivo', 'O que o Allan precisa resolver', v.motivo)}
${v.conferir ? `<label class="marca tr"><input type="checkbox" name="conferido">Já conferi: ${esc(v.conferir)}</label>` : ''}
<p class="er" role="alert"></p><div class="lin"><button class="b p">Salvar</button><button type="button" class="b" data-sai>Cancelar</button></div></form>`), fm = d.querySelector('form');
  /* As matrículas de São Carlos I já vieram do cartório: o número preenche quadra, lote e área. */
  fm.matricula.onchange = () => { const m = D.matriculas.find(x => x.matricula === fm.matricula.value.replace(/\D/g, '')); $('dica').textContent = m ? `Matrícula de ${m.bairro}: quadra ${m.quadra}, lote ${m.lote}, ${m.area} m².` : ''; if (m) for (const k of ['quadra', 'lote', 'area', 'bairro', 'etapa']) if (!fm[k].value) fm[k].value = m[k]; };
  fm.onsubmit = async e => { e.preventDefault(); await faz(e.submitter, async () => { const r = await chama('ficha', { id: f && f.id, mudou: f && f.mudou, f: lerF(fm) }); aberto = r.id; tela = 'pessoas'; await carrega(); fechaD(); avisa('Ficha salva.'); }); };
}
function editaR(r) {
  const v = r || {}, d = dlg(`<form><h1>${r ? 'Atualizar REURB' : 'Nova REURB'}</h1><div class="dois">${cp('bairro', 'Bairro', v.bairro, 'required')}${cp('etapa', 'Etapa', v.etapa, 'placeholder="1ª"')}${cp('geral', 'Processo geral', v.geral, 'placeholder="1234/2026"')}${cp('imoveis', 'Nº de imóveis', v.imoveis, 'inputmode="numeric"')}${cp('matricula', 'Matrícula-mãe', v.matricula)}${cs('passo', 'Passo atual', PASSOS, v.passo, semP)}</div>${cs('caminho', 'Caminho', CAMINHOS, v.caminho, 'A definir')}${cp('parceria', 'Parceria', v.parceria)}<label for="i-trava">O que está travando</label><textarea id="i-trava" name="trava" maxlength="800">${esc(v.trava)}</textarea>${cp('proximo', 'Próximo passo', v.proximo)}${cp('prazo', 'Prazo', v.prazo, 'type="date"')}<label for="i-obs">Observações</label><textarea id="i-obs" name="obs" maxlength="800">${esc(v.obs)}</textarea><p class="er" role="alert"></p><div class="lin"><button class="b p">Salvar</button><button type="button" class="b" data-sai>Cancelar</button></div></form>`), fm = d.querySelector('form');
  fm.onsubmit = async e => { e.preventDefault(); await faz(e.submitter, async () => { await chama('reurb', { id: r && r.id, mudou: r && r.mudou, f: lerF(fm) }); await carrega(); fechaD(); avisa('REURB salva.'); }); };
}

/* ----- recado pronto: vai sem CPF e só a pessoa aperta enviar ----- */
function zap(f, tipo) {
  if (!f.telefone) return avisa('Esta ficha não tem telefone. Toque em Alterar ficha e preencha.');
  const d = docs(f), ok = Object.keys(d).filter(k => d[k].s === 'ok' && (tipo[0] === 'L' || d[k].d === D.hoje)), pd = pend(f), n = (f.nome || '').split(' ')[0].toLowerCase().replace(/^./, c => c.toUpperCase());
  if (tipo[0] === 'R' && !ok.length) return avisa('Marque como Entregue os documentos recebidos hoje e tente de novo.');
  const lista = l => l.map(k => '• ' + DOCS[k] + (d[k].s === 'prob' && d[k].n ? ' (' + d[k].n + ')' : '')).join('\n');
  const t = `🏘️ *Regulariza João Neiva*\n\nOlá, ${n}!\n\n` + (tipo[0] === 'R' ? `✅ *Recebemos hoje, ${dBR(D.hoje)}:*\n${lista(ok)}\n\n` : '') + (pd.length ? `📌 *Ainda falta para a sua regularização:*\n${lista(pd.map(x => x[0]))}\n\n` : '') + (f.processo ? `📄 Processo: ${f.processo}\n` : '') + 'SEMDURB, Prefeitura de João Neiva';
  let tel = f.telefone; if (tel.length < 12) tel = '55' + tel; window.open('https://wa.me/' + tel + '?text=' + encodeURIComponent(t), '_blank', 'noopener'); chama('recado', { id: f.id, tipo }).catch(e => avisa(e.message));
}

/* ----- eventos e memória ----- */
const linEv = e => `<article class="ev"><time datetime="${e.data}">${dBR(e.data).slice(0, 5)}<small>${e.data.slice(0, 4)}</small>${e.hora ? `<small>${esc(e.hora)}</small>` : ''}</time><div><h3>${esc(e.titulo)}</h3><p class="m">${esc([e.tipo, e.bairro, e.etapa && e.etapa + ' etapa', e.local].filter(Boolean).join(' · '))}</p>${e.st !== 'Realizado' ? `<p class="${e.st === 'Marcado' && e.data >= D.hoje ? 'm' : 'tr'}">${e.st === 'Marcado' && e.data < D.hoje ? 'O dia passou: diga se aconteceu' : e.st}</p>` : ''}${e.texto && e.texto !== e.titulo ? `<p>${esc(e.texto)}</p>` : ''}${e.conferir ? `<p class="tr">Conferir: ${esc(e.conferir)}</p>` : ''}${e.fonte ? `<p class="m">Fonte: ${esc(e.fonte)}</p>` : ''}${e.fotos ? `<div class="fotos">${e.fotos.split(',').map(i => `<img data-foto="${esc(i)}" alt="Foto: ${esc(e.titulo)}">`).join('')}</div>` : ''}${edita() ? `<div class="lin"><button class="b" data-evento="${e.id}">Alterar</button></div>` : ''}</div></article>`;
const SOEV = ['Reunião de lançamento', 'Reunião', 'Apresentação', 'Entrega de escrituras', 'Visita ou medição'];
const filEv = l => `<div class="fil"><select data-ev="bairro" aria-label="Bairro">${ops([...new Set(D.eventos.map(e => e.bairro).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt')), EV.bairro, 'Todos os bairros')}</select><select data-ev="tipo" aria-label="Tipo">${ops(l, EV.tipo, 'Todos os tipos')}</select></div>`;
const passaEv = e => (!EV.bairro || e.bairro === EV.bairro) && (!EV.tipo || e.tipo === EV.tipo);
const cabEv = t => `<div class="topo"><h1>${t}</h1>${edita() ? '<button class="b p" data-evento="">Novo registro</button>' : ''}</div>`;
function eventos() {
  if (!SOEV.includes(EV.tipo)) EV.tipo = ''; const l = D.eventos.filter(e => SOEV.includes(e.tipo) && passaEv(e)), a = l.filter(e => e.st === 'Marcado').sort((x, y) => x.data.localeCompare(y.data)), f = l.filter(e => e.st !== 'Marcado').sort((x, y) => y.data.localeCompare(x.data));
  app.innerHTML = `<div class="pag est">${cabEv('Eventos')}<p class="m">Reuniões, lançamentos, visitas e entregas de escritura.</p>${filEv(SOEV)}<h2>Marcados</h2>${a.map(linEv).join('') || '<p class="m">Nada marcado.</p>'}<h2>Já aconteceram</h2>${f.map(linEv).join('') || '<p class="m">Nenhum evento registrado.</p>'}</div>`; fotos();
}
function memoria() {
  const l = D.eventos.filter(e => e.st === 'Realizado' && passaEv(e)).sort((x, y) => x.data.localeCompare(y.data)); let ano = '';
  app.innerHTML = `<div class="pag est">${cabEv('Memória da REURB')}<p class="m">Tudo o que aconteceu, do começo até hoje: ${pl(l.length, 'registro', 'registros')}.</p>${filEv(TIPOS)}${l.map(e => (ano !== e.data.slice(0, 4) ? `<h2>${ano = e.data.slice(0, 4)}</h2>` : '') + linEv(e)).join('') || '<p class="car">Nenhum registro com esse filtro.</p>'}</div>`; fotos();
}
let nf = [];
function editaEv(e) {
  const v = e || { data: D.hoje, st: 'Realizado', bairro: EV.bairro, tipo: tela === 'eventos' ? 'Reunião' : '' }; nf = v.fotos ? v.fotos.split(',') : [];
  const d = dlg(`<form><h1>${e ? 'Alterar registro' : 'Novo registro'}</h1>${cs('tipo', 'Tipo', TIPOS, v.tipo, 'Escolha')}${cp('titulo', 'O que é', v.titulo, 'required maxlength="200"')}<div class="dois">${cp('data', 'Data', v.data, 'type="date" required')}${cp('hora', 'Hora', v.hora, 'type="time"')}${cs('st', 'Situação', ['Marcado', 'Realizado', 'Cancelado'], v.st, 'Escolha')}${cp('etapa', 'Etapa', v.etapa)}${cp('bairro', 'Bairro', v.bairro, 'list="lb"')}${cp('local', 'Local', v.local)}</div><datalist id="lb">${bairros().map(b => `<option value="${esc(b)}">`).join('')}</datalist><label for="i-texto">Como foi, quem participou, o que ficou combinado</label><textarea id="i-texto" name="texto" maxlength="3000">${esc(v.texto)}</textarea>${cp('fonte', 'De onde veio a informação', v.fonte)}${v.conferir ? `<label class="marca tr"><input type="checkbox" name="conferido">Já conferi: ${esc(v.conferir)}</label>` : ''}<div class="lin"><label class="b up">Pôr fotos<input type="file" accept="image/*" multiple data-fev></label><span id="nf" class="m">${pl(nf.length, 'foto', 'fotos')}</span></div><p class="er" role="alert"></p><div class="lin"><button class="b p">Salvar</button><button type="button" class="b" data-sai>Cancelar</button>${e ? '<button type="button" class="b r" data-tiraev>Retirar</button>' : ''}</div></form>`), fm = d.querySelector('form');
  d.querySelector('[data-fev]').onchange = async ev => { const fs = [...ev.target.files], bt = fm.querySelector('.b.p'); bt.disabled = true; try { for (const a of fs) { $('nf').textContent = 'Enviando foto…'; nf.push((await chama('subir', { mime: 'image/jpeg', b64: await b64(await reduz(a)) })).id); } } catch (x) { fm.querySelector('.er').textContent = x.message || 'Não consegui ler essa foto.'; } bt.disabled = false; if ($('nf')) $('nf').textContent = pl(nf.length, 'foto', 'fotos'); };
  fm.onsubmit = async ev => { ev.preventDefault(); await faz(ev.submitter, async () => { await chama('evento', { id: e && e.id, mudou: e && e.mudou, f: lerF(fm), fotos: nf }); await carrega(); fechaD(); avisa('Registro salvo.'); }); };
  const t = d.querySelector('[data-tiraev]'); if (t) t.onclick = () => { if (confirm('Retirar este registro da memória?')) faz(t, async () => { await chama('tiraEvento', { id: e.id }); await carrega(); fechaD(); }); };
}

/* ----- fotos e arquivos ----- */
const cache = {};
async function abre(i) { if (!cache[i]) { const r = await chama('midia', { id: i }); cache[i] = { mime: r.mime, u: URL.createObjectURL(new Blob([Uint8Array.from(atob(r.b64), c => c.charCodeAt())], { type: r.mime })) }; } return cache[i]; }
async function fotos() { for (const el of document.querySelectorAll('img[data-foto]:not([src])')) try { el.src = (await abre(el.dataset.foto)).u; } catch { el.alt = 'Não consegui abrir esta foto.'; } }
/* Redesenhar deixa leve e tira a localização escondida na foto. */
async function reduz(f) {
  const u = URL.createObjectURL(f), im = new Image(); try { await new Promise((ok, nao) => { im.onload = ok; im.onerror = () => nao(new Error('Não consegui ler essa foto.')); im.src = u; }); } finally { setTimeout(() => URL.revokeObjectURL(u), 3000); }
  const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = im.naturalWidth * k; c.height = im.naturalHeight * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .82));
}
const b64 = b => new Promise((r, x) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.onerror = x; f.readAsDataURL(b); });

/* ----- mais: acessos, carga e histórico geral ----- */
const PAP = { gestor: 'Gestor: vê e altera tudo', equipe: 'Equipe: lança e altera fichas', consulta: 'Consulta: só olha, sem CPF nem telefone' };
function mais() {
  app.innerHTML = `<div class="pag est"><h1>Mais</h1><p>Você entrou como <b>${esc(D.eu.nome)}</b>. ${PAP[D.eu.papel]}.</p>
${posso('gestor') ? `<h2>Quem tem acesso</h2>${D.pessoas.map(p => `<div class="it"><div><b>${esc(p.nome)}</b><p class="m">${PAP[p.papel].split(':')[0]}${p.entrou ? '' : ', ainda não entrou'}</p></div>${p.eu ? '' : `<button class="b" data-novocod="${p.id}">Novo código</button><button class="b r" data-desliga="${p.id}">Desligar</button>`}</div>`).join('')}<div id="cod"></div><h2>Dar acesso a alguém</h2><form id="fp">${cp('nome', 'Nome', '', 'required')}<label for="i-papel">O que pode fazer</label><select id="i-papel" name="papel">${Object.entries(PAP).reverse().map(([k, n]) => `<option value="${k}" ${k === 'equipe' ? 'selected' : ''}>${n}</option>`).join('')}</select><p class="er" role="alert"></p><div class="lin"><button class="b p">Criar código</button></div></form>
<h2>Carregar a tabela geral</h2><p class="m">Só acrescenta o que falta. Nunca apaga nem troca o que a equipe digitou.</p><div class="lin"><label class="b up">Escolher arquivo de carga<input type="file" accept=".json" data-carga></label></div><p class="er" id="carga" role="status"></p>` : ''}
${edita() ? '<h2>Tudo o que foi feito no sistema</h2><div id="hist"><button class="b" data-hist="">Mostrar histórico</button></div>' : ''}<h2>Sair</h2><button class="b" data-sair>Sair deste aparelho</button></div>`;
  if ($('fp')) $('fp').onsubmit = e => { e.preventDefault(); const f = lerF(e.target); faz(e.submitter, async () => { const r = await chama('novaPessoa', f); D = await chama('dados'); mais(); mostraCod(r.codigo, f.nome); }); };
}
function mostraCod(c, n) { $('cod').innerHTML = `<h2>Código de ${esc(n)}</h2><div class="cod">${esc(c)}</div><p class="m">Vale 3 dias e serve uma vez só. Entregue apenas a essa pessoa.</p>`; $('cod').scrollIntoView({ block: 'center' }); }
async function carga(inp) {
  const s = $('carga'); inp.disabled = true;
  try { const j = JSON.parse(await inp.files[0].text()); let a = 0, b = 0; for (const n of ['Reurbs', 'Matriculas', 'Eventos', 'Fichas']) { const l = j[n] || []; for (let k = 0; k < l.length; k += 200) { s.textContent = `Carregando ${n}: ${k} de ${l.length}`; const r = await chama('importar', { aba: n, linhas: l.slice(k, k + 200) }); a += r.novos; b += r.completados; } } D = await chama('dados'); mais(); $('carga').textContent = `Pronto: ${a} novos e ${b} completados.`; }
  catch (e) { s.textContent = e instanceof SyntaxError ? 'Esse arquivo não é a carga do Regulariza.' : e.message; inp.disabled = false; }
}

/* ----- toques ----- */
function vai(t) { tela = t; aberto = null; lim = 60; desenha(); app.scrollTop = 0; }
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, f = D && aberto && D.fichas.find(x => x.id === aberto);
  if (b.id === 'atualiza') return faz(b, async () => { await carrega(); avisa('Atualizado.'); });
  if ('sai' in d) return fechaD();
  if (d.tela) return vai(d.tela);
  if ('so' in d) { Q = { t: '', bairro: '', etapa: '', caminho: '', passo: '', so: d.so }; return vai('pessoas'); }
  if (d.bairro) { Q = { t: '', bairro: d.bairro, etapa: '', caminho: '', passo: '', so: '' }; return vai('pessoas'); }
  if (d.ficha) { volta = app.scrollTop; aberto = d.ficha; desenha(); app.scrollTop = 0; return; }
  if ('volta' in d) { aberto = null; desenha(); app.scrollTop = volta; return; }
  if ('limpa' in d) { Q = { t: '', bairro: '', etapa: '', caminho: '', passo: '', so: '' }; lim = 60; return pessoas(); }
  if ('mais' in d) { lim += 60; return resultado(); }
  if ('planilha' in d) return planilha();
  if ('nova' in d) return editaFicha(); if ('edita' in d) return editaFicha(f);
  if ('reurb' in d) return editaR(D.reurbs.find(r => r.id === d.reurb)); if ('evento' in d) return editaEv(D.eventos.find(x => x.id === d.evento));
  if (d.passo) return faz(b, async () => { await chama('passo', { id: f.id, mudou: f.mudou, passo: d.passo }); await carrega(); avisa('Passou para ' + d.passo + '.'); });
  if (d.sd) { const k = b.closest('[data-doc]').dataset.doc, at = (docs(f)[k] || {}).s; let n = ''; if (d.sd === 'prob' && at !== 'prob') { n = prompt('O que está errado neste documento?'); if (!n) return; } const y = app.scrollTop; return faz(b, async () => { await chama('documento', { id: f.id, doc: k, s: at === d.sd ? '' : d.sd, n }); await carrega(); app.scrollTop = y; }); }
  if (d.ver) return faz(b, async () => { const a = await abre(d.ver); dlg(`<div class="lin"><button class="b" data-sai>Fechar</button></div>${a.mime === 'application/pdf' ? `<iframe src="${a.u}" title="Documento"></iframe><p><a href="${a.u}" download="documento.pdf">Baixar o PDF</a></p>` : `<img src="${a.u}" alt="Documento">`}`); });
  if (d.zap) return zap(f, d.zap);
  if ('hist' in d) return faz(b, async () => { const l = await chama('historico', { alvo: d.hist }); $('hist').innerHTML = l.map(linH).join('') || '<p class="m">Nada mudou nesta ficha desde a carga.</p>'; });
  if ('tira' in d) { const m = prompt('Por que esta ficha vai sair?'); if (m) faz(b, async () => { await chama('tiraFicha', { id: f.id, motivo: m }); aberto = null; await carrega(); avisa('Ficha retirada. Ela continua guardada na planilha.'); }); return; }
  if (d.novocod) return faz(b, async () => { const r = await chama('novoCodigo', { id: d.novocod }); mostraCod(r.codigo, D.pessoas.find(p => p.id === d.novocod).nome); });
  if (d.desliga && confirm('Desligar o acesso dessa pessoa?')) return faz(b, async () => { await chama('desligar', { id: d.desliga }); await carrega(); });
  if ('sair' in d) return faz(b, async () => { await chama('sair'); guarda.set('rj_t', null); entrada(); });
});
document.addEventListener('input', e => { if (e.target.id === 'busca') { Q.t = e.target.value; lim = 60; resultado(); } });
document.addEventListener('change', async e => {
  const t = e.target, d = t.dataset; if (d.q) { Q[d.q] = t.value; lim = 60; resultado(); } if (d.ev) { EV[d.ev] = t.value; desenha(); } if ('carga' in d && t.files[0]) carga(t);
  if (d.anexo && t.files[0]) { const f = D.fichas.find(x => x.id === aberto), a = t.files[0], y = app.scrollTop, er = t.closest('.doc').querySelector('.er'); er.textContent = 'Enviando…'; t.disabled = true;
    try { const pdf = a.type === 'application/pdf'; if (pdf && a.size > 9 * 1048576) throw new Error('O arquivo ficou grande demais (até 9 MB).'); const at = docs(f)[d.anexo] || {}, r = await chama('subir', { alvo: f.id, nome: d.anexo, mime: pdf ? a.type : 'image/jpeg', b64: await b64(pdf ? a : await reduz(a)) }); await chama('documento', { id: f.id, doc: d.anexo, s: at.s === 'prob' ? 'prob' : 'ok', n: at.s === 'prob' ? at.n : '', arq: r.id }); await carrega(); app.scrollTop = y; }
    catch (x) { if (x.sair) entrada(x.message); else { er.textContent = x.message; t.disabled = false; t.value = ''; } } }
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
if (guarda.get('rj_t')) { app.innerHTML = '<p class="car">Abrindo as fichas…</p>'; carrega().catch(e => e.sair ? entrada(e.message) : (app.innerHTML = `<p class="car">${esc(e.message)}</p>`, $('atualiza').hidden = false)); } else entrada();
