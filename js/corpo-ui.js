// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1 — IMPORTS + ESTADO
// BLOCO 2 — RENDER INLINE (histórico → nova medição), sem pop-up
// BLOCO 3 — NOVA MEDIÇÃO (medidas + fotos + % gordura)
// BLOCO 4 — WIRES
// ─────────────────────────────────────────────────────────────
import {
  getDadosCorpo, gorduraNavy, carregarRegistros, salvarRegistro, atualizarRegistro,
  apagarRegistro, subirFotoCorpo, assinarFotos,
} from './corpo.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { getProfile } from './banco-dados.js';
import { openDatePicker, dataBr } from './seletor-data.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

const MEDIDAS = [
  { k: 'peso',        lbl: 'Peso',        un: 'kg' },
  { k: 'pescoco',     lbl: 'Pescoço',     un: 'cm' },
  { k: 'ombro',       lbl: 'Ombro',       un: 'cm' },
  { k: 'peitoral',    lbl: 'Peitoral',    un: 'cm' },
  { k: 'cintura',     lbl: 'Cintura',     un: 'cm' },
  // Homem mede duas: abdômen no umbigo (entra no % de gordura) e a cintura na
  // parte mais fina (entra no ombro ÷ cintura, a proporção áurea). Élton, 05/11.
  { k: 'cintura_fina', lbl: 'Cintura',    un: 'cm', soHomem: true },
  { k: 'quadril',     lbl: 'Quadril',     un: 'cm' },
  { k: 'braco',       lbl: 'Braço (flexionado)', un: 'cm', par: true, hint: '(E esquerdo · D direito)' },
  { k: 'coxa',        lbl: 'Coxa',        un: 'cm', par: true },
  { k: 'panturrilha', lbl: 'Panturrilha', un: 'cm', par: true },
];
// Braço, coxa e panturrilha: esquerdo e direito (Élton, 19/10). A coluna sem
// lado (braco, coxa…) guarda o MAIOR dos dois e segue alimentando a análise.
const LADO_ESQ = (k) => `${k}_esq`, LADO_DIR = (k) => `${k}_dir`;
// Medidas que valem pro sexo do perfil (mulher não tem a cintura_fina: a
// cintura dela já é medida na parte mais fina).
const medidasDoSexo = () => MEDIDAS.filter(m => !m.soHomem || dados.sexo !== 'F');
// Nome da medida na tela: no homem, a 'cintura' (umbigo) se chama Abdômen.
const nomeMedida = (m) => (m.k === 'cintura' && dados.sexo !== 'F') ? 'Abdômen'
  : (m.k === 'quadril' && dados.sexo === 'F') ? 'Glúteo' : m.lbl;
// Cintura do V (ombro ÷ cintura): a parte mais fina; medição antiga sem ela usa a do umbigo.
const cinturaV = (r) => (dados.sexo !== 'F' && r.cintura_fina != null) ? r.cintura_fina : r.cintura;
const temMedida = (m, med) => m.par
  ? (med[LADO_ESQ(m.k)] != null || med[LADO_DIR(m.k)] != null || med[m.k] != null)
  : med[m.k] != null;
// 6 fotos: quadril PRA CIMA (tronco) e quadril PRA BAIXO (bunda/coxa/panturrilha),
// em frente/lado/costas. `molde` = qual avatar guia; `crop` = enquadra tronco/pernas.
const LADOS = [
  { k: 'frente_cima',  lbl: 'Frente ↑', molde: 'frente', crop: 'cima'  },
  { k: 'lado_cima',    lbl: 'Lado ↑',   molde: 'lado',   crop: 'cima'  },
  { k: 'costas_cima',  lbl: 'Costas ↑', molde: 'frente', crop: 'cima'  },
  { k: 'frente_baixo', lbl: 'Frente ↓', molde: 'frente', crop: 'baixo' },
  { k: 'lado_baixo',   lbl: 'Lado ↓',   molde: 'lado',   crop: 'baixo' },
  { k: 'costas_baixo', lbl: 'Costas ↓', molde: 'frente', crop: 'baixo' },
];

let dados = { sexo: null, alturaCm: null, pesoKg: null };
let adminNova = false;  // admin tocou em "Nova medição (teste)" mesmo dentro do mês
let ehAdmin = false;   // admin ignora a trava de 30 dias (pra testar à vontade)
let registros = [];
let urls = new Map();       // path -> signed url
let novo = null;            // { medidas:{}, fotos:{lado:{blob,previa}|{path,previa}}, id? }
let edit = null;            // ✏️ Editar do Histórico (só admin): { id, data, medidas }
let carregado = false;

const box = () => document.getElementById('cp-inline');
const br = (n) => String(n).replace('.', ',');
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const porData = (l) => [...l].sort((a, b) => String(b.data).localeCompare(String(a.data)));   // mais nova primeiro

// Do % de gordura + peso saem os kg de gordura e de massa magra (e o % magra).
function composicao(peso, bf) {
  const p = Number(peso), g = Number(bf);
  if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(g)) return null;
  const fatKg = Math.round(p * g / 100 * 10) / 10;
  const leanKg = Math.round((p - fatKg) * 10) / 10;
  const leanPct = Math.round((100 - g) * 10) / 10;
  return { fatKg, leanKg, leanPct };
}
// "Gordura X% (Z kg) · Massa magra Y% (W kg)" — ou só o % se faltar o peso.
function textoComposicao(peso, bf) {
  if (bf == null) return '';
  const c = composicao(peso, bf);
  if (!c) return `Gordura <b>${bf}%</b>`;
  return `Gordura <b>${bf}%</b> (${br(c.fatKg)} kg) · Massa magra <b>${c.leanPct}%</b> (${br(c.leanKg)} kg)`;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: RENDER INLINE
// ═══════════════════════════════════════════════════════════════
// Chamado quando o card "Cálculo de Massa Corporal" abre. Carrega 1x.
export async function montarComposicao() {
  const c = box(); if (!c) return;
  if (carregado) { desenhar(); return; }
  c.innerHTML = `<div class="cp-carregando">Carregando…</div>`;
  try {
    dados = await getDadosCorpo();
    try { ehAdmin = !!(await getProfile())?.isAdmin; } catch {}
    registros = await carregarRegistros();
    await assinar();
    carregado = true;
    novo = null;
    desenhar();
  } catch (e) {
    c.innerHTML = `<div class="cp-vazio">Não deu pra carregar: ${esc(e.message)}</div>`;
  }
}
// Abre DIRETO no formulário quando pode medir; quando já mediu, mostra o card
// travado (libera 1 mês depois). O histórico fica sempre abaixo. Mensal (não
// trimestral) pra pegar mudança cedo e dar dica antes de sair do controle.
const DIAS_TRAVA = 30;
function diasParaLiberar() {
  if (!registros.length) return 0;
  const ultima = new Date(registros[0].data + 'T00:00:00').getTime();
  return Math.max(0, DIAS_TRAVA - Math.floor((Date.now() - ultima) / 86400000));
}

// Medição salva sem tudo (Élton, 19/10: salva o que tiver, fotos depois).
// Enquanto a trava do mês vale, ela fica aberta pra completar.
function incompleto(r) {
  if (!r) return false;
  return LADOS.some(l => !r.fotos?.[l.k]) || medidasDoSexo().some(m => !temMedida(m, r));
}
function abrirParaCompletar(r) {
  const medidas = {};
  for (const m of MEDIDAS) {
    if (m.par) { medidas[LADO_ESQ(m.k)] = r[LADO_ESQ(m.k)] ?? null; medidas[LADO_DIR(m.k)] = r[LADO_DIR(m.k)] ?? null; }
    medidas[m.k] = r[m.k] ?? null;   // medição antiga sem lado: mantém o valor
  }
  const fotos = {};
  for (const l of LADOS) { const p = r.fotos?.[l.k]; if (p) fotos[l.k] = { path: p, previa: urls.get(p) || '' }; }
  return { id: r.id, data: r.data, medidas, fotos };
}

// Bloco de status: última medição + quando liberam as próximas medidas (mensal)
// e fotos (trimestral).
function statusHtml() {
  if (!registros.length) return '';
  const fmt = (dt) => dt.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
  const dataTxt = (dt) => dt.getTime() <= Date.now() ? 'disponível agora' : fmt(dt);
  const ultima = new Date(registros[0].data + 'T00:00:00');
  const proxMedida = new Date(ultima.getTime() + 30 * 86400000);
  const comFoto = registros.find(r => r.fotos && Object.values(r.fotos).some(Boolean));
  const linhaFoto = comFoto
    ? `<div><span>Próximas fotos:</span> <b>${dataTxt(proxMedida)}</b> <small>(junto com a medição)</small></div>`
    : `<div><span>Fotos:</span> <b>tire as primeiras</b></div>`;
  return `<div class="cp-status">
    <div><span>Última medição:</span> <b>${fmt(ultima)}</b></div>
    <div><span>Próximas medidas:</span> <b>${dataTxt(proxMedida)}</b></div>
    ${linhaFoto}
  </div>`;
}

function desenhar() {
  const c = box(); if (!c) return;
  // Medição do mês salva sem tudo abre pra completar (com os valores salvos),
  // inclusive pro admin, que não tem trava: antes ele via um formulário novo
  // em branco e parecia que não tinha salvado (Élton, 05/11).
  const dentroDoMes = registros.length && diasParaLiberar() > 0;
  const completar = dentroDoMes && incompleto(registros[0]);
  // Fora isso, dentro do mês a medição salva aparece travada (valores + fotos)
  // com a contagem até a próxima, pra todo mundo (Élton, 05/11). Admin pode
  // abrir uma nova pra teste.
  const pode = !completar && (!dentroDoMes || (ehAdmin && adminNova));
  if (completar) {
    if (!novo || novo.id !== registros[0].id) novo = abrirParaCompletar(registros[0]);
  } else if (pode) {
    // com id = sobra de uma medição que saiu do mês (admin mudou a data dela)
    if (!novo || novo.id) novo = { medidas: {}, fotos: {} };
    // Puxa o peso do perfil como sugestão (a pessoa não atualiza em 2 lugares —
    // salvar a medição também grava o peso no perfil).
    if (novo.medidas.peso == null && dados.pesoKg) novo.medidas.peso = dados.pesoKg;
    // Pescoço muda pouco (só com grande variação de peso). Carrega o da última
    // medição pra não remedir todo mês.
    if (novo.medidas.pescoco == null) {
      const ult = registros.find(r => r.pescoco != null);
      if (ult) novo.medidas.pescoco = ult.pescoco;
    }
  } else { novo = null; }   // completa e no mês: trava até a próxima
  c.innerHTML = telaPrincipal(pode || !!novo);
  if (novo) atualizarGordura();
}
async function assinar() {
  const paths = registros.flatMap(r => r.fotos ? Object.values(r.fotos).filter(Boolean) : []);
  urls = await assinarFotos(paths);
}
function faltaBase() { return !dados.sexo || !dados.alturaCm; }

function telaPrincipal(pode) {
  return `
    <div class="cp-intro">Meça <b>uma vez por mês</b> pra acompanhar os números e receber dicas. Tire as <b>fotos junto</b>, todo mês, pra ver a evolução de perto.</div>
    <div class="cp-dicas">
      <b>Pra medir certo:</b>
      <span>① Sempre de <b>manhã</b>, em jejum, depois do banheiro.</span>
      <span>② <b>Sem sugar a barriga</b> — respira normal e mede.</span>
      <span>③ Mede <b>1x por mês</b> e atualiza aqui.</span>
      <span>④ Sem fita métrica? Usa um <b>barbante</b>: dá a volta, marca com o dedo e mede o barbante numa régua.</span>
    </div>
    ${statusHtml()}
    ${faltaBase() ? `<div class="cp-alerta">Preencha <b>sexo</b> e <b>altura</b> ali em cima (Meu perfil) pra calcular o % de gordura.</div>` : ''}
    ${analiseHtml()}
    ${pode ? formHtml() : (registros.length ? formHtml(abrirParaCompletar(registros[0])) : bloqueadoHtml())}
    ${historicoHtml()}`;
}

// ── ANÁLISE (3 blocos): músculo×gordura · saúde · pump ──
const _1 = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
const _sinal = (x) => (x >= 0 ? '+' : '') + _1(x);
function _comp(peso, bf) {
  if (!peso || bf == null) return null;
  const gorda = peso * bf / 100;
  return { gorda, magra: peso - gorda };
}

// Bloco 1 — ganhou músculo ou gordura (vs mês passado)
function _blocoMusculo(r, ant) {
  const a = _comp(r.peso, r.gordura_pct);
  if (!a) return '';
  const b = ant && _comp(ant.peso, ant.gordura_pct);
  if (!b) return `<div class="cp-an cp-an-neutro"><b>Composição:</b> ${_1(a.magra)} kg de massa magra · ${_1(a.gorda)} kg de gordura. <span class="cp-an-hint">Registre no mês que vem pra ver a evolução.</span></div>`;
  const dM = a.magra - b.magra, dG = a.gorda - b.gorda;
  let cls, msg;
  if (dM > 0.1 && dG < -0.1) { cls = 'bom'; msg = '🔥 Recomposição! Ganhou músculo e perdeu gordura.'; }
  else if (dM > 0.1) { cls = 'bom'; msg = '💪 Ganhou músculo.'; }
  else if (dG > 0.1 && dM <= 0.1) { cls = 'alerta'; msg = '⚠️ Ganhou gordura. Ajusta dieta e treino.'; }
  else if (dM < -0.1 && dG < -0.1) { cls = 'neutro'; msg = 'Perdeu peso — parte gordura, parte músculo. Capricha na proteína.'; }
  else { cls = 'neutro'; msg = 'Sem grande mudança este mês.'; }
  return `<div class="cp-an cp-an-${cls}">${msg}<br><small>Massa magra ${_sinal(dM)} kg · Gordura ${_sinal(dG)} kg (vs mês passado)</small></div>`;
}

// Bloco 2 — corpo saudável (%gordura + cintura/altura)
function _blocoSaude(r) {
  let out = '';
  if (r.gordura_pct != null && dados.sexo) {
    const lim = dados.sexo === 'F' ? 28 : 20;
    const ok = r.gordura_pct <= lim;
    // Quanto em GRAMAS/kg falta perder de gordura pra chegar no ideal, mantendo o
    // músculo (massa magra fixa) — deixa o "0,8%" concreto.
    let gramas = '';
    if (!ok && r.peso) {
      const magra   = r.peso * (1 - r.gordura_pct / 100);
      const gordAgora = r.peso - magra;
      const gordAlvo  = magra * (lim / 100) / (1 - lim / 100);   // gordura no % ideal
      const perder    = Math.max(0, gordAgora - gordAlvo);
      const perderTxt = perder >= 1 ? `${_1(perder)} kg` : `${Math.round(perder * 1000)} g`;
      gramas = ` <span style="opacity:.85">(≈ <b>${perderTxt}</b> de gordura)</span>`;
    }
    const falta = ok ? '' : ` — falta baixar <b>${_1(r.gordura_pct - lim)}%</b>${gramas}`;
    // Só pouco acima do ideal (até 5%): se está em bulk, não é hora de secar.
    const notaBulk = (!ok && (r.gordura_pct - lim) <= 5)
      ? `<br><small style="opacity:.82">(Se você está em <b>fase de crescimento muscular</b>, não se preocupe em perder essa gordura agora — só mantenha moderada, fortalecendo o abdômen e fazendo cardio semanalmente sem exageros.)</small>`
      : '';
    out += `<div class="cp-an cp-an-${ok ? 'bom' : 'alerta'}">${ok ? '✅' : '⚠️'} Gordura <b>${r.gordura_pct}%</b> — ${ok ? 'na faixa saudável' : `ideal até ${lim}%${falta}`}.${notaBulk}</div>`;
  }
  if (r.cintura && dados.alturaCm) {
    const razao = r.cintura / dados.alturaCm;
    const alvo = Math.round(dados.alturaCm * 0.5);
    const ok = razao < 0.5;
    const falta = ok ? '' : ` — reduza <b>${_1(r.cintura - alvo)} cm</b>`;
    out += `<div class="cp-an cp-an-${ok ? 'bom' : 'alerta'}">${ok ? '✅' : '⚠️'} ${dados.sexo !== 'F' ? 'Abdômen' : 'Cintura'} <b>${r.cintura} cm</b> — ${ok ? 'saudável' : `ideal < ${alvo} cm${falta}`}. <small>cintura/altura ${razao.toFixed(2)} · ideal < 0,50</small></div>`;
  }
  return out;
}

// Bloco 3 — nível de shape / Pump (ratio principal por sexo + pernas de apoio)
function _blocoPump(r, ant) {
  const isF = dados.sexo === 'F';
  let ratio, membro, membroNome, niveis;
  if (isF) {
    // Glúteo ÷ cintura — ladder feminino sobe até o palco (bikini/wellness).
    // A mulher carrega mais quadril que o homem, então os níveis são mais altos.
    if (!r.quadril || !r.cintura) return '';
    membro = r.quadril; membroNome = 'glúteo'; ratio = r.quadril / r.cintura; niveis = [1.4, 1.5, 1.6];
  } else {
    if (!r.ombro || !cinturaV(r)) return '';
    membro = r.ombro; membroNome = 'ombro'; ratio = r.ombro / cinturaV(r); niveis = [1.33, 1.45, 1.618];
  }
  const topoNome = isF ? 'palco' : 'áurea';                 // rótulo do 3º nível por sexo
  const topoLabel = isF ? 'palco (categoria feminina)' : 'fisiculturismo';
  const rotulo = `${membroNome.charAt(0).toUpperCase() + membroNome.slice(1)} ÷ cintura`;
  const cw = cinturaV(r);   // cintura do V/curva (homem: parte mais fina)
  const avisoFina = (!isF && r.cintura_fina == null)
    ? `<br><small>📏 Essa conta está usando o abdômen (umbigo). Mede a <b>cintura na parte mais fina</b> pra ela ficar certa.</small>` : '';
  let nivel = 0; niveis.forEach((n, i) => { if (ratio >= n) nivel = i + 1; });
  const acima = ratio >= niveis[2];
  let txt;
  if (acima) txt = `🏆 <b>Nível ${topoLabel}</b> · ${rotulo} = ${ratio.toFixed(2)}`;
  else if (nivel === 0) txt = `Shape em construção · ${rotulo} = ${ratio.toFixed(2)} <small>(Pump Nível 1 = ${_1(niveis[0])})</small>`;
  else txt = `🏆 <b>Pump Nível ${nivel}</b> · ${rotulo} = ${ratio.toFixed(2)}`;
  txt += ` <small style="opacity:.55">— ${isF ? 'a curva (silhueta)' : 'o V (formato do tronco)'}</small>`;

  // Escada dos 3 níveis, um abaixo do outro: ✅ alcançado · 🎯 próximo · a caminho.
  const escadaLinhas = niveis.map((n, i) => {
    const nome = `Nível ${i + 1}${i === 2 ? ` (${topoNome})` : ''}`;
    let st;
    if (ratio >= n)       st = '✅ alcançado';
    else if (i === nivel) st = '🎯 <b>próximo</b>';
    else                  st = '<span style="opacity:.55">a caminho</span>';
    return `<div>${nome} <span style="opacity:.6">(${_1(n)})</span>: ${st}</div>`;
  }).join('');
  const escadaHtml = `<div class="cp-pump-hr"></div><div class="cp-pump-tit">Escada dos níveis</div><div class="cp-pump-escada">${escadaLinhas}</div>`;

  // Barra de progresso até o PRÓXIMO nível — cada cm conta, mesmo sem "subir".
  let progHtml;
  if (acima) {
    progHtml = `<div class="cp-pump-prog-lbl">🏆 <b>Nível máximo (${topoNome})</b> atingido!</div>`;
  } else {
    const nextT = niveis[nivel];
    const prevT = nivel > 0 ? niveis[nivel - 1] : niveis[0] - (niveis[1] - niveis[0]);
    const pct = Math.max(0, Math.min(100, Math.round((ratio - prevT) / (nextT - prevT) * 100)));
    progHtml = `<div class="cp-pump-prog-lbl"><b>${pct}%</b> até o Nível ${nivel + 1} <span style="opacity:.6">(${_1(nextT)})</span></div>`
      + `<div class="cp-pump-prog"><div class="cp-pump-prog-bar" style="width:${pct}%"></div></div>`;
  }

  // Ganho real de músculo: variação do membro-âncora (glúteo/ombro) desde a 1ª
  // medição, com a cintura do mesmo período ao lado — assim dá pra separar músculo
  // de gordura. A fita não separa osso de músculo num retrato só; o movimento no
  // tempo separa (bacia larga já nasce grande, mas crescimento é músculo novo).
  let ganho = '';
  {
    const key = isF ? 'quadril' : 'ombro';
    const prim = [...registros].reverse().find(x => x !== r && x[key] != null);
    if (prim) {
      const dG = membro - prim[key];
      if (Math.abs(dG) >= 0.1) {
        const emoji = isF ? '🍑' : '💪';
        const nomeCap = membroNome.charAt(0).toUpperCase() + membroNome.slice(1);
        const temCint = prim.cintura != null && r.cintura != null;
        const dW = temCint ? r.cintura - prim.cintura : null;
        const cintTxt = temCint ? ` · cintura ${_sinal(dW)} cm` : '';
        // Leitura músculo × gordura: pra construir músculo um leve superávit é normal
        // (vem um pouco de gordura junto). O que importa é o membro subir MAIS rápido
        // que a cintura — depois um cut revela. Se a cintura acompanha, foi mais gordura.
        let leitura;
        if (dG > 0.1) {
          if (dW == null) leitura = 'cresceu — confirma com a cintura no mês que vem';
          else if (dW <= 0.1) leitura = '🔥 volume limpo — cresceu sem ganhar cintura';
          else if (dW < dG * 0.6) leitura = '👍 fase de ganho saudável — pra construir músculo um pouco de gordura junto é normal; depois um cut revela';
          else leitura = '⚠️ veio bastante gordura junto (cintura quase acompanhou) — depois de construir, seca um pouco pra revelar';
        } else {
          leitura = 'diminuiu — capricha na proteína e no treino pra preservar músculo';
        }
        ganho = `<br><small>${emoji} <b>${nomeCap} ${_sinal(dG)} cm</b> desde a 1ª medição${cintTxt}<br><span style="opacity:.75">${leitura}</span></small>`;
      }
    }
  }
  let falta = '';
  if (!acima && nivel < 3) {
    const prox = niveis[nivel];
    const dMembro = Math.max(0, cw * prox - membro);      // só engrossar o membro
    const dCint = Math.max(0, cw - membro / prox);         // só afinar a cintura
    // mix: metade do ganho no membro, o resto sai da cintura
    const membroMix = membro + dMembro / 2;
    const dMembroMix = membroMix - membro;
    const dCintMix = cw - membroMix / prox;
    falta = `<br><small>Pro <b>Pump Nível ${nivel + 1}</b>: +${_1(dMembro)} cm de ${membroNome}, <b>OU</b> −${_1(dCint)} cm de cintura, <b>OU</b> um mix (+${_1(dMembroMix)} cm de ${membroNome} e −${_1(dCintMix)} cm de cintura).</small>`;
  }
  // Proporções em relação ao membro-âncora (glúteo/ombro).
  const RC = isF ? 0.60 : 0.48;   // coxa como fração do glúteo (F) / ombro (M)
  const RP = isF ? 0.38 : 0.33;   // panturrilha, idem
  const RG = 0.85;                // glúteo do HOMEM como fração do ombro (músculo de
                                  // apoio; mantém o V, quadril < ombro). Mulher já tem
                                  // o glúteo como âncora, não repete aqui.
  const RB = 0.33;                // braço ~33% do ombro (alvo estético, braço forte)
  const RPe = 0.77;               // peitoral ~77% do ombro (pega peito+costas, já nasce grande)

  // ── Excelência do nível ATUAL: o V do nível já fechou, mas a harmonia (outros
  // músculos) ainda pode faltar. O nível é a silhueta; isto é o polimento do nível. ──
  let excelencia = '';
  if (!acima && nivel >= 1) {
    const faltas = [];
    const chk = (nome, val, ratio) => {
      if (!val) return;
      const d = Math.round(membro * ratio) - val;
      if (d > 1) faltas.push(`+${_1(d)} cm de ${nome}`);
    };
    if (!isF) { chk('peito', r.peitoral, RPe); chk('braço', r.braco, RB); chk('glúteo', r.quadril, RG); }
    chk('coxa', r.coxa, RC);
    chk('panturrilha', r.panturrilha, RP);
    if (faltas.length) {
      excelencia = `<br><small>✅ Você fechou o <b>V do Nível ${nivel}</b>! Pra a <b>excelência completa</b> do nível (harmonia dos outros músculos), ainda falta: ${faltas.join(', ')}. <span style="opacity:.7">Isso é polimento — não trava sua subida de nível.</span></small>`;
    } else {
      excelencia = `<br><small>🏆 Você fechou o <b>V do Nível ${nivel}</b> <b>e</b> toda a harmonia dele — excelência completa nesse nível!</small>`;
    }
  }

  // ── Leitura 1: proporção ATUAL (pernas ancoradas no membro atual) — tabelinha ──
  let agora = '';
  {
    const rows = [];
    const add = (nome, val, ratio) => {
      if (!val) return;
      const alvo = Math.round(membro * ratio);
      const d = alvo - val;
      const acao = d > 1 ? `<b>+${_1(d)} cm</b>` : '✓';
      rows.push(`<tr><td>${nome}</td><td>${val} cm</td><td>${alvo} cm</td><td>${acao}</td></tr>`);
    };
    if (!isF) { add('Peitoral', r.peitoral, RPe); add('Braço', r.braco, RB); add('Glúteo', r.quadril, RG); }
    add('Coxa', r.coxa, RC);
    add('Panturrilha', r.panturrilha, RP);
    if (rows.length) agora = `<div class="cp-pump-hr"></div><div class="cp-pump-tit">⚖️ Proporção atual do seu corpo</div>`
      + `<div class="cp-pump-sub">(c/ o ${membroNome}, pro formato em "${isF ? 'ampulheta' : 'V'}")</div>`
      + `<table class="cp-tab"><thead><tr><th>Medida</th><th>Atual</th><th>Ideal</th><th>Falta</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
  }

  // ── Leitura 2: corpo IDEAL no próximo Pump (cintura saudável + tudo proporcional) ──
  let meta = '';
  if (!acima && nivel < 3) {
    const metaRatio = niveis[nivel];
    // Homem: a cintura fina fica abaixo da do umbigo; o teto saudável (altura × 0,5) vale pras duas.
    const cintAlvo = dados.alturaCm ? Math.min(cw, Math.round(dados.alturaCm * 0.5)) : cw;
    const membroAlvo = Math.round(cintAlvo * metaRatio);
    const coxaAlvo = Math.round(membroAlvo * RC);
    const pantAlvo = Math.round(membroAlvo * RP);
    const gluteoAlvo = Math.round(membroAlvo * RG);
    const bracoAlvo = Math.round(membroAlvo * RB); // braço ~33% do ombro (alvo estético)
    const peitoAlvo = Math.round(membroAlvo * RPe); // peito ~77% do ombro (a medida pega peito+costas,
                                                     // já nasce grande — alvo realista de natural)
    const rows = [];
    const linha = (nome, atual, alvo, cresce) => {
      if (atual == null) return;
      const d = cresce ? alvo - atual : atual - alvo;
      const acao = d > 1 ? `<b>${cresce ? '+' : '−'}${_1(d)} cm</b>` : '✓';
      rows.push(`<tr><td>${nome}</td><td>${atual} cm</td><td>${alvo} cm</td><td>${acao}</td></tr>`);
    };
    linha('Cintura', cw, cintAlvo, false);
    linha(membroNome.charAt(0).toUpperCase() + membroNome.slice(1), membro, membroAlvo, true);
    if (!isF) linha('Peitoral', r.peitoral, peitoAlvo, true);   // tronco de apoio — só homem
    if (!isF) linha('Braço', r.braco, bracoAlvo, true);         // (mulher foca curva + pernas)
    if (!isF) linha('Glúteo', r.quadril, gluteoAlvo, true);     // homem: glúteo de apoio
    linha('Coxa', r.coxa, coxaAlvo, true);
    linha('Panturrilha', r.panturrilha, pantAlvo, true);
    meta = `<div class="cp-pump-hr"></div><div class="cp-pump-tit">🎯 Corpo ideal no Nível ${nivel + 1}</div>`
      + `<div class="cp-pump-sub">${isF ? '<b>Glúteo e cintura</b> fecham o nível (a curva). Coxa e panturrilha são <b>harmonia</b>' : '<b>Ombro e cintura</b> fecham o nível (o V). Peito, braço, glúteo e pernas são <b>harmonia</b>'} — meta de longo prazo, não exigência pra subir.</div>`
      + `<table class="cp-tab"><thead><tr><th>Medida</th><th>Atual</th><th>Ideal</th><th>Ajuste</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
  }
  return `<div class="cp-an cp-an-pump">${txt}${avisoFina}${excelencia}${progHtml}${escadaHtml}${ganho}${falta}${agora}${meta}</div>`;
}

function analiseHtml() {
  if (!registros.length) return '';
  const r = registros[0], ant = registros[1];
  // Composição = neutra (fica no topo). Depois DUAS seções separadas:
  // SAÚDE (gordura + cintura) e ESTÉTICA / acima da média (os Pumps).
  const comp  = _blocoMusculo(r, ant);
  const saude = _blocoSaude(r);
  const pump  = _blocoPump(r, ant);
  let blocos = comp;
  if (saude.trim()) blocos += `<div class="cp-secao-analise">🩺 Para ter um corpo saudável</div>${saude}`;
  if (pump.trim())  blocos += `<div class="cp-secao-analise">🏆 Para um corpo acima da média</div><div class="cp-secao-analise-sub">${dados.sexo === 'F' ? 'Baseado na <b>proporção da ampulheta</b> — a curva rumo ao palco.' : 'Baseado na <b>proporção áurea</b> — o shape "estátua grega".'}</div>${pump}`;
  if (!blocos.trim()) return '';
  return `<div class="cp-analise"><div class="cp-analise-tit">📊 Sua análise</div>${blocos}</div>`;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 3: NOVA MEDIÇÃO (formulário) + travado + histórico
// ═══════════════════════════════════════════════════════════════
// trava = medição salva e completa do mês: mesmos campos, só pra ver.
function formHtml(trava = null) {
  const alvo = trava || novo;
  const off = trava ? ' disabled' : '';
  // Roupa das fotos (Elton, 28/09): homem de sunga (senão short curto), mulher de
  // biquíni — quanto MAIS o corpo aparece, melhor dá pra comparar contorno e dobras.
  const roupa = dados.sexo === 'F' ? 'Fique de <b>biquíni</b> — quanto mais o corpo aparece, melhor dá pra comparar o contorno e as dobrinhas'
    : dados.sexo === 'M' ? 'Fique de <b>sunga</b> (se não tiver, um <b>short curto</b>) — quanto mais o corpo aparece, melhor dá pra comparar o contorno e as dobrinhas'
    : 'Homens de <b>sunga</b> (ou short curto) e mulheres de <b>biquíni</b> — quanto mais o corpo aparece, melhor dá pra comparar o contorno e as dobrinhas';
  // Pescoço: SEMPRE pedir. Ele entra na fórmula (cintura − pescoço) e muda por
  // MÚSCULO também (nadador/trapézio), não só por gordura — reaproveitar o valor
  // antigo distorcia o % de gordura. Vem pré-preenchido com o último como sugestão.
  // Cintura muda de ponto por sexo (fórmula da Marinha): homem no umbigo,
  // mulher acima do umbigo na parte mais fina. Hint no campo + linha no avatar.
  const cinturaHint = dados.sexo === 'F' ? '(acima do umbigo, parte mais fina)'
    : '(na altura do umbigo)';
  const hintDe = (m) => (m.k === 'cintura' ? cinturaHint
    : m.k === 'cintura_fina' ? '(parte mais fina, acima do umbigo)' : (m.hint || ''));
  const medidasVis = medidasDoSexo();
  const completar = !trava && novo?.id ? (() => {
    const faltam = LADOS.filter(l => !novo.fotos[l.k]).length;
    const dt = new Date(novo.data + 'T00:00:00').toLocaleDateString([], { day: '2-digit', month: 'short' });
    return `<div class="cp-completar">📝 Medição de <b>${dt}</b> salva${faltam ? `, faltam <b>${faltam} ${faltam === 1 ? 'foto' : 'fotos'}</b>` : ''}. Completa aqui quando puder.</div>`;
  })() : '';
  // Só o admin escolhe o dia da medição nova (Élton, 29/12). As salvas mudam no Histórico.
  const dataNova = ehAdmin && !trava && !novo?.id
    ? `<div class="cp-data-nova"><span>Data da medição</span><button type="button" class="cp-data-bt" data-data-nova>📅 ${dataBr(novo.data || hojeISO())}</button></div>` : '';
  return `
    ${completar}${dataNova}
    <div class="cp-form-corpo">
      <div class="cp-medidas">
        ${medidasVis.map(m => m.par ? `
          <div class="cp-campo">
            <span class="cp-campo-lbl">${nomeMedida(m)} ${hintDe(m) ? `<small>${hintDe(m)}</small>` : ''}</span>
            <span class="cp-campo-par">${[['E', LADO_ESQ(m.k)], ['D', LADO_DIR(m.k)]].map(([t, k]) => `
              <label class="cp-campo-in"><small>${t}</small>
                <input type="number" inputmode="decimal" step="0.1" min="0" data-medida="${k}"
                  value="${alvo.medidas[k] ?? ''}" placeholder="0"${off} aria-label="${nomeMedida(m)} ${t === 'E' ? 'esquerdo' : 'direito'}" />
                <em>${m.un}</em></label>`).join('')}
            </span>
          </div>` : `
          <label class="cp-campo">
            <span class="cp-campo-lbl">${nomeMedida(m)} ${hintDe(m) ? `<small>${hintDe(m)}</small>` : ''}</span>
            <span class="cp-campo-in">
              <input type="number" inputmode="decimal" step="0.1" min="0" data-medida="${m.k}"
                value="${alvo.medidas[m.k] ?? ''}" placeholder="0"${off} />
              <em>${m.un}</em>
            </span>
          </label>`).join('')}
      </div>
      <div class="cp-avatar">${avatarHtml()}</div>
    </div>

    ${trava ? '' : '<div class="cp-gordura" id="cp-gordura"></div>'}

    <div class="cp-secao-tit">Fotos de progresso — as 6</div>
    ${trava ? '' : `<div class="cp-secao-sub">Frente / lado / costas, do <b>quadril ↑</b> e do <b>quadril ↓</b>. Dá pra salvar as medidas agora e completar as fotos depois.</div>
    <div class="cp-foto-dica">📸 Tire <b>de frente pro espelho</b> ou peça pra <b>alguém te fotografar</b>, num lugar <b>bem iluminado</b>. ${roupa} — assim dá pra comparar a evolução com clareza.</div>`}
    ${fotosGridHtml(alvo, !!trava)}

    ${trava ? bloqueadoHtml() : `<button class="cp-salvar" data-salvar>${novo?.id ? 'Salvar' : 'Salvar medição'}</button>`}`;
}

// Grade dos 3 slots de foto (frente/lado/costas) + inputs de câmera/galeria.
// Usada tanto na nova medição quanto no bloco de "fotos a qualquer momento".
function fotosGridHtml(alvo = novo, trava = false) {
  return `
    <div class="cp-fotos">
      ${LADOS.map(l => `
        <button type="button" class="cp-foto-slot"${trava ? ' disabled' : ` data-foto="${l.k}"`}>
          ${alvo?.fotos[l.k]?.previa
            ? `<img src="${esc(alvo.fotos[l.k].previa)}" alt="${l.lbl}" />`
            : `<span class="cp-foto-mais">＋</span>`}
          <span class="cp-foto-lbl">${l.lbl}</span>
        </button>`).join('')}
    </div>
    <input type="file" id="cp-foto-cam" accept="image/*" capture="environment" hidden />
    <input type="file" id="cp-foto-gal" accept="image/*" hidden />`;
}

// Avatar: as ilustrações reais (frente + lado), conforme o sexo do perfil.
// Mulher no perfil feminino, homem no masculino (padrão homem se não definido).
function avatarHtml() {
  const isF = dados.sexo === 'F';
  const dir = isF ? 'mulher' : 'homem';
  // Linha-guia da cintura: onde encostar a fita. Mulher mede um pouco mais alto
  // (acima do umbigo, parte mais fina) → linha mais alta que a do homem.
  // % do topo da figura é APROXIMADO — afinar depois de ver no avatar real.
  const cintTxt = isF ? 'Parte mais fina' : 'Altura do umbigo';
  const cintTop = isF ? '40%' : '45%';
  return `
    <div class="cp-fig">
      <img src="img/corpo/${dir}-frente.png" alt="Frente" loading="lazy" />
      <div class="cp-fig-cintura" style="top:${cintTop}"><span>${cintTxt}</span></div>
      ${isF ? '' : '<div class="cp-fig-cintura cp-fig-fina" style="top:39%"><span>Parte mais fina</span></div>'}
    </div>
    <div class="cp-fig"><img src="img/corpo/${dir}-lado.png" alt="Lado" loading="lazy" /></div>`;
}

function bloqueadoHtml() {
  const dias = diasParaLiberar();
  const ultima = registros.length ? new Date(registros[0].data + 'T00:00:00').toLocaleDateString([], { day: '2-digit', month: 'short' }) : '';
  const d = `${dias} ${dias === 1 ? 'dia' : 'dias'}`;
  const prox = registros.length ? new Date(new Date(registros[0].data + 'T00:00:00').getTime() + DIAS_TRAVA * 86400000) : null;
  const proxTxt = prox ? prox.toLocaleDateString([], { day: '2-digit', month: 'short' }) : '';
  // Amarração: medida + 6 fotos são salvas juntas e travam. Nada de editar depois
  // — no próximo ciclo a pessoa refaz tudo (fotos + medidas).
  return `
    <div class="cp-bloqueado">
      <span class="cp-bloq-ic">⏳</span>
      <span>Você registrou em <b>${ultima}</b>. A próxima libera em <b>${d}</b> (${proxTxt}): 1x por mês pra acompanhar de perto.</span>
    </div>
    <button class="cp-salvar" disabled>🔒 Nova medição em ${d}</button>
    ${ehAdmin ? '<button type="button" class="cp-admin-nova" data-admin-nova>Nova medição (teste, só admin)</button>' : ''}`;
}

// Leva a tela até o card aberto pra editar
function irPraEdicao() { document.querySelector('#cp-inline .cp-ed')?.closest('.cp-reg')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }

function edicaoHtml() {
  const campo = (k, lbl, un, ph = '0') => `<span class="cp-campo-in">${lbl ? `<small>${lbl}</small>` : ''}
    <input type="number" inputmode="decimal" step="0.1" min="0" data-edm="${k}" value="${edit.medidas[k] ?? ''}" placeholder="${ph}" /><em>${un}</em></span>`;
  return `<div class="cp-ed">
    <div class="cp-data-nova"><span>Data da medição</span><button type="button" class="cp-data-bt" data-ed-data>📅 ${dataBr(edit.data)}</button></div>
    <div class="cp-ed-grade">${medidasDoSexo().map(m => m.par
      ? `<div class="cp-campo cp-ed-par"><span class="cp-campo-lbl">${nomeMedida(m)}</span><span class="cp-campo-par">${campo(LADO_ESQ(m.k), 'E', m.un, edit.medidas[m.k] ?? '0')}${campo(LADO_DIR(m.k), 'D', m.un, edit.medidas[m.k] ?? '0')}</span></div>`
      : `<label class="cp-campo"><span class="cp-campo-lbl">${nomeMedida(m)}</span>${campo(m.k, '', m.un)}</label>`).join('')}</div>
    <div class="cp-ed-bts">
      <button type="button" class="btn-secondary" data-ed-cancelar>Cancelar</button>
      <button type="button" class="btn-primary" data-ed-salvar>Salvar</button>
    </div>
    <button type="button" class="cp-ed-excluir" data-apagar="${edit.id}">🗑️ Excluir medição</button>
  </div>`;
}

function historicoHtml() {
  if (!registros.length) return '';
  const linhas = registros.map(r => {
    const dt = new Date(r.data + 'T00:00:00').toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
    const fotos = LADOS.map(l => r.fotos?.[l.k]).filter(Boolean);
    return `
      <div class="cp-reg" data-reg="${r.id}">
        <div class="cp-reg-cab">
          <span class="cp-reg-data">${dt}</span>
          ${ehAdmin ? (edit?.id === r.id ? '' : `<button type="button" class="cp-data-bt" data-editar="${r.id}">✏️ Editar</button>`)
            : `<button class="cp-reg-x" data-apagar="${r.id}" aria-label="Apagar">🗑</button>`}
        </div>
        ${ehAdmin && edit?.id === r.id ? edicaoHtml() : `
        ${r.gordura_pct != null ? `<div class="cp-reg-comp">🔬 ${textoComposicao(r.peso, r.gordura_pct)}</div>` : ''}
        <div class="cp-reg-medidas">
          ${medidasDoSexo().filter(m => r[m.k] != null).map(m => {
            const lbl = nomeMedida(m);
            const e = m.par ? r[LADO_ESQ(m.k)] : null, d = m.par ? r[LADO_DIR(m.k)] : null;
            if (e != null && d != null) return `<span>${lbl}: <b>E ${br(e)} · D ${br(d)}${m.un}</b></span>`;
            return `<span>${lbl}: <b>${br(r[m.k])}${m.un}</b></span>`;
          }).join('')}
        </div>`}
        ${fotos.length ? `<div class="cp-reg-fotos">${fotos.map(p => urls.get(p)
          ? `<img src="${esc(urls.get(p))}" alt="foto" loading="lazy" />` : '').join('')}</div>` : ''}
      </div>`;
  }).join('');
  return `<div class="cp-secao-tit">Histórico</div>${linhas}`;
}

function atualizarGordura() {
  const el = document.getElementById('cp-gordura');
  if (!el) return;
  const pct = gorduraNavy({ sexo: dados.sexo, alturaCm: dados.alturaCm, pescoco: novo.medidas.pescoco, cintura: novo.medidas.cintura, quadril: novo.medidas.quadril });
  if (pct != null) {
    const semPeso = !novo.medidas.peso ? ' <small>(preencha o peso pra ver em kg)</small>' : '';
    el.innerHTML = `<span class="cp-bf-ok">🔬 ${textoComposicao(novo.medidas.peso, pct)}${semPeso}</span>`;
    return;
  }
  el.innerHTML = '';   // sem os dados pra calcular ainda: não mostra nada
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 4: WIRES
// ═══════════════════════════════════════════════════════════════
let ligado = false, ladoAtivo = null;
export function ligarComposicao() {
  if (ligado) return; ligado = true;

  document.addEventListener('click', async (e) => {
    if (!e.target.closest('#cp-inline')) return;

    const ap = e.target.closest('[data-apagar]');
    if (ap) { await apagarUI(ap.dataset.apagar); return; }

    const ed = e.target.closest('[data-editar]');
    if (ed) {
      const r = registros.find(x => x.id === ed.dataset.editar);
      if (r) { const a = abrirParaCompletar(r); edit = { id: r.id, data: r.data, medidas: a.medidas }; desenhar(); irPraEdicao(); }
      return;
    }
    if (e.target.closest('[data-ed-cancelar]')) { edit = null; desenhar(); return; }
    if (e.target.closest('[data-ed-salvar]')) { await salvarEdicao(); return; }
    if (e.target.closest('[data-ed-data]')) {
      const alvo = edit, v = await escolherData(edit?.data);
      if (v && alvo && alvo === edit) { edit.data = v; desenhar(); }
      return;
    }
    if (e.target.closest('[data-data-nova]')) {
      const alvo = novo, v = await escolherData(novo?.data || hojeISO());
      if (v && alvo && alvo === novo) { novo.data = v; desenhar(); }
      return;
    }

    const slot = e.target.closest('[data-foto]');
    if (slot) {
      ladoAtivo = slot.dataset.foto;
      const op = await escolherFoto();
      if (op === 'camera') {
        const blob = await abrirCameraGuia(ladoAtivo);   // câmera com molde (já sai reduzida)
        if (blob) { novo.fotos[ladoAtivo] = { blob, previa: URL.createObjectURL(blob) }; desenhar(); }
      } else if (op === 'galeria') document.getElementById('cp-foto-gal')?.click();
      return;
    }

    if (e.target.closest('[data-salvar]')) { await salvar(); return; }
    if (e.target.closest('[data-admin-nova]')) { adminNova = true; novo = null; desenhar(); return; }
  });

  document.addEventListener('input', (e) => {
    const ie = e.target.closest('#cp-inline [data-edm]');
    if (ie && edit) { const n = parseFloat(ie.value); edit.medidas[ie.dataset.edm] = Number.isFinite(n) ? n : null; return; }
    const inp = e.target.closest('#cp-inline [data-medida]');
    if (!inp || !novo) return;
    const v = inp.value.trim();
    novo.medidas[inp.dataset.medida] = v === '' ? null : parseFloat(v);
    atualizarGordura();
  });

  document.addEventListener('change', async (e) => {
    if ((e.target.id !== 'cp-foto-cam' && e.target.id !== 'cp-foto-gal') || !novo || !ladoAtivo) return;
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try {
      const blob = await reduzir(f);
      novo.fotos[ladoAtivo] = { blob, previa: URL.createObjectURL(blob) };
      desenhar();
    } catch (err) { showToast('Não consegui processar essa foto. Tente outra (ou reduza a resolução da câmera).', 'error'); }
  });
}

// Data da medição (só admin). Medição não acontece no futuro.
async function escolherData(atual) {
  if (!ehAdmin) return null;
  const v = await openDatePicker(atual, { title: 'Data da medição' });
  if (v && v > hojeISO()) { showToast('Escolhe hoje ou um dia que já passou.', 'info'); return null; }
  return v;
}
// ✏️ Editar do Histórico (só admin): medidas e data. As fotos ficam como estão.
async function salvarEdicao() {
  const r = registros.find(x => x.id === edit?.id); if (!r) return;
  const btn = document.querySelector('#cp-inline [data-ed-salvar]');
  const med = juntarLados(edit.medidas, r);
  if (!MEDIDAS.some(m => med[m.k] != null)) { showToast('Preencha pelo menos uma medida.', 'info'); return; }
  if (btn) { btn.disabled = true; btn.textContent = 'Salvando…'; }
  try {
    const pct = faltaBase() ? r.gordura_pct
      : gorduraNavy({ sexo: dados.sexo, alturaCm: dados.alturaCm, pescoco: med.pescoco, cintura: med.cintura, quadril: med.quadril });
    const data = edit.data;
    const row = await atualizarRegistro(r.id, { medidas: med, gorduraPct: pct, fotos: r.fotos, data, maisNova: !registros.some(x => x.id !== r.id && x.data > data) });
    registros = porData(registros.map(x => (x.id === r.id ? row : x)));
    if (novo?.id === r.id) novo = null;   // reabre com os valores novos
    edit = null;
    desenhar();
    showToast('✅ Medição corrigida!', 'success');
  } catch (e) {
    showToast('Não deu pra salvar: ' + e.message, 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Salvar'; }
  }
}

async function apagarUI(id) {
  const ok = await confirmModal({ title: 'Apagar esta medição?', message: 'A medição e as fotos dela serão removidas.', confirmText: 'Apagar', cancelText: 'Manter', danger: true });
  if (!ok) return;
  const antes = registros;
  registros = registros.filter(r => r.id !== id);
  if (edit?.id === id) edit = null;
  if (novo?.id === id) novo = null;
  desenhar();
  try { await apagarRegistro(id); } catch (e) { registros = antes; desenhar(); showToast('Não deu pra excluir: ' + e.message, 'error'); }
}

// A coluna sem lado guarda o maior dos dois. `antes` = como estava salvo: se a
// pessoa apagou os dois lados que existiam, o valor sem lado sai também.
function juntarLados(medidas, antes = null) {
  const med = { ...medidas };
  for (const m of MEDIDAS.filter(x => x.par)) {
    const e = med[LADO_ESQ(m.k)], d = med[LADO_DIR(m.k)];
    if (e != null || d != null) med[m.k] = Math.max(e ?? -Infinity, d ?? -Infinity);
    else if (antes && (antes[LADO_ESQ(m.k)] != null || antes[LADO_DIR(m.k)] != null)) med[m.k] = null;
  }
  return med;
}

async function salvar() {
  const btn = document.querySelector('#cp-inline [data-salvar]');
  // Salva o que tiver (Élton, 19/10): as fotos e o resto das medidas dá pra
  // completar depois, enquanto a medição do mês está aberta.
  const med = juntarLados(novo.medidas);
  const temAlgo = MEDIDAS.some(m => med[m.k] != null) || LADOS.some(l => novo.fotos[l.k]);
  if (!temAlgo) { showToast('Preencha pelo menos uma medida ou tire uma foto.', 'info'); return; }
  if (btn) { btn.disabled = true; btn.textContent = 'Salvando…'; }
  try {
    const fotos = {};
    for (const l of LADOS) {
      const f = novo.fotos[l.k];
      if (f?.blob) fotos[l.k] = await subirFotoCorpo(f.blob, l.k);
      else if (f?.path) fotos[l.k] = f.path;
    }
    const pct = gorduraNavy({ sexo: dados.sexo, alturaCm: dados.alturaCm, pescoco: med.pescoco, cintura: med.cintura, quadril: med.quadril });
    let row;
    if (novo.id) {
      row = await atualizarRegistro(novo.id, { medidas: med, gorduraPct: pct, fotos });
      registros = registros.map(r => (r.id === row.id ? row : r));
    } else {
      const data = ehAdmin ? novo.data : undefined;
      row = await salvarRegistro({ medidas: med, gorduraPct: pct, fotos, data, maisNova: !data || !registros.some(r => r.data > data) });
      registros = porData([row, ...registros]);
    }
    await assinar();
    novo = null; adminNova = false;
    desenhar();
    const faltam = LADOS.filter(l => !row.fotos?.[l.k]).length;
    showToast(faltam ? `✅ Salvo! Faltam ${faltam} ${faltam === 1 ? 'foto' : 'fotos'}: completa quando puder.` : '✅ Medição registrada!', 'success');
  } catch (e) {
    showToast('Erro ao salvar: ' + e.message, 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Salvar'; }
  }
}

// Ao tocar num slot: escolhe câmera (abre a câmera) ou galeria. Resolve com
// 'camera' | 'galeria' | null.
function escolherFoto() {
  return new Promise((resolve) => {
    const ov = document.createElement('div');
    ov.className = 'cp-escolha-ov';
    ov.innerHTML = `
      <div class="cp-escolha">
        <div class="cp-escolha-tit">Foto de progresso</div>
        <button type="button" class="cp-escolha-op" data-op="camera">📷 Tirar foto agora</button>
        <button type="button" class="cp-escolha-op" data-op="galeria">🖼️ Escolher da galeria</button>
        <button type="button" class="cp-escolha-cancel" data-op="">Cancelar</button>
      </div>`;
    document.body.appendChild(ov);
    const fim = (v) => { ov.remove(); resolve(v); };
    ov.addEventListener('click', (e) => {
      if (e.target === ov) return fim(null);
      const b = e.target.closest('[data-op]');
      if (b) fim(b.dataset.op || null);
    });
  });
}

// Câmera com MOLDE: vídeo ao vivo + silhueta-guia (avatar) + linha da cintura. A
// pessoa encaixa o corpo no molde → enquadramento igual todo mês (base do
// comparativo). Resolve com um blob JÁ reduzido (~1080px) ou null (cancelou).
function abrirCameraGuia(lado) {
  return new Promise((resolve) => {
    const info = LADOS.find(l => l.k === lado) || { molde: 'frente', crop: 'cima', lbl: '' };
    // Molde do boneco com fita (img/corpo/*-frente|lado.png) desligado por enquanto (Élton 13/11).
    const ov = document.createElement('div');
    ov.className = 'cam-guia-ov';
    ov.innerHTML = `
      <div class="cam-guia-msg"><b>${info.lbl}</b> · 💡 pra <b>precisão maior</b>, em <b>jejum antes do café</b>. Mantenha a <b>mesma distância</b> todo mês (pode cortar as mãos).</div>
      <video class="cam-guia-video" autoplay playsinline muted></video>
      ${''/* molde do boneco com fita tirado por enquanto (Élton 13/11) — volta quando refizermos as fotos */}
      <div class="cam-guia-barra">
        <button type="button" class="cam-guia-btn" data-cam="cancel">Cancelar</button>
        <button type="button" class="cam-guia-shot" data-cam="shot" aria-label="Tirar foto"></button>
        <span class="cam-guia-espaco"></span>
      </div>`;
    document.body.appendChild(ov);
    const video = ov.querySelector('video');
    let stream = null;   // sempre câmera TRASEIRA (frontal distorce e afasta) — sem virar

    async function start() {
      if (stream) stream.getTracks().forEach(t => t.stop());
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1080 }, height: { ideal: 1440 } }, audio: false,
        });
        video.srcObject = stream;
      } catch (e) {
        showToast('Não consegui abrir a câmera. Use a galeria.', 'error');
        fim(null);
      }
    }
    function fim(v) {
      if (stream) stream.getTracks().forEach(t => t.stop());
      ov.remove();
      resolve(v);
    }
    ov.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-cam]'); if (!b) return;
      const act = b.dataset.cam;
      if (act === 'cancel') return fim(null);
      if (act === 'shot') {
        if (!video.videoWidth) return;
        const max = 1080;
        const escala = Math.min(1, max / Math.max(video.videoWidth, video.videoHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.round(video.videoWidth * escala);
        cv.height = Math.round(video.videoHeight * escala);
        cv.getContext('2d').drawImage(video, 0, 0, cv.width, cv.height);
        const blob = await new Promise(r => cv.toBlob(b2 => r(b2), 'image/jpeg', 0.82));
        cv.width = 0; cv.height = 0;
        fim(blob);
      }
    });
    start();
  });
}

// Reduz a foto antes de subir. Decodifica JÁ no tamanho final (createImageBitmap
// com resize) — o modo antigo decodificava a foto INTEIRA em resolução máxima e
// estourava a memória em fotos gigantes de celular ("memória insuficiente").
async function reduzir(file, max = 1080) {
  // 1) Dimensões sem segurar o bitmap full-res (via <img>, barato).
  const url = URL.createObjectURL(file);
  let dims;
  try {
    dims = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload  = () => resolve({ w: im.naturalWidth || im.width, h: im.naturalHeight || im.height });
      im.onerror = () => reject(new Error('img'));
      im.src = url;
    });
  } catch { URL.revokeObjectURL(url); throw new Error('falha'); }

  const maior = Math.max(dims.w, dims.h) || max;
  const escala = Math.min(1, max / maior);
  const w = Math.max(1, Math.round(dims.w * escala));
  const h = Math.max(1, Math.round(dims.h * escala));

  // 2) Decodifica JÁ reduzido (memória de pico baixa); fallback pro modo antigo.
  let bmp;
  try {
    bmp = await createImageBitmap(file, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
  } catch {
    bmp = await createImageBitmap(file);
  }
  URL.revokeObjectURL(url);

  // 3) Canvas no tamanho final e libera tudo depois.
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  const blob = await new Promise((res, rej) =>
    cv.toBlob(b => b ? res(b) : rej(new Error('falha')), 'image/jpeg', 0.82));
  cv.width = 0; cv.height = 0;   // libera o buffer do canvas
  return blob;
}
