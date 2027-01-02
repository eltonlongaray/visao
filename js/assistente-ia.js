// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1 — IMPORTS
// BLOCO 2 — INIT — injeta o pet no DOM (uma vez por sessão)
// BLOCO 3 — ESTADOS — idle | sleeping | excited | thinking
// BLOCO 4 — HTML DO PET
// BLOCO 5 — HANDLERS — click, fechar, atalhos, Enter
// BLOCO 6 — SEND + ESTADO DE CONVERSA
// BLOCO 7 — ROTEADOR DE COMANDOS
// BLOCO 8 — HANDLERS DE COMANDOS
// BLOCO 8.5 — EDIÇÃO E REAGENDAMENTO VIA PET
// BLOCO 8.6 — CAIXA DE FERRAMENTAS (LISTAS) VIA PET
// BLOCO 8.7 — PREPARO FÍSICO VIA PET
// BLOCO 8.8 — CHECK-IN (o Pet puxa conversa + bolinha vermelha)
// BLOCO 8.9 — CONVERSA GUIADA (entende a resposta no contexto e pergunta o porquê)
// BLOCO 8.10 — NOTA DE ONTEM PELO PET (orgulho/falha, melhorar, sono, cochilo, madrugada)
// BLOCO 8.11 — RITUAL PELO PET (água, sono, nota de qualquer dia, excluir, feito em outro dia, ver agenda)
// BLOCO 8.12 — CONTAS A PAGAR EM LOTE
// BLOCO 8.13 — CONFIGURAR O APP CONVERSANDO (horário padrão, tema, abrir tela, atividades)
// BLOCO 8.14 — DESEMPENHO, REFLEXÃO DA SEMANA E OBJETIVOS PELO PET
// BLOCO 8.15 — IDEAL (OS 6 PILARES) PELO PET
// BLOCO 8.18 — AGENDA ONLINE E RIFAS (LADO DO DONO) PELO PET
// BLOCO 8.16 — AJUDA PRA LEMBRAR DE REGISTRAR / TER CONSTÂNCIA
// BLOCO 8.17 — DESAFIOS PELO PET (ver, ranking, entrar, código, sair, check-in, criar, grupo)
// BLOCO 8.19 — AJUSTES PELO PET (perfil, idioma, som das notificações, exportar, sugestão)
// BLOCO 8.20 — KANBAN PELO PET (tarefas do dia: modalidades e colunas A fazer/Fazendo/Feito)
// BLOCO 8.21 — FONTES DE RENDA PELO PET (cards, divisões e clientes)
// BLOCO 8.22 — REGISTRAR GASTO E GANHO PELO PET (abre o pop-up do Controle financeiro preenchido)
// BLOCO 8.23 — FICHA DE TREINO POR DIA DA SEMANA PELO PET
// BLOCO 9 — HELPERS DE MENSAGEM
// BLOCO 10 — MICROFONE — waveform visual + continuous recognition
// BLOCO 11 — ANIMAÇÃO DO OLHO — pisca no estado idle
// ─────────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
// BLOCO 1: IMPORTS
// ═══════════════════════════════════════════════════════════════
import {
  getDay, setDayMeta as _setDayMeta, getDayTasks, addDayTask as _addDayTask, updateDayTask as _updateDayTask,
  deleteDayTask as _deleteDayTask, fetchDaysRange, getShifts,
  getCategories, saveCategory as _saveCategory, deleteCategory as _deleteCategory, getProfile, setProfile, getWeekNote, setWeekNote,
  dayId, sleepDuration, formatTime, getWeekdayTemplate, setWeekdayTemplate as _setWeekdayTemplate
} from './banco-dados.js';
import { numeroZap } from './telefone.js';
import { calcularConstancia } from './metricas-constancia.js';
import { scheduleNotif, notifTag, requestPermission, canInstallApp, promptInstallApp } from './notificacoes.js';
import { t, getLang } from './idioma.js';
import { extrairCampos } from './ditado-campos.js';
import { parseRecorrencia, ruleLabel, ordWeekday, RECUR_STRIP, nextOccurrence } from './recorrencia.js';
import { juntarFala } from './ditado-merge.js';
import {
  carregarFerramentas, adicionarItem, marcarItem, editarItem, apagarItem, adicionarSecao,
  limparFeitos, renomearSecao, apagarSecao, criarGrupo, apagarGrupo, renomearGrupo,
  valorDoItem, reais, marcarPrioridade, ehPrioAtividade, adicionarPrioridade, moverPrioridade,
} from './ferramentas.js';
import * as PL from './pet-listas.js?v=20261026a';
import * as TRN from './treino-registro.js';
import * as PP from './pet-preparo.js?v=20261104a';
import * as PC from './pet-conversa.js?v=20261006a';
import * as PN from './pet-nuvem.js?v=20261229a';
import * as PNT from './pet-nota.js?v=20261006a';
import * as PR from './pet-ritual.js?v=20261009g';
import * as PCF from './pet-config.js?v=20261230b';
import * as PDS from './pet-desempenho.js?v=20261021a';
import * as PI from './pet-ideal.js?v=20261026a';
import * as PDF from './pet-desafios.js?v=20261103a';
import * as PNG from './pet-negocio.js?v=20261015a';
import { navigate, forceRender } from './roteador.js';
import { currentTheme, applyTheme } from './tema.js';
import * as PCT from './pet-contas.js?v=20261008a';
import * as PAJ from './pet-ajustes.js?v=20261103a';
import * as PKB from './pet-kanban.js?v=20261129a';
import * as PRD from './pet-renda.js?v=20261211d';
import * as PFI from './pet-financas.js?v=20261212a';
import * as PFT from './pet-ficha.js?v=20261230a';
import * as FT from './ficha-treino.js';
import { anotarNoDiario } from './pet-diario.js?v=20261007a';

// O que o Pet grava avisa a tela aberta (o Ritual recarrega a semana).
// Sem isso, a nota/hora anotada pelo Pet não aparecia ao abrir a nota na tela
// (Élton, 31/10): o Ritual mostrava o que tinha carregado antes.
const _avisaTela = (fn) => async (...a) => {
  const r = await fn(...a);
  document.dispatchEvent(new CustomEvent('falcon:pet-gravou'));
  return r;
};
const setDayMeta = _avisaTela(_setDayMeta), addDayTask = _avisaTela(_addDayTask),
  updateDayTask = _avisaTela(_updateDayTask), deleteDayTask = _avisaTela(_deleteDayTask),
  saveCategory = _avisaTela(_saveCategory), deleteCategory = _avisaTela(_deleteCategory),
  setWeekdayTemplate = _avisaTela(_setWeekdayTemplate);

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: INIT — injeta o pet no DOM (uma vez por sessão)
// ═══════════════════════════════════════════════════════════════
export function initPet() {
  if (document.getElementById('visao-pet')) return;
  document.body.insertAdjacentHTML('beforeend', buildPetHTML());
  attachHandlers();
  scheduleBlink();
  // Check-in só com a pessoa logada (precisa dos dados dela)
  import('./autenticacao.js').then(({ auth, onAuthStateChanged }) =>
    onAuthStateChanged(auth, (u) => { if (u) setTimeout(prepararCheckin, 4000); })).catch(() => {});
}

export function showPet() {
  const el = document.getElementById('visao-pet');
  if (el) el.classList.remove('pet-hidden');
}

export function hidePet() {
  const el = document.getElementById('visao-pet');
  if (el?.classList.contains('pet-guiding')) return;  // durante o tour ele fica
  closeChatPanel();
  if (el) el.classList.add('pet-hidden');
}

export function openPetChat() {
  showPet();
  setTimeout(openChatPanel, 60);
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 3: ESTADOS — idle | sleeping | excited | thinking
// ═══════════════════════════════════════════════════════════════
export function setPetState(state) {
  const el = document.getElementById('visao-pet');
  if (el) el.dataset.state = state;
}

export function setBadge(count) {
  const badge = document.getElementById('pet-badge');
  if (!badge) return;
  badge.textContent = count > 9 ? '9+' : String(count);
  badge.style.display = count > 0 ? 'flex' : 'none';
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 3.5: MODO GUIA — durante o tutorial o pet sai do canto e
// passeia pela tela, parando ao lado do que está sendo destacado.
// ═══════════════════════════════════════════════════════════════
const PET_SIZE = 58;    // corpo do pet (aprox)
const OLHO_X = 4, OLHO_Y = 3.3; // deslocamento da ÍRIS (unidades do SVG)
const PUPILA_MULT = 3.5;        // a pupila anda 3.5x isso, dentro da íris

// Limite inferior: mede a barra do tour DE VERDADE (a mensagem varia de altura,
// e chutar um valor fixo fazia o pet sumir atrás do balão).
function limiteInferior(tam) {
  const barra = document.querySelector('.tour2-bar');
  const topoBarra = barra ? barra.getBoundingClientRect().top : window.innerHeight - 200;
  return topoBarra - (tam || PET_SIZE) - 16;
}
// Tamanho real do corpo do pet (o CSS pode variar)
function tamanhoPet(el) {
  return el?.querySelector('.pet-body')?.getBoundingClientRect().width || PET_SIZE;
}

let _gazeTimer = null;
let _petPos = null;          // centro do pet na tela
let _alvoPos = null;         // centro do que está sendo destacado
let _olhandoUsuario = false;

export function petGuideStart() {
  const el = document.getElementById('visao-pet');
  if (!el) return;
  closeChatPanel();
  el.classList.remove('pet-hidden');
  // Some de onde está e reaparece já solto, em modo guia
  el.classList.add('pet-vanish');
  setTimeout(() => {
    el.classList.add('pet-guiding');
    // Posição inicial (senão nasce sem left/top e vai parar no canto errado)
    const tam = tamanhoPet(el);
    el.style.left = `${Math.round(window.innerWidth / 2 - tam / 2)}px`;
    el.style.top  = `${Math.round(limiteInferior(tam))}px`;
    el.dataset.state = 'idle';   // idle = ele continua piscando (blink só roda em idle)
    el.classList.remove('pet-vanish');
  }, 220);
}

export function petGuideEnd() {
  const el = document.getElementById('visao-pet');
  if (!el) return;
  pararAlternanciaOlhar();
  el.classList.add('pet-vanish');
  setTimeout(() => {
    el.classList.remove('pet-guiding', 'pet-at-home');
    // Devolve TUDO que o guia mexeu, não só left/top: right/bottom/align foram
    // alterados pra corrigir o olho, e sem limpar, o pet nasceria fora do
    // canto ao terminar o tour. aplicarPosicaoPet redefine na sequência.
    ['left', 'top', 'right', 'bottom', 'align-items'].forEach(p => el.style.removeProperty(p));
    aplicarPosicaoPet();
    el.querySelector('.pet-iris-group')?.removeAttribute('transform');
    el.querySelector('.pet-pupil-group')?.removeAttribute('transform');
    el.querySelector('.pet-lid-top')?.setAttribute('ry', LID_RY);
    el.querySelector('.pet-lid-bot')?.setAttribute('ry', LID_RY);
    el.dataset.state = 'idle';
    el.classList.remove('pet-vanish');
  }, 220);
}

// Coloca o pet AO LADO do destaque (direita → esquerda → acima → abaixo).
// Nunca por cima das palavras, nunca invadindo a barra do tour.
export function petGuideTo(rect) {
  const el = document.getElementById('visao-pet');
  if (!el || !el.classList.contains('pet-guiding')) return;
  el.classList.remove('pet-at-home');   // saiu do cantinho, volta ao z-index normal
  const vw = window.innerWidth, vh = window.innerHeight;
  const TAM = tamanhoPet(el);
  // Ele fica ACIMA da barra em z-index, então pode ir junto da marcação mesmo
  // que ela esteja lá embaixo — o limite agora é só a tela.
  const maxY = vh - TAM - 12;
  const GAP = 12;
  let x, y, mira = null;

  if (!rect || (!rect.width && !rect.height)) {
    // Sem alvo (boas-vindas / final): perto da mensagem, logo acima da barra
    x = vw / 2 - TAM / 2;
    y = limiteInferior(TAM);
  } else {
    // Usa só a parte VISÍVEL do alvo — cards altos (Ritual) passam da tela e o
    // centro real deles cai fora da vista, jogando o pet pro lugar errado.
    const vis = {
      top:    Math.max(rect.top, 0),
      bottom: Math.min(rect.bottom, vh),
      left:   Math.max(rect.left, 0),
      right:  Math.min(rect.right, vw),
    };
    const centroX = (vis.left + vis.right) / 2;
    const centroY = (vis.top + vis.bottom) / 2;
    const larguraAlvo = vis.right - vis.left;
    const alvoAlto  = (vis.bottom - vis.top) > vh * 0.55;   // card do dia no Ritual
    const alvoLargo = larguraAlvo > vw * 0.62;              // card que ocupa a tarja

    if (alvoAlto) {
      // Card muito alto: pet no topo, na altura do × de fechar, pra não tapar
      // o começo do conteúdo.
      x = 8;
      const bx = document.querySelector('.tour2-floating-x')?.getBoundingClientRect();
      y = bx ? bx.top + (bx.height - TAM) / 2 : 14;
    } else if (alvoLargo) {
      // Card largo ocupa a tarja toda — não há lateral livre e, na mesma
      // altura, o pet cai DENTRO dele. Então fica FORA: canto esquerdo, ACIMA
      // do card se couber, senão abaixo. O olhar vai em diagonal pro centro.
      x = 8;
      y = (vis.top - GAP - TAM >= 12) ? vis.top - GAP - TAM
                                      : Math.min(vis.bottom + GAP, maxY);
    } else {
      // Alvo estreito (toggle, botão): pet à ESQUERDA e no vertical OPOSTO —
      // alvo em cima → pet abaixo; alvo embaixo → pet acima. Isso cria a
      // diagonal: reto embaixo do alvo, o olhar caía pra baixo, longe dele.
      x = rect.left - GAP - TAM;
      if (x < 8) x = Math.min(rect.right + GAP, vw - TAM - 8);  // não cabe à esquerda → direita
      y = centroY < vh / 2 ? Math.min(vis.bottom + GAP, maxY)
                           : Math.max(vis.top - GAP - TAM, 12);
    }
    mira = { x: centroX, y: alvoAlto ? Math.min(centroY, vis.top + vh * 0.3) : centroY };
  }

  x = Math.max(8, Math.min(x, vw - TAM - 8));
  y = Math.max(12, Math.min(y, maxY));
  // Limpa right/bottom (deixados por aplicarPosicaoPet) e força o olho pro
  // COMEÇO do container. O container tem 288px por causa do painel embutido;
  // com align-items:flex-end o olho ia pra direita DELE e aparecia ~230px à
  // direita do left que eu setava — anulando todo o cálculo de posição.
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.style.alignItems = 'flex-start';
  el.style.left = `${Math.round(x)}px`;
  el.style.top  = `${Math.round(y)}px`;

  _petPos  = { x: x + TAM / 2, y: y + TAM / 2 };
  _alvoPos = mira;
  _olhandoUsuario = false;
  aplicarOlhar();
  iniciarAlternanciaOlhar();
}

// Último passo do tour: o pet volta pro LUGAR REAL dele (o mesmo do CSS:
// bottom 78px / right 14px) e encara o usuário. Ganha z-index maior porque
// ali a barra do tour passa por cima — senão ele sumiria atrás do balão.
export function petGuideHome() {
  const el = document.getElementById('visao-pet');
  if (!el || !el.classList.contains('pet-guiding')) return;
  const corpo = el.querySelector('.pet-body');
  const tam = corpo?.getBoundingClientRect().width || PET_SIZE;
  const x = window.innerWidth  - tam - 14;   // right: 14px
  const y = window.innerHeight - tam - 78;   // bottom: 78px
  el.classList.add('pet-at-home');
  // mesma base do petGuideTo: olho no início do container, right/bottom limpos,
  // senão o x calculado do canto direito não bate com onde o olho aparece
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.style.alignItems = 'flex-start';
  el.style.left = `${Math.round(x)}px`;
  el.style.top  = `${Math.round(y)}px`;
  _petPos = { x: x + tam / 2, y: y + tam / 2 };
  _alvoPos = null;
  _olhandoUsuario = true;      // encara o usuário
  aplicarOlhar();
  pararAlternanciaOlhar();
}

// ── Olhar: alterna entre o destaque e o usuário (parece que conversa) ──
function iniciarAlternanciaOlhar() {
  pararAlternanciaOlhar();
  _gazeTimer = setInterval(() => {
    _olhandoUsuario = !_olhandoUsuario;
    aplicarOlhar();
    // Ao voltar o olhar pra você, ele pisca — natural e garante a piscada
    // (o sorteio do blink quase nunca caía na janela certa)
    if (_olhandoUsuario) setTimeout(piscar, 420);
  }, 2300);
}

// Piscada: só faz sentido de frente (de lado/cima a pálpebra está redimensionada)
function piscar() {
  const pet = document.getElementById('visao-pet');
  if (!pet || pet.dataset.state !== 'idle') return;
  if (pet.classList.contains('pet-guiding') && !_olhandoUsuario) return;
  pet.classList.add('pet-blinking');
  setTimeout(() => pet.classList.remove('pet-blinking'), 180);
}
function pararAlternanciaOlhar() {
  if (_gazeTimer) clearInterval(_gazeTimer);
  _gazeTimer = null;
}

// Usa só a DIREÇÃO do alvo, não a distância. Assim o olhar tem sempre a mesma
// intensidade: mesma direção = mesmo olhar em qualquer passo. E o resultado cai
// sempre sobre uma elipse fixa, então na diagonal os eixos não somam e estouram.
function aplicarOlhar() {
  const el = document.getElementById('visao-pet');
  if (!el) return;
  if (_olhandoUsuario || !_alvoPos || !_petPos) { moverPupila(el, 0, 0); return; }
  const dx = _alvoPos.x - _petPos.x, dy = _alvoPos.y - _petPos.y;
  const d = Math.hypot(dx, dy) || 1;
  moverPupila(el, dx / d * OLHO_X, dy / d * OLHO_Y);
}

// Move a íris (com a pupila junto) sobre a esclera branca — como olho de verdade.
// Olhando pra cima/baixo, a pálpebra daquele lado DIMINUI pra não cortar o olhar.
// Usa atributo do SVG (nativo e universal).
const LID_RY = 22;    // altura normal da pálpebra
const LID_ABRE = 1.3; // quanto a pálpebra do lado do olhar recua (abre)
const LID_SEGUE = 0.5;// quanto a de cima desce junto quando ele olha pra baixo
const FOLGA_LID = 18; // limite pra pupila (ry 11) nunca encostar na pálpebra
function moverPupila(el, ex, ey) {
  // A ÍRIS desliza pouco (é o que faz a borda afinar de um lado e viajar do
  // outro). A PUPILA desliza bem mais, DENTRO da íris, chegando perto da borda.
  el.querySelector('.pet-iris-group')?.setAttribute('transform', `translate(${ex.toFixed(1)} ${ey.toFixed(1)})`);
  el.querySelector('.pet-pupil-group')?.setAttribute('transform',
    `translate(${(ex * PUPILA_MULT).toFixed(1)} ${(ey * PUPILA_MULT).toFixed(1)})`);
  ey = ey * (1 + PUPILA_MULT);   // pálpebras seguem o deslocamento TOTAL da pupila
  // As pálpebras SEGUEM a pupila 1:1, então ela sempre ENCOSTA na de cima
  // (olhando pra cima) ou na de baixo (olhando pra baixo).
  // Geometria: pupila ry=11 em cy=30; pálpebra de cima tem borda em `ry`,
  // a de baixo em `60-ry`. Cobrindo 3 unidades da pupila → ry = 22 ± ey.
  // A pálpebra do lado do olhar recua MAIS que o olhar (1.3x), pra a pupila
  // nunca ficar escondida atrás dela. Olhando pra baixo, a de cima desce junto
  // (um pouco), mas sem alcançar a pupila.
  let ryCima, ryBaixo;
  if (ey < 0) {                                  // olhando pra CIMA
    ryCima  = LID_RY + LID_ABRE * ey;            // recua bastante
    ryBaixo = LID_RY;                            // a oposta fica parada
  } else {                                       // olhando pra BAIXO
    ryCima  = LID_RY + LID_SEGUE * ey;           // desce junto, de leve
    ryBaixo = LID_RY - LID_ABRE * ey;            // recua bastante
  }
  // SÓ com o olhar direcionado (no tutorial): abre o quanto for preciso pra a
  // pupila não encostar. Parado/olhando pra frente ela volta ao normal — e aí
  // fica levemente coberta pelas pálpebras, que é o visual de sempre.
  if (Math.abs(ex) > 0.5 || Math.abs(ey) > 0.5) {
    ryCima  = Math.min(ryCima,  FOLGA_LID + ey);
    ryBaixo = Math.min(ryBaixo, FOLGA_LID - ey);
  }
  el.querySelector('.pet-lid-top')?.setAttribute('ry', Math.max(0, ryCima).toFixed(1));
  el.querySelector('.pet-lid-bot')?.setAttribute('ry', Math.max(0, ryBaixo).toFixed(1));
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 4: HTML DO PET
// ═══════════════════════════════════════════════════════════════
function buildPetHTML() {
  return `
<div id="visao-pet" data-state="idle" class="pet-hidden">

  <!-- Painel de chat -->
  <div id="pet-chat" class="pet-chat">

    <div class="pet-chat-header">
      <div class="pet-chat-title">
        <div class="pet-eye-mini"></div>
        <span>Falcon</span>
      </div>
      <button class="pet-chat-close" id="pet-chat-close">${t('pet.close')}</button>
    </div>

    <!-- Atalhos rápidos -->
    <div class="pet-quick-actions" id="pet-quick-actions">
      <button class="pet-qa-btn" data-pet-cmd="sleep">🌙 ${t('pet.qa.sleep')}</button>
      <button class="pet-qa-btn" data-pet-cmd="streak">🔥 ${t('pet.qa.streak')}</button>
      <button class="pet-qa-btn" data-pet-cmd="water">💧 ${t('pet.qa.water')}</button>
      <button class="pet-qa-btn" data-pet-cmd="tasks">✅ ${t('pet.qa.tasks')}</button>
    </div>

    <div class="pet-chat-messages" id="pet-messages">
      <div class="pet-msg pet-msg-bot">
        <span>${t('pet.greeting')}</span>
      </div>
      <div class="pet-msg pet-msg-bot">
        <button class="pet-ajuda-btn" id="pet-ajuda">❓ Ajuda — o que dá pra fazer</button>
      </div>
    </div>

    <div id="pet-input-row" class="pet-chat-input-row">
      <textarea
        id="pet-input"
        class="pet-input"
        placeholder="${t('pet.placeholder')}"
        autocomplete="off"
        autocorrect="on"
        spellcheck="true"
        lang="pt-BR"
        autocapitalize="sentences"
        enterkeyhint="enter"
        rows="1"
      ></textarea>
      <button class="pet-mic-btn" id="pet-mic-btn" title="${t('pet.mic.title')}" aria-label="${t('pet.mic.label')}">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="2" width="6" height="12" rx="3"/>
          <path d="M5 10v2a7 7 0 0 0 14 0v-2"/>
          <line x1="12" y1="19" x2="12" y2="23"/>
          <line x1="8" y1="23" x2="16" y2="23"/>
        </svg>
      </button>
      <button class="pet-send-btn" id="pet-send-btn" aria-label="${t('pet.send')}">➤</button>
    </div>
    <div id="pet-rec-live" class="pet-rec-live" style="display:none" aria-live="polite"></div>
    <div id="pet-recording-bar" class="pet-recording-bar" style="display:none">
      <canvas id="pet-waveform" class="pet-waveform"></canvas>
      <button id="pet-rec-cancel" class="pet-rec-cancel" aria-label="${t('pet.cancel')}">×</button>
      <button id="pet-rec-confirm" class="pet-rec-confirm" aria-label="${t('pet.confirm')}">✓</button>
    </div>
  </div>

  <!-- Corpo do pet — O OLHO INTEIRO -->
  <!-- Embrulho só pra bolinha: o corpo tem overflow:hidden e cortava ela -->
  <div class="pet-body-wrap">
  <div class="pet-body" id="pet-body" role="button" aria-label="${t('pet.open')}" tabindex="0">
    <svg class="pet-eye-svg" viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id="petEyeClip"><circle cx="30" cy="30" r="30"/></clipPath>
      </defs>
      <circle cx="30" cy="30" r="30" fill="#f4f1ea"/>
      <g clip-path="url(#petEyeClip)">
        <g class="pet-iris-group">
          <circle cx="30" cy="30" r="27" fill="#eab308" stroke="#0d0d0d" stroke-width="8"/>
          <!-- Reflexos andam JUNTO com a pupila (senão ela desliza por baixo deles) -->
          <g class="pet-pupil-group">
            <ellipse cx="30" cy="30" rx="7" ry="11" fill="#0d0d0d" class="pet-pupil"/>
            <circle cx="34" cy="24" r="3.6" fill="white" opacity="0.85"/>
            <circle cx="26" cy="35" r="1.6" fill="white" opacity="0.35"/>
          </g>
        </g>
      </g>
      <ellipse cx="30" cy="0" rx="32" ry="22" fill="#7c3aed" class="pet-lid-top"/>
      <ellipse cx="30" cy="60" rx="32" ry="22" fill="#7c3aed" class="pet-lid-bot"/>
    </svg>
    <div class="pet-zzz" aria-hidden="true">
      <span style="--d:0s">z</span>
      <span style="--d:0.5s">z</span>
      <span style="--d:1s">Z</span>
    </div>
  </div>
  <div id="pet-badge" class="pet-badge" style="display:none">1</div>
  </div>
</div>`;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 5: HANDLERS — click, fechar, atalhos, Enter
// ═══════════════════════════════════════════════════════════════
// Cresce até 160px; passou disso, a caixa rola com o dedo (Élton, 03/11: com
// overflow escondido só dava pra andar com o cursor)
function resizePetInput(el) {
  el.style.height = '0px';
  requestAnimationFrame(() => {
    el.style.height = Math.min(el.scrollHeight, 160) + 'px';
    el.style.overflowY = el.scrollHeight > 160 ? 'auto' : 'hidden';
  });
}

function attachHandlers() {
  document.getElementById('pet-body').addEventListener('click', () => {
    if (_petMoveu) { _petMoveu = false; return; }   // acabou de arrastar: não abre
    toggleChat();
  });
  aplicarPosicaoPet();
  ligarArrastePet();
  document.getElementById('pet-body').addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') toggleChat();
  });
  document.getElementById('pet-chat-close').addEventListener('click', closeChatPanel);
  document.getElementById('pet-send-btn').addEventListener('click', handleSend);
  const petInput = document.getElementById('pet-input');
  petInput.addEventListener('keydown', e => {
    // Enter quebra a linha (Élton 17/11); envia pela setinha. No computador,
    // Ctrl/Cmd+Enter também envia.
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); handleSend(); }
  });
  petInput.addEventListener('input', () => resizePetInput(petInput));
  document.getElementById('pet-mic-btn').addEventListener('click', startMic);
  document.getElementById('pet-rec-cancel').addEventListener('click', stopMicCancel);
  document.getElementById('pet-rec-confirm').addEventListener('click', stopMicConfirm);

  // Atalhos rápidos via data-pet-cmd (chama função diretamente, sem passar pelo NLP)
  let qaDispatching = false;
  document.getElementById('pet-messages').addEventListener('click', e => {
    if (e.target.closest('#pet-ajuda')) menuAjuda();
    else if (e.target.closest('#aj-agendar')) ensinarAgendar();
    else if (e.target.closest('#aj-editar')) ensinarEditar();
  });

  document.getElementById('pet-quick-actions').addEventListener('click', async e => {
    const btn = e.target.closest('.pet-qa-btn');
    if (!btn || qaDispatching) return;
    qaDispatching = true;
    setPetState('thinking');
    try {
      const cmd = btn.dataset.petCmd;
      let reply;
      if (cmd === 'sleep')  reply = await cmdSono();
      else if (cmd === 'streak') reply = await cmdSequencia();
      else if (cmd === 'water')  reply = await cmdHidratacao();
      else if (cmd === 'tasks')  reply = await cmdTarefas();
      if (reply) addMessage(reply, 'bot');
    } catch (err) {
      addMessage(t('pet.error.general'), 'bot');
    } finally {
      setPetState('idle');
      qaDispatching = false;
    }
  });
}

// Menu de Ajuda: EXECUTAR comandos (diferente dos atalhos de cima, que só
// CONSULTAM). Três opções em botões clicáveis, cada uma abre o como-fazer.
function menuAjuda() {
  const box = document.getElementById('pet-messages');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot';
  div.innerHTML = `<span class="pet-ajuda-menu">
    <strong>O que você quer fazer?</strong>
    <button class="pet-ajuda-op" id="aj-agendar">📅 Agendar uma atividade</button>
    <button class="pet-ajuda-op" id="aj-editar">✏️ Editar ou reagendar</button>
  </span>`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function ensinarEditar() {
  addMessage(
    '✏️ <strong>Pra mudar uma atividade que já existe</strong>, me diga o que trocar:<br><br>' +
    '• <em>"editar nome da tarefa Academia para Musculação"</em><br>' +
    '• <em>"editar horário do compromisso Reunião para 15h"</em><br>' +
    '• <em>"editar descrição do compromisso Reunião para Pauta trimestral"</em><br>' +
    '• <em>"adicionar lembrete à tarefa Academia"</em> (🔔 sininho na Home)<br>' +
    '• <em>"repetir tarefa Academia toda semana"</em> (🔁 repetição)<br>' +
    '• <em>"reagendar tarefa Mercado para sexta"</em><br><br>' +
    'Eu acho a atividade pelo nome e aplico a mudança. 🦅', 'bot');
}

// Ensina a agendar em UMA mensagem, com exemplo pronto pra copiar. Passo a
// passo cansa; um modelo que a pessoa adapta é mais rápido de entender.
function ensinarAgendar() {
  addMessage(
    '📅 <strong>Pra agendar, me diga tudo de uma vez</strong> — por texto ou voz:<br><br>' +
    '<em>"agendar compromisso sábado às 8 horas, título Academia, descrição Treino de perna"</em><br><br>' +
    'Eu separo sozinho:<br>' +
    '• <strong>o tipo</strong> — compromisso (com hora) ou tarefa<br>' +
    '• <strong>o dia e a hora</strong><br>' +
    '• <strong>o título</strong> — tem que ser uma <strong>atividade que você registrou lá na Home</strong> (é ela que faz contar pro objetivo). Se não existir, eu te ofereço criar na hora 😉<br>' +
    '• <strong>a descrição</strong> — um detalhe, se quiser<br>' +
    '• <strong>a repetição e o lembrete</strong> — você escolhe no card, com um toque (🔁 Repetir / 🔔 Lembrete)<br><br>' +
    'Depois é só tocar em <strong>registrar</strong> na prévia que eu monto. 🦅', 'bot');
}

function toggleChat() {
  const chat = document.getElementById('pet-chat');
  chat.classList.contains('pet-chat-open') ? closeChatPanel() : openChatPanel();
}

// ═══════════════════════════════════════════════════════════════
// TECLADO ABERTO — mantém o topo do painel e o campo de digitar visíveis.
// Sem isso o painel continua com a altura da tela inteira enquanto o teclado
// cobre metade dela, e o topo da janela sai fora do campo de visão.
// ═══════════════════════════════════════════════════════════════
function ajustarChatAoTeclado() {
  const pet  = document.getElementById('visao-pet');
  const chat = document.getElementById('pet-chat');
  if (!pet || !chat) return;

  // Fechado: devolve o controle pro CSS.
  if (!chat.classList.contains('pet-chat-open')) {
    pet.style.bottom = '';
    chat.style.height = '';
    chat.style.maxHeight = '';
    return;
  }

  // PINCH-ZOOM: o zoom também dispara resize/scroll do visualViewport (a altura
  // visível encolhe). Se recalcular aqui, o painel se redimensiona e o TOPO foge
  // enquanto a pessoa dá zoom. Com scale > 1 (ampliado), deixa tudo imóvel.
  const vvZoom = window.visualViewport;
  if (vvZoom && vvZoom.scale > 1.01) return;

  const vv      = window.visualViewport;
  const visivel = vv ? vv.height : window.innerHeight;

  // Quanto do RODAPÉ do layout viewport está encoberto pelo teclado. Existem
  // dois comportamentos de engine e o painel precisa funcionar nos dois:
  //   a) layout viewport NÃO encolhe -> encoberto = altura do teclado, e o pet
  //      (position:fixed) precisa subir pra não ficar atrás dele.
  //   b) layout viewport ENCOLHE     -> encoberto ~ 0, o pet já está no lugar
  //      certo sozinho, MAS o CSS continua calculando com 100vh, que não
  //      encolhe — era daí que vinha o painel vazando pra fora do topo.
  // Medir só (innerHeight - vv.height) dava 0 no caso (b) e a função desistia.
  const encoberto = vv
    ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
    : 0;

  // Distância do pet até o fundo do que está VISÍVEL (não até o fundo do layout).
  const levantado = encoberto > 40;
  pet.style.bottom = levantado ? (encoberto + 8) + 'px' : '';
  const basePet = levantado ? 8 : PET_BOTTOM;

  // 78 = corpo do pet (44) + gap (10) + respiro no topo (24).
  // A altura é escrita SEMPRE que o painel está aberto, e não só quando há
  // teclado: é a única medida que acompanha a tela visível de verdade.
  const altura = Math.max(180, Math.round(visivel - basePet - 78));
  chat.style.height    = altura + 'px';
  chat.style.maxHeight = altura + 'px';

  const msgs = document.getElementById('pet-messages');
  if (msgs) msgs.scrollTop = msgs.scrollHeight;
}

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', ajustarChatAoTeclado);
  window.visualViewport.addEventListener('scroll', ajustarChatAoTeclado);
}

// ═══════════════════════════════════════════════════════════════
// POSIÇÃO DO PET — padrão + arraste pelas laterais
// ═══════════════════════════════════════════════════════════════
// O padrão 78px punha o olho EM CIMA do botão de enviar do chat (28px de
// sobreposição, medidos). Descer não era opção: abaixo do botão sobram 10px
// até o cinturão e o corpo tem 44. Então ele sobe para 150 e, a partir daí,
// quem manda é o usuário: segura o olho e arrasta.
//
// O X é imantado numa das laterais — solto no meio da tela ele taparia
// conteúdo e ficaria no caminho de qualquer toque.
const POS_PET = 'visao_pet_pos';       // { lado: 'esq'|'dir', vert: 'cima'|'baixo' }
const PET_CORPO  = 58;                 // diâmetro do olho
const PET_MARGEM = 14;
const CINTURAO   = 84;                 // altura da barra de navegação de baixo
// Folga acima do cinturão. Um corpo inteiro (58) deixava o pet flutuando
// alto demais no meio da tela; meio corpo aproxima sem encostar na tarja.
// A tarja PLANA do cinturão só começa a 58px do fim da tela: a nav tem 84,
// mas os 26 de cima são a corcova da fivela. Medir a folga a partir de 84
// deixava o pet 34px no ar mesmo com "8 de folga".
const CINTURAO_COURO = 58;
const PET_FOLGA  = 8;
const PET_BOTTOM = CINTURAO_COURO + PET_FOLGA;
const PET_TOPO   = 16;                 // folga do topo quando está em cima

// Telas onde o pet NÃO aparece. Na conversa ele disputava espaço com o botão
// de enviar, a foto e as opções — e ali ele não tem nada a fazer: é ajudante
// de rotina, não de conversa.
const TELAS_SEM_PET = ['#/chat'];
function petEscondido() {
  return TELAS_SEM_PET.some(r => (location.hash || '').startsWith(r));
}

function _posSalva() {
  try { return JSON.parse(localStorage.getItem(POS_PET) || 'null'); } catch { return null; }
}

function aplicarPosicaoPet(lado, vert) {
  const el = document.getElementById('visao-pet');
  if (!el) return;
  // Durante o tutorial quem posiciona o pet é petGuideTo. Sem esta guarda, o
  // hashchange de cada troca de tela do tour re-rodava esta função e resetava
  // o pet pro canto — anulando o guia. Era por isso que os ajustes de posição
  // do tour "não mudavam nada".
  if (el.classList.contains('pet-guiding')) return;
  el.style.display = petEscondido() ? 'none' : '';
  if (petEscondido()) return;

  const salvo = _posSalva();
  const l = lado || (salvo?.lado === 'esq' ? 'esq' : 'dir');
  const v = vert || (salvo?.vert === 'cima' ? 'cima' : 'baixo');

  if (l === 'esq') {
    el.style.left = PET_MARGEM + 'px'; el.style.right = 'auto';
    el.style.alignItems = 'flex-start';
  } else {
    el.style.right = PET_MARGEM + 'px'; el.style.left = 'auto';
    el.style.alignItems = 'flex-end';
  }

  if (v === 'cima') {
    el.style.top = `calc(${PET_TOPO}px + env(safe-area-inset-top, 0px))`;
    el.style.bottom = 'auto';
    // Em cima, o painel tem que abrir PRA BAIXO — na ordem normal ele nasce
    // acima do olho e sairia inteiro pela borda superior da tela.
    el.classList.add('pet-em-cima');
  } else {
    el.style.bottom = PET_BOTTOM + 'px';
    el.style.top = 'auto';
    el.classList.remove('pet-em-cima');
  }

  // O painel do pet é dimensionado a partir daqui; publicar a altura evita
  // que o CSS calcule com um valor antigo.
  document.documentElement.style.setProperty('--pet-bottom',
    (v === 'cima' ? PET_TOPO : PET_BOTTOM) + 'px');
  ajustarChatAoTeclado();
}


let _petMoveu = false;   // impede que o arraste abra o chat ao soltar

function ligarArrastePet() {
  const el = document.getElementById('visao-pet');
  const corpo = document.getElementById('pet-body');
  if (!el || !corpo) return;

  const LIMIAR = 10;   // px de movimento que separam "toquei" de "arrastei"
  let x0 = 0, y0 = 0, ativo = false;
  let lado = _posSalva()?.lado === 'esq' ? 'esq' : 'dir';
  let vert = _posSalva()?.vert === 'cima' ? 'cima' : 'baixo';

  const px = (ev) => ev.clientX ?? ev.touches?.[0]?.clientX ?? 0;
  const py = (ev) => ev.clientY ?? ev.touches?.[0]?.clientY ?? 0;

  const comecar = (ev) => {
    if (document.getElementById('pet-chat')?.classList.contains('pet-chat-open')) return;
    x0 = px(ev); y0 = py(ev); ativo = true; _petMoveu = false;
    // Captura o ponteiro: garante que os movimentos sigam chegando mesmo se
    // o dedo sair de cima do olho durante o arraste.
    try { corpo.setPointerCapture(ev.pointerId); } catch {}
  };

  const mover = (ev) => {
    if (!ativo) return;
    const dx = px(ev) - x0, dy = py(ev) - y0;
    // Só vira arraste depois do limiar: sem isso qualquer tremida no toque
    // impediria de abrir o chat.
    if (!_petMoveu && Math.hypot(dx, dy) < LIMIAR) return;
    if (!_petMoveu) {
      _petMoveu = true;
      el.classList.add('pet-arrastando');
      if (navigator.vibrate) { try { navigator.vibrate(12); } catch {} }
    }
    ev.preventDefault();
    // Imantado nos 4 cantos: solto em qualquer ponto ele taparia conteúdo e
    // ficaria no caminho de toques. A metade da tela decide cada eixo.
    lado = px(ev) < window.innerWidth  / 2 ? 'esq'  : 'dir';
    vert = py(ev) < window.innerHeight / 2 ? 'cima' : 'baixo';
    aplicarPosicaoPet(lado, vert);
  };

  const soltar = (ev) => {
    try { if (ev?.pointerId != null) corpo.releasePointerCapture(ev.pointerId); } catch {}
    if (ativo && _petMoveu) {
      el.classList.remove('pet-arrastando');
      localStorage.setItem(POS_PET, JSON.stringify({ lado, vert }));
    }
    ativo = false;
  };

  corpo.addEventListener('pointerdown', comecar);
  corpo.addEventListener('pointermove', mover, { passive: false });
  corpo.addEventListener('pointerup', soltar);
  corpo.addEventListener('pointercancel', soltar);
  // Rede: se a captura falhar em algum navegador, a janela ainda responde.
  window.addEventListener('pointermove', mover, { passive: false });
  window.addEventListener('pointerup', soltar);
  window.addEventListener('resize', () => aplicarPosicaoPet());
  window.addEventListener('hashchange', () => setTimeout(() => aplicarPosicaoPet(), 150));
  window.addEventListener('falcon:layout', () => aplicarPosicaoPet());
}


// O painel do pet é uma camada sobre a tela, não uma rota. Sem entrada
// própria no histórico, o voltar do aparelho passava direto por ele e trocava
// a aba do cinturão — o painel ficava aberto por cima da tela errada.
let petNoHistorico = false;

function openChatPanel() {
  document.getElementById('pet-chat').classList.add('pet-chat-open');
  ajustarChatAoTeclado();   // dimensiona pela tela visível já na abertura
  setBadge(0);
  setPetState('idle');
  mostrarCheckin();
  if (!petNoHistorico) {
    history.pushState({ falconPet: 1 }, '');
    petNoHistorico = true;
  }
  // Sem focus() automático: abrir o chat não deve abrir o teclado junto.
  // O usuário toca no campo quando quiser escrever.
}

function fecharPainelDireto() {
  if (recording) stopMicCancel();
  setBadge(_fila.length);   // assunto que ficou pra trás volta pra bolinha
  document.getElementById('pet-chat')?.classList.remove('pet-chat-open');
  ajustarChatAoTeclado();   // devolve o pet pro canto e limpa a altura inline
}

let _ignorarPop = false;
function closeChatPanel() {
  // Fecha NA HORA (olho, botão Fechar). Antes ele só fazia history.back() e
  // esperava o popstate fechar, mas já tinha zerado petNoHistorico, então o
  // popstate saía cedo e o painel ficava aberto (Élton, 03/11: "fechar no olho").
  fecharPainelDireto();
  // Consome a entrada do histórico; sem isso sobraria lixo e um voltar futuro
  // não faria nada visível.
  if (petNoHistorico) { petNoHistorico = false; _ignorarPop = true; history.back(); }
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (_ignorarPop) { _ignorarPop = false; return; }
    if (!petNoHistorico) return;
    petNoHistorico = false;
    fecharPainelDireto();
  });
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 6: SEND + ESTADO DE CONVERSA
// ═══════════════════════════════════════════════════════════════
let convState = null;

async function handleSend() {
  const input = document.getElementById('pet-input');
  const text  = (input?.value || '').trim();
  if (!text) return;
  input.value = '';
  resizePetInput(input);
  addMessage(text, 'user');
  await dispatchCommand(text);
}

// Aceita texto (passa pelo roteador) ou função (botão do "você quis dizer?",
// que já sabe a intenção e não deve ser classificado de novo).
async function dispatchCommand(text) {
  setPetState('thinking');
  // "Digitando…" antes de responder: a resposta local é instantânea e ficava
  // seca. Os pontinhos somem quando a primeira resposta (texto ou card) entra.
  const parar = mostrarDigitando();
  await new Promise(r => setTimeout(r, 650 + Math.random() * 450));
  try {
    // Conversa guiada em andamento (o Pet perguntou algo): a frase é RESPOSTA,
    // não comando novo. Se não for resposta e parecer comando, segue o roteador.
    let reply;
    // O card "qual atividade é essa?" é a última fala do Pet: a frase é a resposta dele
    // (vem antes da conversa guiada, que pode ter ficado aberta lá em cima)
    const gate = typeof text !== 'function' && convState?.type === 'gate_atividade';
    // Lista colada "kanban / Trabalho / A fazer: … / Fazendo: …" (vários trabalhos de uma vez)
    if (typeof text !== 'function' && PKB.lerBloco(semChamado(text))) reply = await tentarKanbanBloco(semChamado(text));
    if (reply === undefined && typeof text !== 'function') reply = tentarDescricaoDoCard(semChamado(text));
    if (reply === undefined && gate && convState.ultimo()) reply = await tentarGateAtividade(semChamado(text));
    if (reply === undefined && typeof text !== 'function' && conversaAtiva()) reply = await continuarConversa(semChamado(text));
    // Ficha de treino ("põe supino na ficha de segunda"): antes do card de treino
    // aberto, que pegaria o exercício como correção dele
    if (reply === undefined && typeof text !== 'function') { const r = await tentarCofrinho(semChamado(text)); if (r !== undefined) reply = r; }
    if (reply === undefined && typeof text !== 'function') { const r = await tentarFicha(semChamado(text)); if (r !== undefined) reply = r; }
    // "Quantas séries de barra fixa?" → "3": completa o exercício (treino falado)
    if (reply === undefined && typeof text !== 'function' && _faltaSeries) { const r = await tentarSeriesQueFaltaram(semChamado(text)); if (r !== undefined) reply = r; }
    // Card de treino aberto + "corrija…/tira o…" (Élton, 04/11): é correção do card
    // O Pet mostrou a lista e pediu a ordem nova ("3, 1, 2"): resposta vem antes do resto
    if (reply === undefined && typeof text !== 'function' && Date.now() - _esperaOrdem < 10 * 60e3) { const r = await tentarOrdemTreino(semChamado(text)); if (r !== undefined) reply = r; }
    if (reply === undefined && typeof text !== 'function' && _treinoPendente) { const r = await tentarCorrigirTreino(semChamado(text)); if (r !== undefined) reply = r; }
    if (reply === undefined && gate && convState?.type === 'gate_atividade') reply = await tentarGateAtividade(semChamado(text));
    // "Isso aí!", "perfeito", "ficou bom" depois de um card: é só confirmação.
    // Antes caía no menu de ajuda (Élton, 04/11). Responde curto e segue.
    if (reply === undefined && typeof text !== 'function') { const r = respostaConfirmacao(semChamado(text)); if (r) reply = r; }
    // Frase longa e "falada" (não começa com comando): a IA na nuvem entende
    // primeiro, porque os regex costumam pegar só um pedaço e entender errado.
    // O Pet fez uma pergunta pra esclarecer o pedido: a resposta vai pra IA
    // junto com a conversa ("dia 10" sozinho completa "cadastra a conta de luz")
    if (reply === undefined && typeof text !== 'function' && esclarecendo()) {
      const n = await entenderNaNuvem(semChamado(text));
      if (n !== undefined && n !== 'fora') reply = n;
    }
    // "Remova a conta a pagar da academia": apaga a regra mensal e os próximos
    // meses. Antes da nuvem, que confundia com cadastrar contas.
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarExcluirConta(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // "Alongamento fiz, janta leve sim, academia sim…": frase longa que a IA da
    // nuvem pegaria só num pedaço (a água). Antes dela, vê se cita várias atividades.
    // "Qual a diferença entre título e descrição?": explica com o exemplo do app
    if (reply === undefined && typeof text !== 'function' && PCF.lerDuvidaTituloDescricao(semChamado(text))) reply = EXPLICA_TITULO_DESCRICAO;
    // "Renomeia o compromisso X de sexta para Y": antes da nuvem, que mandava
    // pra renomear a ATIVIDADE da biblioteca (o Ritual ficava com o nome antigo)
    if (reply === undefined && typeof text !== 'function') {
      const r = PCF.lerRenomearTarefa(semChamado(text));
      if (r) { await cmdEditarNome(r.nome, r.novo, r.tipo, r.temDia ? semChamado(text) : ''); reply = null; }
    }
    // "Transforma a tarefa X em compromisso das 14h às 16h": antes da nuvem
    if (reply === undefined && typeof text !== 'function') {
      const c = PCF.lerConverterTipo(semChamado(text));
      if (c) reply = await converterTipo(c, semChamado(text));
    }
    // "Não tô conseguindo lembrar de marcar as coisas": orienta e oferece ajuda
    if (reply === undefined && typeof text !== 'function' && PCF.lerPedidoLembrar(semChamado(text))) reply = ajudaLembrar();
    // "Como coloco um texto pra ler enquanto gravo?": o teleprompter do gravador
    if (reply === undefined && typeof text !== 'function' && LER_GRAVANDO_RE.test(semAcento(semChamado(text)))) reply = EXPLICA_LER_GRAVANDO;
    // Ajustes ("me chama de Tom", "silencia as notificações", "sugestão: ..."): antes da nuvem
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarAjustes(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // Agenda Online e Rifas do dono ("a Maria faltou", "o João pagou o 15"): antes da nuvem
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarNegocio(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // "Acrescenta tríceps testa na polia", "falta um exercício na academia hoje":
    // é o treino de hoje, não desafio (Élton, 18/11). Vem antes dos Desafios.
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarAcrescentarExercicio(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // Desafios ("bebi 500 ml no desafio da água"): antes da nuvem
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarDesafios(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // Permuta da Mentoria ("a Larissa fez a massagem"): antes da nuvem
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarPermuta(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // Gasto e ganho ("gastei 47 no perfume pro negócio, reinvestimento"): antes da nuvem
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarFinancas(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // Fontes de renda ("cria a fonte de renda X", "adiciona a cliente Alê na Agência"): antes da nuvem
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarRenda(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // Kanban das tarefas do dia ("põe X no kanban da casa", "terminei X"): antes da nuvem
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarKanban(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // Ideal, os 6 pilares ("marca ler no meu ideal"): antes da nuvem
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarIdeal(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // Desempenho/objetivos ("como tá meu desempenho esse mês?"): antes da nuvem
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarDesempenho(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // Configurar o app ("muda a cor da atividade X pra azul"): antes da nuvem
    if (reply === undefined && typeof text !== 'function') {
      const r = await tentarConfig(semChamado(text));
      if (r !== undefined) reply = r;
    }
    // "Quais falhas anotei nos últimos 7 dias?": lista as notas do período, dia a dia
    if (reply === undefined && typeof text !== 'function') {
      const per = PR.lerNotasPeriodo(semChamado(text));
      if (per) reply = await ritualNotasPeriodo(per);
    }
    if (reply === undefined && typeof text !== 'function') {
      const r = await ritualVarias(PR.semPedido(semChamado(text)));
      if (r !== undefined) reply = r;
    }
    if (reply === undefined && typeof text !== 'function' && pareceFalaLivre(semChamado(text))) {
      const n = await entenderNaNuvem(semChamado(text));
      if (n !== undefined && n !== 'fora') reply = n;
    }
    if (reply === undefined) reply = typeof text === 'function' ? await text() : await routeCommand(await corrigirSeguras(semChamado(text)));
    if (reply) addMessage(reply, 'bot');
  } catch (err) {
    addMessage(t('pet.error.general'), 'bot');
    console.error('[pet]', err);
  } finally {
    parar();
    setPetState('idle');
  }
}

// Confirmação solta ("isso aí", "show", "agora sim", "valeu"): resposta curta
const ACK_RE = /^(?:(?:isso(?: ai| mesmo| ae)?|perfeito|show(?: de bola)?|beleza|blz|top|massa|otimo|boa|fechou|fechado|certo|certinho|exato|exatamente|ok|okay|okey|tranquilo|valeu|vlw|obrigad[oa]|brigad[oa]|obg|muito bom|ficou (?:bom|otimo|show|perfeito|top|certo|massa)|agora (?:sim|foi|ficou(?: bom)?|deu)|deu certo|funcionou|ta (?:bom|certo|otimo|perfeito|show)|(?:pet|falcon|entao|demais|mesmo|cara|mano|ein|hein))[\s,!.]*)+$/;
function respostaConfirmacao(text) {
  const t = semAcento(String(text || '').toLowerCase()).replace(/[!?.,;:…]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || !ACK_RE.test(t) || /^(pet|falcon)$/.test(t)) return undefined;
  if (/obrigad|brigad|valeu|vlw|obg/.test(t)) return 'De nada! 💛 Qualquer coisa é só chamar.';
  const op = ['Fechou! 💪', 'Show! Qualquer coisa é só chamar 💛', 'Boa! 👊 Tô aqui se precisar.'];
  return op[Math.floor(Math.random() * op.length)];
}

// Bolha com 3 pontinhos no fim da conversa; sai sozinha quando outra mensagem
// é adicionada. Devolve a função que tira (pra garantir no fim).
function mostrarDigitando() {
  const box = document.getElementById('pet-messages');
  if (!box) return () => {};
  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot pet-digitando';
  div.setAttribute('aria-label', 'Falcon está digitando');
  div.innerHTML = '<span><i></i><i></i><i></i></span>';
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  const obs = new MutationObserver(ms => {
    if (ms.some(m => [...m.addedNodes].some(n => n !== div))) parar();
  });
  const parar = () => { obs.disconnect(); div.remove(); };
  obs.observe(box, { childList: true });
  return parar;
}

// Texto pra ler enquanto grava o vídeo do desafio (js/desafios-prova.js)
const LER_GRAVANDO_RE = /\bteleprompter\b|\b(texto|roteiro|script)\b.*\b(ler|leitura|aparec\w*)\b.*\bgrav|\b(ler|leio)\b.*\b(enquanto|durante|na hora (de|que))\b.*\bgrav/;
const EXPLICA_LER_GRAVANDO = 'Dá sim 🎥 Na tela de gravar o vídeo do desafio, toca em <strong>📝 Roteiro</strong>, cola ou escreve o teu roteiro e toca em <strong>Usar roteiro</strong>. Ele aparece no alto da tela, perto da câmera, e vai subindo sozinho enquanto tu grava (🐢 e 🐇 mudam a velocidade, e dá pra arrastar com o dedo). O roteiro não entra no vídeo e fica guardado pra próxima vez.';

// Por voz a pessoa chama o pet pelo nome ("Falcon, qual meu próximo
// compromisso"), e o ditado nem sempre põe a vírgula. O nome na frente
// quebrava os regex ancorados no início (^marcar, ^editar...) e virava parte
// do título da tarefa. Sai daqui antes de rotear; sozinho ("oi Falcon") fica.
function semChamado(text) {
  const t = String(text || '').trim();
  const resto = t.replace(/^(?:(?:ei|oi|ok|ô|olá|e aí|fala)[\s,]+)?(?:falcon|pet)\b[\s,.:;!?-]*/i, '').trim();
  return resto || t;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 7: ROTEADOR DE COMANDOS
// ═══════════════════════════════════════════════════════════════

// Verbos que indicam intenção de registrar algo (PT + EN)
const REGISTER_TRIGGERS = /^(marca[rh]?|agenda[rh]?|registra[rh]?|schedule|register)\b/i;

// Título e descrição ditados em rótulo ficam guardados aqui até o registro
// acontecer — o fluxo passa por perguntas ("é atividade ou compromisso?") e
// perderia os campos no caminho.
let ditado = { titulo: null, descricao: null, lembrete: false, recorrencia: null };

async function routeCommand(text) {
  // Texto original preservado: "com lembrete" pode vir depois da descrição, e aí
  // o extrairCampos reescreve `text` e o perde. A detecção do lembrete usa este.
  const textoBruto = String(text || '');
  // "…Título lazer. Descrição aniversário" — os rótulos saem do comando pra
  // não virarem parte do nome, e voltam na hora de gravar.
  const campos = extrairCampos(text);

  // COMANDO NOVO ZERA O DITADO. Sem isto os campos do comando anterior
  // sobreviviam numa variável de módulo e vazavam pro seguinte: um "agendar
  // compromisso" simples herdava o "descrição aniversário" de um teste feito
  // minutos antes. Só uma conversa EM ANDAMENTO (o pet perguntando a hora,
  // por exemplo) preserva o que já foi dito.
  // COMANDO NOVO INTERROMPE A CONVERSA EM ANDAMENTO. Sem isto, uma pergunta
  // pendente ("qual horário?") engolia a próxima frase como resposta — mesmo
  // sendo um comando completo. Foi o que fez "Agendar compromisso sábado às
  // 8:00 título academia" virar a resposta de outra pergunta, perdendo data,
  // hora e título no caminho.
  const pareceComandoNovo = REGISTER_TRIGGERS.test(String(text).trim());
  if (pareceComandoNovo && convState) convState = null;

  const continuandoConversa = !!convState;
  if (!continuandoConversa) ditado = { titulo: null, descricao: null, lembrete: false, recorrencia: null };

  // Num comando de EDIÇÃO ("editar descrição do compromisso X para Y") a palavra
  // "descrição" é o NOME do campo a mudar, não um valor. Sem esta guarda, o
  // extrairCampos engolia "descrição do compromisso X para Y" e sobrava só
  // "Editar" — o parser de edição nunca via o comando inteiro.
  // Idem "muda o nome do grupo X para Y" (a lista em si, BLOCO 8.6).
  const ehEdicao = /^(editar?|reagend[ae]r?|reschedule|mover?)\b/i.test(String(text).trim()) || !!PL.detectarEstrutura(text);

  if (!ehEdicao && (campos.titulo || campos.descricao)) {
    ditado = {
      titulo: campos.titulo || (continuandoConversa ? ditado.titulo : null),
      descricao: campos.descricao || (continuandoConversa ? ditado.descricao : null),
      lembrete: continuandoConversa ? ditado.lembrete : false,
      recorrencia: continuandoConversa ? ditado.recorrencia : null,
    };
    text = campos.comando;
  }
  const tl = text.toLowerCase();

  // ── Continua conversa em andamento ──
  if (convState?.type === 'waiting_name') {
    const name = ditado.titulo || text;
    // Data e hora podem vir NA RESPOSTA, não só no comando original: quem
    // responde "academia sábado às 8" está dizendo as três coisas de uma vez.
    const date = extractDate(text) || convState.date || new Date();
    const time = extractTime(text) || convState.time || '';
    convState = null;
    return askType(name, date, time);
  }

  if (convState?.type === 'waiting_type') {
    const { name, date, time } = convState;
    const d = date || new Date();
    if (/^(ativ|já fiz|feito|conclu|sim.*ativ|activity|done|already)/i.test(tl) || /atividade|activity/i.test(tl)) {
      convState = null;
      showRegistroPreview(name, true, d, time || '');
      return null;
    }
    if (/^(comp|vou|vou fazer|não fiz|pendente|sim.*comp|commitment|will do|todo)/i.test(tl) || /compromisso|commitment/i.test(tl)) {
      if (!time) {
        convState = { type: 'waiting_time', name, date: d };
        return t('pet.ask.time');
      }
      convState = null;
      showRegistroPreview(name, false, d, time);
      return null;
    }
    return t('pet.ask.type');
  }

  // Faltou o horário pra virar compromisso: "das 14h às 16h"
  if (convState?.type === 'conv_hora') {
    const { ini, fim } = PCF.faixaHorario(' ' + text);
    const { c, match } = convState;
    convState = null;
    if (ini) return converterTipo({ ...c, ini, fim }, '', match);
    if (/^(n[aã]o|deixa|esquece|cancela)\b/i.test(text.trim())) return 'Beleza, deixei como estava.';
  }
  { const c = PCF.lerConverterTipo(text); if (c) return converterTipo(c, text); }
  // Faltou dizer quanto fez no desafio: "300", "meio litro"
  if (convState?.type === 'desafio_qtd') {
    const { id } = convState;
    convState = null;
    const q = PDF.lerQuantidade(text);
    if (q) {
      const c = await _carregarDesafios().catch(() => null);
      const d = c?.desafios.find(x => x.id === id);
      if (d) return desafioCheckin(d, { qtd: q, metaToda: false }, c);
    } else if (/\b(bati|cumpri|complet\w*|tudo|meta)\b/i.test(text)) {
      const c = await _carregarDesafios().catch(() => null);
      const d = c?.desafios.find(x => x.id === id);
      if (d) return desafioCheckin(d, { qtd: null, metaToda: true }, c);
    }
  }
  // Faltou dizer quantas vezes pra acompanhar a constância de um item do Ideal
  if (convState?.type === 'ideal_vezes') {
    const { txt } = convState;
    convState = null;
    const v = PI.lerIdeal(`${text} ideal`);
    if (v?.vezes) return desempenhoObjetivo({ tipo: 'criar', nome: txt, vezes: v.vezes, periodo: v.periodo === 'mês' ? 'mes' : 'semana', vezesDia: 1 });
  }

  if (convState?.type === 'waiting_time') {
    const { name, date } = convState;
    const time = extractTime(text);
    if (!time) return t('pet.ask.time.invalid');
    convState = null;
    showRegistroPreview(name, false, date, time);
    return null;
  }

  // ── Lembrete visual (🔔 sininho / ponto vermelho na Home): liga/desliga numa
  // atividade que JÁ existe. Vem ANTES das consultas e do register: "marcar
  // lembrete..." bateria no register e "...na tarefa X" na lista de tarefas. ──
  const _lembTail = '(?:o\\s+|um\\s+)?lembrete\\s+(?:(?:n[oa]|d[oa]|à|ao|em|pra|para)\\s+)?(?:o\\s+|a\\s+)?(?:(compromisso|tarefa|atividade|commitment|task)\\s+)?(.+)';
  const mLembOn = text.match(new RegExp('^(?:adicion\\w*|marca\\w*|ativa\\w*|coloca\\w*|liga\\w*|bota\\w*|p[oô]e|habilita\\w*)\\s+' + _lembTail, 'i'));
  if (mLembOn) { await cmdEditarLembrete(mLembOn[2].trim().replace(/[.,;:!?]+$/, ''), mLembOn[1] ? mLembOn[1].toLowerCase() : null, true); return null; }

  const mLembOff = text.match(new RegExp('^(?:tira\\w*|retira\\w*|remov\\w*|desativa\\w*|desliga\\w*|apaga\\w*|cancela\\w*|desmarca\\w*)\\s+' + _lembTail, 'i'));
  if (mLembOff) { await cmdEditarLembrete(mLembOff[2].trim().replace(/[.,;:!?]+$/, ''), mLembOff[1] ? mLembOff[1].toLowerCase() : null, false); return null; }

  // ── Editar SÓ a repetição de uma atividade que já existe ──
  // "repetir tarefa academia toda semana" / "editar repetição do compromisso X para todo mês"
  const mRep = text.match(/^(?:repetir|repete|editar?\s+(?:a\s+)?(?:repeti[çc][ãa]o|recorr[êe]ncia))\s+(.+)/i);
  if (mRep) {
    const recFrag = parseRecorrencia(mRep[1]);
    if (!recFrag) { addMessage('Não entendi a repetição. Ex.: <em>"repetir tarefa Academia toda semana"</em>.', 'bot'); return null; }
    let resto = mRep[1].replace(/\bpara\b/gi, ' ').replace(RECUR_STRIP, ' ');
    let tipoR = null;
    const mt = resto.match(/\b(compromisso|tarefa|atividade|commitment|task)\b/i);
    if (mt) { tipoR = mt[1].toLowerCase(); resto = resto.replace(mt[0], ' '); }
    const nomeR = resto.replace(/\bd[oa]s?\b/gi, ' ').replace(/\s+/g, ' ').trim();
    if (!nomeR) { addMessage('Qual atividade? Ex.: <em>"repetir tarefa Academia toda semana"</em>.', 'bot'); return null; }
    await cmdEditarRepeticao(nomeR, tipoR, recFrag);
    return null;
  }

  // ── Caixa de Ferramentas (listas): check, adicionar, editar, apagar, criar.
  // Antes das consultas e do registro: "marca arroz como feito" bateria no
  // ^marca do registro e viraria um agendamento. ──
  // ── Cartão do dia: abre o cartão (o botão Compartilhar fica nele) ──
  // ── Contas a pagar em lote ("…: Internet - dia 02, Seguro - dia 05") ──
  const rApagaConta = await tentarExcluirConta(text);
  if (rApagaConta !== undefined) return rApagaConta;
  const rContas = await tentarContasLote(text);
  if (rContas !== undefined) return rContas;

  // "espelha a foto do cartão", "inverte o falcão pro outro lado": vira a foto de hoje
  if (/\b(espelh\w*|invert\w*|vir[ae]r?)\b/i.test(text) && /\b(cart(?:ao|ão)|fundo|falc(?:ao|ão))\b/i.test(text) && !/\b(lista|ordem|tarefa|atividade)\b/i.test(text)) {
    const m = await import('./cartoes-dia.js?v=20261021a').catch(() => null);
    if (m) {
      const f = m.fundoDoDia();
      if (!f?.src) return 'Esse fundo não é foto, então não tem como espelhar 😉 Troca o fundo (<em>"troca o fundo do cartão"</em>) e me pede de novo.';
      const ligado = m.alternarEspelho(f);
      m.abrirCartaoDoDia();
      return ligado ? `↔️ Espelhei a foto <strong>${_esc(f.nome)}</strong>. Pra voltar, é só pedir de novo ou tocar em <strong>⋯</strong> › Espelhar foto.`
        : `↔️ A foto <strong>${_esc(f.nome)}</strong> voltou pro lado original.`;
    }
  }
  // "troca o fundo do cartão", "fundo do cartão com a lua": muda o fundo e abre
  if (/\bfundo\b/i.test(text) && /\bcart(?:ao|ão)\b/i.test(text)) {
    const m = await import('./cartoes-dia.js?v=20261021a').catch(() => null);
    if (m) {
      const pedido = m.acharFundo(text);
      const f = pedido ? m.escolherFundo(pedido.id) : m.proximoFundo();
      m.abrirCartaoDoDia();
      return `Troquei o fundo do cartão pra <strong>${_esc(f.nome)}</strong> 🖼️ No cartão, as setas ‹ › trocam e o botão <strong>⋯</strong> do meio mostra todas as fotos, deixa transparente ou importa uma imagem tua.`;
    }
  }
  // "outro cartão", "já postei esse princípio": cada dia tem a sua mensagem
  if (/\b(outr[oa]|troc\w*|mud\w*)\b.*\b(cart(?:ao|ão)|princ[ií]pio|pensamento)\b/i.test(text) && !/\bfundo\b/i.test(text)) {
    return 'Cada dia tem a sua mensagem 🃏 Amanhã chega outra, e as que tu já viu não voltam até passar por todas. O que dá pra trocar é o <strong>fundo</strong>: <em>"troca o fundo do cartão"</em>.';
  }
  // "cartão do dia" junto: "Cartão Nubank - dia 12" é conta, não o cartão
  if (/\bcart(?:ao|ão|oes|ões)\s+(?:do|de)\s+(?:dia|hoje)\b|princ[ií]pio (?:do dia|de hoje)/i.test(text)) {
    import('./cartoes-dia.js?v=20261021a').then(m => m.abrirCartaoDoDia()).catch(() => {});
    return /compartilh|manda|envia|posta|status|insta/i.test(text)
      ? 'Abri teu cartão do dia 🃏 Toca em <strong>📤 Compartilhar</strong> pra mandar no WhatsApp, Instagram ou onde quiser.'
      : 'Aqui teu cartão do dia 🃏';
  }

  // Drive automático das provas: conectar, desconectar, ver se está ligado
  if (/\b(?:desconect|deslig|tir)\w*\s+(?:o\s+)?(?:meu\s+)?(?:google\s+)?drive\b/i.test(text)) return driveDoPet('desconectar');
  if (/\b(?:conect|lig|ativ)\w*\s+(?:o\s+)?(?:meu\s+)?(?:google\s+)?drive\b|\b(?:guard|salv)\w*\s+(?:sempre\s+)?(?:sozinho|autom[aá]tico|automaticamente)\b.*\bdrive\b|\bdrive\b.*\b(?:sozinho|autom[aá]tico|automaticamente)\b/i.test(text)) return driveDoPet('conectar');
  if (/\b(?:meu\s+)?drive\b.*\b(?:conectado|ligado|funcionando)\b|\bt[aá]\s+(?:conectado|ligado)\b.*\bdrive\b/i.test(text)) return driveDoPet('status');
  // Guardar os vídeos das provas no Drive antes de sumirem (7 dias)
  if (/\b(?:guard|salv)\w*\s+(?:os\s+)?(?:meus\s+)?v[ií]deos?\b.*\b(?:prova|desafio|drive)|\b(?:guard|salv)\w*\s+(?:os\s+)?(?:meus\s+)?v[ií]deos?\s+(?:no|na)\s+(?:drive|nuvem)/i.test(text)) return guardarVideosProvas();
  // Golpe: "isso é golpe?", "me pediram pix no privado", "como evitar golpe na rifa"
  if (/\bgolpe|\bgolpista|\b(?:me |t[aá] me )?pedi(?:u|ram|ndo) (?:um )?(?:pix|dinheiro|c[oó]digo)\b|\b[eé] (?:seguro|confi[aá]vel) (?:pagar|fazer o pix)/i.test(text)) return dicasGolpe(text);
  // Caderno de estudo do Pet (só admin): como o Pet foi em cada versão
  if (/\bcaderno (?:de estudos? )?do pet\b|\bcomo (?:o pet|tu|voc[eê]) (?:t[aá]|est[aá]) (?:aprendendo|evoluindo)\b/i.test(text)) return cadernoDoPet();

  // ── Ritual: água, acordei/dormi, nota de qualquer dia, excluir tarefa,
  // feito em outro dia, "o que tenho sexta?" (BLOCO 8.11) ──
  // ── Desempenho, reflexão da semana e objetivos (BLOCO 8.14) ──
  if (PCF.lerPedidoLembrar(text)) return ajudaLembrar();

  const rPerm = await tentarPermuta(text);
  if (rPerm !== undefined) return rPerm;

  const rFin = await tentarFinancas(text);
  if (rFin !== undefined) return rFin;

  const rRenda = await tentarRenda(text);
  if (rRenda !== undefined) return rRenda;

  const rKanban = await tentarKanban(text);
  if (rKanban !== undefined) return rKanban;

  const rIdeal = await tentarIdeal(text);
  if (rIdeal !== undefined) return rIdeal;

  // Atendimentos e rifas do dono (BLOCO 8.18)
  const rNeg = await tentarNegocio(text);
  if (rNeg !== undefined) return rNeg;

  const rAddEx = await tentarAcrescentarExercicio(text);
  if (rAddEx !== undefined) return rAddEx;

  // Desafios antes do Ritual: "bebi 500 ml no desafio da água" não é a água do dia
  const rDesafio = await tentarDesafios(text);
  if (rDesafio !== undefined) return rDesafio;

  // A lista em si ("exclui o grupo Faculdade") antes do Ritual, que leria
  // "Faculdade" como a atividade de hoje
  if (PL.detectarEstrutura(text)) { const r = await tentarLista(text); if (r !== undefined) return r; }

  const rDes = await tentarDesempenho(text);
  if (rDes !== undefined) return rDes;

  // ── Ajustes: perfil, idioma, som, exportar, sugestão (BLOCO 8.19) ──
  const rAjuste = await tentarAjustes(text);
  if (rAjuste !== undefined) return rAjuste;

  // ── Configurar o app: horário padrão, tema, abrir tela, atividades (BLOCO 8.13) ──
  const rConfig = await tentarConfig(text);
  if (rConfig !== undefined) return rConfig;

  const rRitual = await tentarRitual(text);
  if (rRitual !== undefined) return rRitual;

  const rLista = await tentarLista(text);
  if (rLista !== undefined) return rLista;

  // ── Preparo Físico: perfil de treino + peso/altura/sexo (com card) ──
  const rPreparo = await tentarPreparo(text);
  if (rPreparo !== undefined) return rPreparo;

  // ── Consultas (PT + EN) ──
  // "Próximo compromisso" vem antes da lista: ali a pessoa quer UM item (o
  // próximo com horário), não as tarefas do dia inteiro.
  if (/pr[oó]xim[oa]s?\s+(compromisso|tarefa|atividade|evento|coisa)|o que (vem|tenho|tem) (agora|depois(?! de amanh)|a seguir)|next (task|commitment|appointment)/i.test(tl)) return cmdProximo(tl);
  if (/dormi|sono|horas de sono|acordei|sleep|how.*sleep|woke.*up/i.test(tl))         return cmdSono();
  if (/sequência|sequencia|streak|seguidos|consecutiv|in.*row/i.test(tl))              return cmdSequencia();
  if (/hidrat|água|agua|beber|bebi|\bml\b|water|hydrat|drink/i.test(tl))               return cmdHidratacao();
  if (/tarefas?|to.?do|lista de hoje|o que tenho|tasks?|my tasks/i.test(tl) && !REGISTER_TRIGGERS.test(tl) &&
      !/^(editar?|reagend[ae]r?|reschedule|mover?)\b/i.test(tl)) return cmdTarefas(tl);   // "editar nome da tarefa X" é edição
  if (/^\s*(notifica\S*|notifica[çc][õo]es|notification|notif|push|pop.?up|vibra\S*)[\s!?.…]*$/i.test(tl) ||
      /\binstalar\b|\binstalo\b|instala[çc][aã]o|adicionar (à |a |ao )?(tela|in[ií]cio)|tela inicial|como (instalar|instalo)|(notifica\S*|aviso)\s+(n[ãa]o|nao)\s+(chega|aparece|funciona|vem|toca|soa|vibra)|(n[ãa]o|nao)\s+(recebo|chega|aparece|vem|toca|soa|vibra)\s+(notifica|aviso|lembrete)|ativar\s+(notifica\S*|pop.?up|vibra)|habilitar\s+notifica|pop.?up/i.test(tl))
    return cmdNotificacoesAjuda();
  if (/ajuda|help|comando|o que (você|vc) (faz|sabe)|what can you/i.test(tl))          return cmdAjuda();


  // ── Intenção de registrar ──
  if (REGISTER_TRIGGERS.test(tl)) {
    // "com lembrete" liga o sininho já na criação; sem falar nada, não liga.
    ditado.lembrete = /\bcom\s+(?:um\s+)?(?:lembrete|sininho|sino)\b/i.test(textoBruto);
    ditado._texto = textoBruto;
    // Se "com lembrete" grudou na descrição, tira de lá (é comando, não detalhe).
    if (ditado.lembrete && ditado.descricao)
      ditado.descricao = ditado.descricao.replace(/\s*\bcom\s+(?:um\s+)?(?:lembrete|sininho|sino)\b/i, '').trim() || null;
    const targetDate    = extractDate(text);
    // Recorrência NÃO é interpretada por voz/texto na CRIAÇÃO — a pessoa escolhe
    // nos chips do card (🔁 Repetir). Voz/texto de repetição só vale na EDIÇÃO
    // ("repetir tarefa X toda semana"), tratada lá em cima.
    ditado.recorrencia = null;
    const tipoExplicito = /\bcompromisso\b|commitment/i.test(tl)             ? 'compromisso'
                        : /\batividade\b|\btarefa\b|activity|task/i.test(tl)  ? 'atividade'
                        : null;
    const taskTime = extractTime(text);
    // Título ditado vence o extraído da frase: ele foi declarado, não inferido.
    const nameRaw  = ditado.titulo || extractTaskName(text);

    if (!nameRaw) {
      convState = { type: 'waiting_name', date: targetDate, time: taskTime };
      return t('pet.ask.name');
    }
    if (tipoExplicito === 'compromisso') {
      if (!taskTime) {
        convState = { type: 'waiting_time', name: nameRaw, date: targetDate };
        return t('pet.ask.time');
      }
      showRegistroPreview(nameRaw, false, targetDate, taskTime);
      return null;
    }
    if (tipoExplicito === 'atividade') { showRegistroPreview(nameRaw, true, targetDate, taskTime); return null; }
    return askType(nameRaw, targetDate, taskTime);
  }

  // ── Editar nome / horário / reagendar (tipo obrigatório: compromisso | tarefa) ──
  const mNome = text.match(/^editar?\s+nome\s+(?:d[oa]s?\s+)?(compromisso|tarefa|atividade|commitment|task)\s+(.+?)\s+para\s+(.+)/i);
  if (mNome) { await cmdEditarNome(mNome[2].trim(), mNome[3].trim().replace(/[.,;:!?]+$/, ''), mNome[1].toLowerCase()); return null; }

  const mHora = text.match(/^editar?\s+(?:hor[aá]rio|hora|time)\s+(?:d[oa]s?\s+)?(compromisso|tarefa|atividade|commitment|task)\s+(.+?)\s+para\s+(.+)/i);
  if (mHora) { await cmdEditarHorario(mHora[2].trim(), mHora[3].trim().replace(/[.,;:!?]+$/, ''), mHora[1].toLowerCase()); return null; }

  const mDesc = text.match(/^editar?\s+(?:descri[çc][ãa]o|nota|detalhe)\s+(?:d[oa]s?\s+)?(compromisso|tarefa|atividade|commitment|task)\s+(.+?)\s+para\s+(.+)/i);
  if (mDesc) { await cmdEditarDescricao(mDesc[2].trim(), mDesc[3].trim().replace(/[.,;:!?]+$/, ''), mDesc[1].toLowerCase()); return null; }

  const mResched = text.match(/^(?:reagend[ae]r?|reschedule|mover?)\s+(compromisso|tarefa|atividade|commitment|task)\s+(.+?)\s+para\s+(.+)/i);
  if (mResched) { await cmdReatgendar(mResched[2].trim(), mResched[3].trim().replace(/[.,;:!?]+$/, ''), mResched[1].toLowerCase()); return null; }

  // Editar genérico: "editar compromisso X para Y" → detecta horário vs nome automaticamente
  const mEdit = text.match(/^editar?\s+(compromisso|tarefa|atividade|commitment|task)\s+(.+?)\s+para\s+(.+)/i);
  if (mEdit) {
    const tipo = mEdit[1].toLowerCase(), hint = mEdit[2].trim(), afterPara = mEdit[3].trim().replace(/[.,;:!?]+$/, '');
    const hasTime = !!extractTime(afterPara);
    const hasDate = /\b(hoje|aman[hã]|segunda|ter[çc][aã]|quarta|quinta|sexta|s[aá]bado|domingo|mon|tue|wed|thu|fri|sat|sun|tomorrow|today|\d{1,2}\/\d{1,2})\b/i.test(afterPara);
    if (hasDate && !hasTime) { await cmdReatgendar(hint, afterPara, tipo); return null; }
    if (hasTime) { await cmdEditarHorario(hint, afterPara, tipo); return null; }
    await cmdEditarNome(hint, afterPara, tipo); return null;
  }

  // Nenhum regex entendeu: tenta de novo com a digitação corrigida ("perfip"
  // → "perfil"). Só aqui no fim, pra nunca mexer numa frase que já funcionava
  // ("adiciona sabão" não vira "sábado").
  const rCorrigido = await tentarCorrigido(text);
  if (rCorrigido !== undefined) return rCorrigido;

  // Pergunta pro classificador de intenção (BLOCO 7.5)
  return entenderComIA(text);
}

let _corrigindo = false, _conhecidas = null;
async function corretor(text, soSeguras) {
  if (!String(getLang()).startsWith('pt')) return null;
  try {
    const [{ corrigirTexto }, { default: modelo }] = await Promise.all([
      import('./pet-corretor.js?v=20261007a'),
      import('./pet-ia/pet-intencoes-modelo.js?v=20261003a'),
    ]);
    _conhecidas ||= new Set(modelo.vocab.filter(v => v.startsWith('w:')).map(v => v.slice(2)));
    const r = corrigirTexto(text, _conhecidas, soSeguras);
    return r.trocas.length ? r : null;
  } catch { return null; }
}

// Antes de rotear: só as palavras "seguras" (lista, compromisso, apaga…)
async function corrigirSeguras(text) {
  if (typeof text !== 'string') return text;
  const r = await corretor(text, true);
  if (!r) return text;
  return r.texto;
}

async function tentarCorrigido(text) {
  if (_corrigindo) return undefined;
  const r = await corretor(text, false);
  if (!r) return undefined;
  _corrigindo = true;
  try { return await routeCommand(r.texto); } finally { _corrigindo = false; }
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 7.5: CLASSIFICADOR DE INTENÇÃO — IA própria, roda no navegador
// Modelo treinado em ia/pet-intencoes/ (TF-IDF + regressão logística).
// Só entra quando o regex acima não entendeu, então não muda nada do que já
// funcionava. Confiança alta executa; baixa pergunta "você quis dizer?".
// ═══════════════════════════════════════════════════════════════

let _classificar = null;
async function classificador() {
  if (!_classificar) {
    const [{ carregarModelo }, { default: modelo }] = await Promise.all([
      import('./pet-ia/pet-intencao.js?v=20261003a'),
      import('./pet-ia/pet-intencoes-modelo.js?v=20261003a'),
    ]);
    _classificar = carregarModelo(modelo);
  }
  return _classificar;
}

const INTENCAO_ROTULO = {
  agendar: '📅 Agendar ou registrar', editar_nome: '✏️ Mudar o nome',
  editar_horario: '🕐 Mudar o horário', editar_descricao: '📝 Mudar a descrição',
  reagendar: '📆 Mudar o dia', lembrete_ligar: '🔔 Ligar lembrete',
  lembrete_desligar: '🔕 Tirar lembrete', repetir: '🔁 Repetir',
  consultar_sono: '😴 Ver meu sono', consultar_sequencia: '🔥 Ver minha constância',
  consultar_agua: '💧 Ver minha água', consultar_tarefas: '📋 Ver minhas tarefas',
  ajuda_notificacoes: '📱 Notificações e instalar', ajuda: '❓ O que você faz',
  saudacao: '👋 Só dizendo oi',
};

// Edições precisam do nome exato da atividade; o classificador sabe O QUE a
// pessoa quer, mas ainda não separa o nome com segurança. Então ensina a frase.
const INTENCAO_EXEMPLO = {
  editar_nome: 'editar nome da tarefa Academia para Musculação',
  editar_horario: 'editar horário do compromisso Dentista para 15h',
  editar_descricao: 'editar descrição do compromisso Dentista para levar exames',
  reagendar: 'reagendar compromisso Dentista para sexta',
  repetir: 'repetir tarefa Academia toda semana',
  lembrete_ligar: 'adicionar lembrete na tarefa Academia',
  lembrete_desligar: 'tirar lembrete da tarefa Academia',
};

async function entenderComIA(text) {
  // Modelo treinado em português; nos outros idiomas segue a resposta padrão
  if (!String(getLang()).startsWith('pt')) return t('pet.unknown');
  // Com a nuvem ligada, ela vem ANTES do classificador: entende frase falada
  // bem melhor ("tô sem carro, não vou fazer Uber…"). O classificador fica pra
  // quando a nuvem não responde (offline, cota do dia) e pro papo curto ("oi").
  const n = await entenderNaNuvem(text);
  if (n !== undefined && n !== 'fora') return n;
  const nuvemDisseFora = n === 'fora';
  let r;
  try {
    r = (await classificador())(text);
  } catch (err) {
    console.warn('[pet-ia] classificador indisponível', err);
    return nuvemDisseFora ? FORA_DO_APP : t('pet.unknown');
  }
  if (r.entendeu && (!nuvemDisseFora || ['saudacao', 'ajuda', 'ajuda_notificacoes'].includes(r.intencao))) {
    return executarIntencao(r.intencao, text);
  }
  if (nuvemDisseFora) return FORA_DO_APP;
  if (!r.palavrasConhecidas) { anotarNoDiario(text, 'nao_entendi'); return t('pet.unknown'); }
  if (r.intencao === 'fora') return FORA_DO_APP;

  const opcoes = [r, ...r.alternativas].filter(o => o.intencao !== 'fora' && o.confianca >= 0.1).slice(0, 3);
  if (!opcoes.length) { anotarNoDiario(text, 'nao_entendi'); return t('pet.unknown'); }
  addChoices('🤔 Não tenho certeza. Você quis dizer...', [
    ...opcoes.map(o => ({ label: INTENCAO_ROTULO[o.intencao], action: () => executarIntencao(o.intencao, text) })),
    { label: '❌ Nenhuma', action: () => { anotarNoDiario(text, 'nenhuma'); return t('pet.unknown'); } },
  ]);
  return null;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 7.6: IA DE LINGUAGEM NA NUVEM (Cloudflare) — só quando nada entendeu
// A IA devolve a ação em JSON; o pet-nuvem.js transforma numa frase que o
// roteador já conhece, então a execução continua com os mesmos cards.
// Sem nuvem (offline, cota do dia acabou), devolve undefined e segue o normal.
// ═══════════════════════════════════════════════════════════════
// O Pet só fala do app: assunto de fora sempre recebe esta resposta fixa
// (o texto livre da IA nunca aparece nesse caso, nem se a pessoa insistir).
const FORA_DO_APP = 'Desculpe, não posso ajudar com assuntos não relacionados ao app. Digite <strong>ajuda</strong> pra ver o que eu faço.';
let _naNuvem = false, _ultimaNuvem = null;
const pareceFalaLivre = (text) => PN.nuvemLigada() && String(text).trim().split(/\s+/).length >= 7 &&
  !CMD_RE.test(String(text).trim()) && !REGISTER_TRIGGERS.test(String(text).trim()) &&
  !PCT.lerLoteDeContas(text) &&   // lista de contas: o roteador já entende inteira
  !PL.detectarEstrutura(text) &&   // limpar/renomear/apagar lista, criar grupo
  !PR.lerConsultaAgenda(text) &&   // "lista as atividades do ritual de hoje": agenda do dia, não a biblioteca
  !/\b(t[ií]tulo|d[ei]scri[çcs][ãa]o)\b/i.test(text);   // título/descrição ditados: o roteador separa os campos
// Esclarecer: a IA pode responder com uma PERGUNTA ("em que dia vence a conta
// de luz?"). As falas ficam guardadas por uns minutos e vão junto na próxima
// mensagem, pra IA juntar tudo num pedido só. No máximo 3 perguntas seguidas.
const ESCLARECER_MS = 5 * 60 * 1000;
let _esclarecer = null;   // { turnos: [{quem, texto}], em, rodadas }
const esclarecendo = () => !!_esclarecer && Date.now() - _esclarecer.em < ESCLARECER_MS;
const NAO_SEI_FAZER = 'Isso eu ainda não sei fazer 😕 Mas anotei teu pedido pra aprender e, quando estiver pronto, tu vai poder pedir pra mim.';

async function entenderNaNuvem(text) {
  if (_naNuvem || !PN.nuvemLigada()) return undefined;
  const historico = esclarecendo() ? _esclarecer.turnos : [];
  if (!historico.length) _esclarecer = null;
  // Mesma frase de novo em seguida (ex.: tentou antes do roteador): reaproveita
  let j = !historico.length && _ultimaNuvem && _ultimaNuvem.texto === text && Date.now() - _ultimaNuvem.em < 30000 ? _ultimaNuvem.j : null;
  if (!j) {
    j = await PN.perguntarNuvem({ texto: text, historico });
    _ultimaNuvem = j && !historico.length ? { texto: text, j, em: Date.now() } : null;
  }
  if (!j) return undefined;
  if (j.acao === 'perguntar') {
    const pergunta = String(j.resposta || '').replace(/\s+/g, ' ').trim().slice(0, 220);
    const rodadas = (historico.length ? _esclarecer.rodadas : 0) + 1;
    if (!pergunta || rodadas > 3) {
      _esclarecer = null;
      anotarNoDiario([...historico.filter(h => h.quem === 'pessoa').map(h => h.texto), text].join(' / '), 'nao_entendi');
      return t('pet.unknown');
    }
    _esclarecer = { turnos: [...historico, { quem: 'pessoa', texto: text }, { quem: 'pet', texto: pergunta }].slice(-6), em: Date.now(), rodadas };
    return _esc(pergunta);
  }
  // Qualquer outra resposta encerra o esclarecimento. O pedido completo é a
  // soma das falas da pessoa (vai pro diário se o app não souber fazer)
  const pedido = [...historico.filter(h => h.quem === 'pessoa').map(h => h.texto), text].join(' / ');
  _esclarecer = null;
  if (j.acao === 'nao_sei_fazer') { anotarNoDiario(pedido, 'nao_sei_fazer'); return NAO_SEI_FAZER; }
  if (j.acao === 'cancelar') return cmdCancelarNuvem(j, false, text);
  if (j.acao === 'reativar') return cmdCancelarNuvem(j, true, text);
  if (j.acao === 'remarcar') return cmdCancelarNuvem(j, false, text, true);
  // Conta que a pessoa não falou (o modelo às vezes copia os exemplos: Luz,
  // Água, Aluguel) não entra: só fica o nome que está na conversa
  if (j.acao === 'contas_pagar' && Array.isArray(j.itens)) {
    const falado = ` ${PCT.normNome(pedido)} `;
    j.itens = j.itens.filter(i => {
      const nome = PCT.normNome(String(i).split(/\s+[-–—:]\s*dia\b|\s+dia\s+\d/i)[0]);
      return nome && falado.includes(` ${nome} `);
    });
    if (!j.itens.length) return undefined;
  }
  const frase = PN.fraseDoApp(j);
  if (!frase) return 'fora';   // "conversa": quem chamou decide (oi/ajuda passam; o resto é fora do app)
  _naNuvem = true;
  try { return await routeCommand(frase); } finally { _naNuvem = false; }
}

// "Essa semana tô sem carro, não vou fazer Uber a partir das 16h": cancela as
// ocorrências (não apaga; fica riscado como na tela do Ritual), com card.
// "de terça a quinta", "até quinta", "sexta e sábado" também valem.
// reativar=true faz o contrário: "o carro ficou pronto, volta o Uber de sábado".
const PALAVRAS_GENERICAS = new Set('fazer trabalhar treinar atividade tarefa compromisso essa esta semana hoje amanha dia dias aplicativo app'.split(' '));
const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const DIA_RE = /\b(hoje|depois de amanha|amanha|dom(?:ingo)?|seg(?:unda)?|ter(?:ca)?|qua(?:rta)?|qui(?:nta)?|sex(?:ta)?|sab(?:ado)?)(?:-feira)?\b/g;
const DIA_IDX = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 };

// Datas citadas em "quando" (dias da semana = próxima ocorrência, hoje incluído)
function datasDoQuando(quando, hoje) {
  const out = [];
  for (const m of quando.matchAll(DIA_RE)) {
    const d = new Date(hoje);
    if (m[1] === 'amanha') d.setDate(d.getDate() + 1);
    else if (m[1] === 'depois de amanha') d.setDate(d.getDate() + 2);
    else if (m[1] !== 'hoje') d.setDate(d.getDate() + (DIA_IDX[m[1].slice(0, 3)] - hoje.getDay() + 7) % 7);
    out.push(d);
  }
  return out;
}
const rotData = (d) => `${DIAS_CURTOS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

// { ini, fim, dias: Set de 'AAAA-MM-DD' ou null, periodo }
function periodoDoQuando(quandoBruto) {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const quando = semAcento(quandoBruto || '');
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (/semana que vem|proxima semana/.test(quando)) {
    const ini = new Date(hoje); ini.setDate(hoje.getDate() + ((8 - hoje.getDay()) % 7 || 7));
    const fim = new Date(ini); fim.setDate(ini.getDate() + 6);
    return { ini, fim, dias: null, periodo: 'na semana que vem' };
  }
  const datas = datasDoQuando(quando, hoje);
  if (/\bate\b/.test(quando) && datas.length) {
    const fim = datas[datas.length - 1];
    const ini = datas.length > 1 ? datas[0] : hoje;
    if (fim >= ini) return { ini, fim, dias: null, periodo: `de ${rotData(ini)} até ${rotData(fim)}` };
  }
  if (datas.length === 2 && /\b(de|da|do)\b.*\b(a|ao)\b/.test(quando) && datas[1] >= datas[0]) {
    return { ini: datas[0], fim: datas[1], dias: null, periodo: `de ${rotData(datas[0])} a ${rotData(datas[1])}` };
  }
  if (datas.length) {
    const ord = [...datas].sort((x, y) => x - y);
    return { ini: ord[0], fim: ord[ord.length - 1], dias: new Set(ord.map(iso)),
      periodo: ord.length === 1 && ord[0].getTime() === hoje.getTime() ? 'hoje' : `em ${ord.map(rotData).join(', ')}` };
  }
  if (/semana/.test(quando)) {
    const fim = new Date(hoje); fim.setDate(hoje.getDate() + (7 - hoje.getDay()) % 7);
    return { ini: hoje, fim, dias: null, periodo: 'nesta semana' };
  }
  if (quando) {
    const d = extractDate(quando);
    if (d) { d.setHours(0, 0, 0, 0); return { ini: d, fim: d, dias: null, periodo: `em ${rotData(d)}` }; }
  }
  const fim = new Date(hoje); fim.setDate(hoje.getDate() + 6);
  return { ini: hoje, fim, dias: null, periodo: 'nos próximos 7 dias' };
}

// Palavras da frase que não são nome de atividade (quando a IA não manda o título)
const NAO_E_NOME = new Set(('nao vou mais das dos ate partir depois antes por causa carro pra para com sem ' +
  'que ele ela meu minha essa esse esta este volta voltar cancela cancelar remove remover tira tirar ' +
  'domingo segunda terca quarta quinta sexta sabado feira amanha hoje semana proxima ' +
  'acabei sem querer excluindo excluir apaguei quero preciso crie criar recria recriar novamente de novo ' +
  'marque marca marcar como transferida transferido transfere transferir passa passar troca trocar muda mudar').split(' '));
// remarcar=true: "hoje não vou na academia, vou na sexta" → move do dia "quando" (hoje) pro dia "para"
async function cmdCancelarNuvem(j, reativar = false, texto = '', remarcar = false) {
  let novoDia = null, novaHora = '';
  if (remarcar) {
    novoDia = j.para && !/^\s*hoje\s*$/i.test(j.para) ? extractDate(semAcento(j.para)) : null;
    // A IA não mandou o dia novo ("troca a academia de hoje para sexta-feira"):
    // pega o último dia que vem depois de "pra/para/pro/na/no" na própria frase
    if (!novoDia && texto) {
      const achados = [...semAcento(texto).matchAll(/\b(?:pra|para|pro|na|no)\s+(?:a\s+|o\s+)?(depois de amanha|amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado|dia \d{1,2}|\d{1,2}\/\d{1,2})/g)];
      if (achados.length) novoDia = extractDate(achados[achados.length - 1][1]);
    }
    if (!novoDia) return 'Pra que dia tu quer passar? Ex.: <em>"hoje não vou na academia, vou na sexta"</em>.';
    novoDia.setHours(0, 0, 0, 0);
    novaHora = /^\d{1,2}:\d{2}$/.test(j.hora || '') ? j.hora.padStart(5, '0') : '';
    j = { ...j, quando: j.quando || 'hoje', hora: '' };
  }
  // A IA às vezes entende a ação mas esquece campos: completa pela frase
  if (!j.quando && texto) j = { ...j, quando: texto };
  if (!j.hora && texto && !remarcar) {
    const mh = semAcento(texto).match(/\b(?:a partir d[ae]s?|depois d[ae]s?|apos as|das)\s*(\d{1,2})(?:[:h](\d{2}))?\s*h?/);
    if (mh) j = { ...j, hora: `${mh[1].padStart(2, '0')}:${mh[2] || '00'}` };
  }
  let nome = String(j.titulo || '').trim();
  if (!nome && texto) nome = semAcento(texto).split(/[^a-z0-9]+/)
    .filter(w => w.length >= 3 && !/^\d/.test(w) && !NAO_E_NOME.has(w) && !['fazer', 'atividade', 'tarefa', 'dia', 'dias', 'app'].includes(w)).join(' ');
  if (!nome) return remarcar ? 'Qual atividade tu quer passar pra outro dia?' : reativar ? 'Qual atividade volta pra agenda? Ex.: <em>"volta o Uber de sábado"</em>.'
    : 'Qual atividade tu não vai fazer? Ex.: <em>"não vou na academia amanhã"</em>.';
  const { ini, fim, dias: soDias, periodo } = periodoDoQuando(j.quando);
  const mHora = String(j.hora || '').match(/^(\d{1,2}):(\d{2})/);
  const aPartir = mHora ? +mHora[1] * 60 + +mHora[2] : null;
  // Compara pelo começo da palavra: "trabalhar" acha "Trabalho"
  const radical = (w) => w.length >= 5 ? w.slice(0, 5) : w;
  const palavrasDe = (t, comGenericas) => semAcento(t).split(/[^a-z0-9]+/)
    .filter(w => w.length >= 3 && !/^\d/.test(w) && !NAO_E_NOME.has(w) && (comGenericas || !PALAVRAS_GENERICAS.has(w))).map(radical);
  const dias = await fetchDaysRange(ini, fim);
  const procurar = (palavras) => {
    let melhor = 0, achados = [];
    for (const dia of dias) {
      if (soDias && !soDias.has(dia.id)) continue;
      for (const tk of dia.tasks || []) {
        if (tk.done || !!tk.cancelled !== reativar) continue;
        if (aPartir != null && /^\d{1,2}:\d{2}/.test(tk.startTime || '')) {
          const [h, m] = tk.startTime.split(':').map(Number);
          if (h * 60 + m < aPartir) continue;
        }
        const alvo = semAcento(`${tk.title || ''} ${tk.desc || ''}`);
        const nota = palavras.filter(w => alvo.includes(w)).length;
        if (!nota) continue;
        if (nota > melhor) { melhor = nota; achados = []; }
        if (nota === melhor) achados.push({ dia: dia.id, tk });
      }
    }
    return achados;
  };
  // 1º o nome que a IA deu; se não achar, as palavras da frase toda (o Uber dele é a atividade "Trabalho")
  let achados = procurar(palavrasDe(nome, false).length ? palavrasDe(nome, false) : [semAcento(nome)]);
  if (!achados.length && texto) achados = procurar([...new Set([...palavrasDe(nome, true), ...palavrasDe(texto, true)])]);
  // Ainda nada: usa o horário como pista ("não vou fazer Uber das 16h" → o que começa às 16h nesses dias)
  if (!achados.length && aPartir != null) {
    const porTitulo = new Map();
    for (const dia of dias) {
      if (soDias && !soDias.has(dia.id)) continue;
      for (const tk of dia.tasks || []) {
        if (tk.done || !!tk.cancelled !== reativar || !/^\d{1,2}:\d{2}/.test(tk.startTime || '')) continue;
        const [h, m] = tk.startTime.split(':').map(Number);
        if (Math.abs(h * 60 + m - aPartir) > 30) continue;
        const k = semAcento(tk.title || '');
        porTitulo.set(k, [...(porTitulo.get(k) || []), { dia: dia.id, tk }]);
      }
    }
    achados = [...porTitulo.values()].sort((a, b) => b.length - a.length)[0] || [];
  }
  // Remarcar sem a original (a pessoa apagou ela sem querer) mas já no dia novo:
  // "apaguei a academia de terça, recria e marca como transferida pra sexta"
  if (!achados.length && remarcar) {
    const r = await recriarTransferida(nome, texto, ini, novoDia);
    if (r !== undefined) return r;
  }
  if (!achados.length) return `Não achei <strong>${_esc(nome)}</strong>${reativar ? ' cancelado' : ''} na tua agenda ${periodo}${aPartir != null ? ` a partir das ${_esc(j.hora)}` : ''}.`;
  const rot = (x) => { const [y, mo, d] = x.dia.split('-').map(Number);
    return `${rotData(new Date(y, mo - 1, d))}${x.tk.startTime ? ' ' + x.tk.startTime : ''}`; };
  const lista = achados.slice(0, 8);
  const qtd = lista.length > 1 ? ` (${lista.length}×)` : '';
  if (remarcar) {
    const novoId = `${novoDia.getFullYear()}-${String(novoDia.getMonth() + 1).padStart(2, '0')}-${String(novoDia.getDate()).padStart(2, '0')}`;
    const x = lista[0];
    if (x.dia === novoId) return `<strong>${_esc(x.tk.title)}</strong> já está em ${rotData(novoDia)}.`;
    // O dia novo já tem essa atividade (ex.: ela repete na sexta): não duplica,
    // só deixa a original riscada como transferida
    const destino = (await fetchDaysRange(novoDia, novoDia))[0];
    const jaTem = (destino?.tasks || []).find(t => !t.cancelled && semAcento(t.title || '') === semAcento(x.tk.title || ''));
    if (jaTem) {
      cardConfirmarLista(`📆 ${rotData(novoDia)} já tem <b>${_esc(x.tk.title)}</b>${jaTem.startTime ? ' ' + jaTem.startTime : ''}. Deixo a de ${rot(x)} riscada como transferida pra lá?`, async () => {
        await updateDayTask(x.dia, x.tk.id, { cancelled: true, movedTo: novoId });
        return `✅ Pronto: <strong>${_esc(x.tk.title)}</strong> de ${rot(x)} ficou riscada com "↪ ${rotData(novoDia)}".`;
      }, null);
      return null;
    }
    cardConfirmarLista(`📆 Passar <b>${_esc(x.tk.title)}</b> de ${rot(x)} pra <b>${rotData(novoDia)}${novaHora || x.tk.startTime ? ' ' + (novaHora || x.tk.startTime) : ''}</b>?`, async () => {
      const { id: _drop, movedTo: _m, ...resto } = x.tk;
      // A original NÃO é apagada: fica riscada (🚫) com "↪ transferida pra <dia>".
      // Apagar não funcionava com atividade que repete: o modelo da semana via o
      // buraco e recriava ela no mesmo dia.
      await updateDayTask(x.dia, x.tk.id, { cancelled: true, movedTo: novoId });
      await addDayTask(novoId, { ...resto, startTime: novaHora || x.tk.startTime || '', rescheduled: true,
        rescheduleCount: (x.tk.rescheduleCount || 0) + 1, done: false, cancelled: false, order: 0 });
      return `✅ Passei <strong>${_esc(x.tk.title)}</strong> pra ${rotData(novoDia)}. No dia antigo ela fica riscada como transferida.`;
    }, null);
    return null;
  }
  cardConfirmarLista(`${reativar ? '↩️ Voltar' : '🚫 Cancelar'} <b>${_esc(lista[0].tk.title)}</b>${qtd}?<br>${lista.map(rot).join(' · ')}`, async () => {
    for (const x of lista) await updateDayTask(x.dia, x.tk.id, { cancelled: !reativar });
    const n = lista.length === 1 ? 'essa atividade' : `${lista.length} atividades`;
    return reativar ? `✅ Voltei ${n} pra agenda.` : `✅ Cancelei ${n}. Fica riscado na agenda.`;
  }, null);
  return null;
}

// A original sumiu do dia de origem (apagada), mas a atividade está no dia novo:
// recria ela riscada no dia de origem com "↪ transferida". undefined = não achou.
async function recriarTransferida(nome, texto, origem, novoDia) {
  const radical = (w) => w.length >= 5 ? w.slice(0, 5) : w;
  const palavras = [...new Set(semAcento(`${nome} ${texto}`).split(/[^a-z0-9]+/)
    .filter(w => w.length >= 3 && !/^\d/.test(w) && !NAO_E_NOME.has(w) && !PALAVRAS_GENERICAS.has(w)).map(radical))];
  if (!palavras.length) return undefined;
  const destino = (await fetchDaysRange(novoDia, novoDia))[0];
  let melhor = null, nota = 0;
  for (const tk of destino?.tasks || []) {
    if (tk.cancelled) continue;
    const n = palavras.filter(w => semAcento(tk.title || '').includes(w)).length;
    if (n > nota) { nota = n; melhor = tk; }
  }
  if (!melhor) return undefined;
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const origemId = iso(origem), novoId = iso(novoDia);
  if (origemId === novoId) return undefined;
  const naOrigem = (await fetchDaysRange(origem, origem))[0];
  const jaRiscada = (naOrigem?.tasks || []).find(t => t.cancelled && semAcento(t.title || '') === semAcento(melhor.title || ''));
  if (jaRiscada) {
    if (jaRiscada.movedTo === novoId) return `<strong>${_esc(melhor.title)}</strong> de ${rotData(origem)} já está riscada como transferida pra ${rotData(novoDia)}.`;
    cardConfirmarLista(`📆 Marcar <b>${_esc(melhor.title)}</b> de ${rotData(origem)} como transferida pra <b>${rotData(novoDia)}</b>?`, async () => {
      await updateDayTask(origemId, jaRiscada.id, { movedTo: novoId });
      return `✅ Pronto: <strong>${_esc(melhor.title)}</strong> de ${rotData(origem)} ficou com "↪ ${rotData(novoDia)}".`;
    }, null);
    return null;
  }
  cardConfirmarLista(`📆 ${rotData(novoDia)} já tem <b>${_esc(melhor.title)}</b>. Recrio ela em ${rotData(origem)} riscada, como transferida pra ${rotData(novoDia)}?`, async () => {
    const { id: _drop, movedTo: _m, rescheduled: _r, rescheduleCount: _c, ...resto } = melhor;
    await addDayTask(origemId, { ...resto, done: false, cancelled: true, movedTo: novoId, order: 0 });
    return `✅ Recriei <strong>${_esc(melhor.title)}</strong> em ${rotData(origem)}, riscada com "↪ ${rotData(novoDia)}".`;
  }, null);
  return null;
}

function semAcento(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
}

// Palavras de comando que saem da frase pra sobrar só o nome da atividade
const PALAVRAS_LEMBRETE = new Set(('nao mais quero precisa me pode para parar de chega sem liga ligar ' +
  'desliga desligar ativa ativar desativa desativar tira tirar remove remover coloca colocar bota poe ' +
  'avisa avisar avisos aviso lembra lembrar lembrete lembretes lembrado notifica notificar notificacao ' +
  'notificacoes alarme sino sininho antes some com o a os as um uma da do na no em pra para dos das ' +
  'ser quero pet por favor pfv ai tarefa compromisso atividade').split(' '));

function nomeDoLembrete(text) {
  return String(text).replace(/[.,;:!?]+/g, ' ').split(/\s+/)
    .filter(p => p && !PALAVRAS_LEMBRETE.has(semAcento(p))).join(' ').trim();
}

// "coloca pra mim natação quarta 19h" → "agendar natação quarta 19h", que o
// fluxo de registro já entende (e mostra o card de confirmação antes de gravar).
function frasePraAgendar(text) {
  const jaFeito = /\b(fiz|feito|terminei|conclu[ií])\b/i.test(text);
  const resto = String(text)
    .replace(/^(?:pet,?\s*|ei,?\s*|por favor\s+|pode\s+)*/i, '')
    .replace(/^(?:já\s+|hoje\s+eu\s+|eu\s+)?(?:coloca|bota|p[õo]e|anota|adiciona|inclui|cria|crie|marca|preciso marcar|quero agendar|me lembra de|lembra de|tenho|vou ter|fiz|terminei)\b\s*/i, '')
    .replace(/^(?:pra mim|aí)\s+/i, '')
    .replace(/^(?:uma?\s+)?(?:nova\s+)?(?:tarefa|compromisso|atividade)\s+(?:de\s+)?/i, '')
    .replace(/\s*,?\s*(?:anota|registra|marca)\s+(?:a[ií]|pra mim)\s*$/i, '')
    .replace(/\s+na agenda\b/i, '')
    .replace(/\btem\s+/i, '')
    .trim();
  return (jaFeito ? 'agendar atividade ' : 'agendar ') + resto;
}

async function executarIntencao(intencao, text) {
  switch (intencao) {
    case 'consultar_sono':      return cmdSono();
    case 'consultar_sequencia': return cmdSequencia();
    case 'consultar_agua':      return cmdHidratacao();
    case 'consultar_tarefas':
      return /pr[oó]xim|a seguir|depois(?! de amanh)|agora/i.test(text) ? cmdProximo(text) : cmdTarefas(text);
    case 'ajuda':               return cmdAjuda();
    case 'ajuda_notificacoes':  return cmdNotificacoesAjuda();
    case 'saudacao':
      if (/obrigad|valeu|vlw|obg|brigad/i.test(text)) return 'De nada! 💛';
      if (/tchau|até|ate mais|falou/i.test(text))   return 'Até mais! 👋';
      return 'Oi! 👋 Em que posso ajudar? Digite <strong>ajuda</strong> pra ver o que eu faço.';
    case 'agendar':
      return routeCommand(frasePraAgendar(text));
    case 'lembrete_ligar':
    case 'lembrete_desligar': {
      const nome = nomeDoLembrete(text);
      if (nome) { await cmdEditarLembrete(nome, null, intencao === 'lembrete_ligar'); return null; }
      break;
    }
  }
  const ex = INTENCAO_EXEMPLO[intencao];
  if (ex) return `Entendi: <strong>${INTENCAO_ROTULO[intencao]}</strong>. Pra eu achar a atividade certa, me fala assim:<br><em>"${ex}"</em>`;
  return t('pet.unknown');
}

// Extrai horário da frase → "HH:MM" ou '' se não encontrar
function extractTime(text) {
  const tl = text.toLowerCase();
  let m;

  // Palavras especiais: meia noite / meio dia (com minutos opcionais)
  if (/\bmeia[\s-]?noite\s+e\s+meia\b/.test(tl)) return '00:30';
  m = tl.match(/\bmeia[\s-]?noite\s+e\s+(\d{1,2})\b/);
  if (m) return `00:${String(parseInt(m[1])).padStart(2,'0')}`;
  if (/\bmeia[\s-]?noite\b/.test(tl)) return '00:00';

  if (/\bmeio[\s-]?dia\s+e\s+meia\b/.test(tl)) return '12:30';
  m = tl.match(/\bmeio[\s-]?dia\s+e\s+(\d{1,2})\b/);
  if (m) return `12:${String(parseInt(m[1])).padStart(2,'0')}`;
  if (/\bmeio[\s-]?dia\b/.test(tl)) return '12:00';

  // Horas por extenso PT: "uma e quinze da tarde" → 13:15, "oito da manhã" → 08:00
  const _ptH = {uma:1,duas:2,'três':3,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12};
  const _ptM = {quinze:15,vinte:20,meia:30,trinta:30,quarenta:40,cinquenta:50};
  m = tl.match(/\b(uma|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\s+e\s+(quarenta\s+e\s+cinco|quarenta|cinquenta|trinta|vinte|quinze|meia)\s+da\s+(manh[ãa]|tarde|noite)\b/i);
  if (m) {
    let h = _ptH[m[1].toLowerCase()] || 1;
    const min = /quarenta\s+e\s+cinco/.test(m[2]) ? 45 : (_ptM[m[2].toLowerCase()] || 0);
    if (/tarde|noite/i.test(m[3]) && h < 12) h += 12;
    return `${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')}`;
  }
  m = tl.match(/\b(uma|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\s+da\s+(manh[ãa]|tarde|noite)\b/i);
  if (m) {
    let h = _ptH[m[1].toLowerCase()] || 1;
    if (/tarde|noite/i.test(m[2]) && h < 12) h += 12;
    return `${String(h).padStart(2,'0')}:00`;
  }
  m = tl.match(/\b(uma|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\s+e\s+(quarenta\s+e\s+cinco|quarenta|cinquenta|trinta|vinte|quinze|meia)\b/i);
  if (m) {
    const h = _ptH[m[1].toLowerCase()] || 1;
    const min = /quarenta\s+e\s+cinco/.test(m[2]) ? 45 : (_ptM[m[2].toLowerCase()] || 0);
    return `${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')}`;
  }

  // Formatos numéricos
  m = tl.match(/\b(\d{1,2}):(\d{2})\b/);
  if (m) return `${m[1].padStart(2,'0')}:${m[2]}`;
  m = tl.match(/\b(\d{1,2})h(\d{2})\b/);
  if (m) return `${m[1].padStart(2,'0')}:${m[2]}`;
  // (?:^|\s) no lugar de \b: "às" começa com À, que NÃO conta como letra na
  // regra de fronteira de palavra do JS (\w é só A-Z, 0-9 e _). Com \b o
  // padrão nunca casava em "às 8" — só em "as 8", sem acento. Era isso que
  // fazia o pet pedir o horário depois de a pessoa já ter dito, sempre que a
  // palavra "horas" era comida e sobrava só o "às 8".
  m = tl.match(/(?:^|\s)(?:às?|as|at)\s+(\d{1,2})\s*h(?:oras?)?\b/);
  if (m) return `${m[1].padStart(2,'0')}:00`;
  m = tl.match(/(?:^|\s)(?:às?|as|at)\s+(\d{1,2})\b/);
  if (m) return `${m[1].padStart(2,'0')}:00`;
  m = tl.match(/\b(\d{1,2})\s*h(?:oras?)?\b/);
  if (m) return `${m[1].padStart(2,'0')}:00`;
  m = tl.match(/\b(\d{1,2})\s+e\s+(\d{1,2})\b/);
  if (m) {
    const h = parseInt(m[1]), min = parseInt(m[2]);
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59)
      return `${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')}`;
  }
  return '';
}

// Extrai o nome da tarefa limpando verbos, artigos, tipo, data e horário
function extractTaskName(text) {
  const result = text
    .replace(/^(marca[rh]?|agenda[rh]?|registra[rh]?|schedule|register)\s*/i, '')
    .replace(/^(um|uma|o|a|a|an|the)\s+/i, '')
    .replace(/\b(pra mim|para mim|for me)\b/gi, '')
    .replace(/\bcom\s+(um\s+)?(lembrete|sininho|sino)\b\s*/gi, '')
    .replace(RECUR_STRIP, ' ')
    .replace(/\b(tarefa|compromisso|atividade|commitment|activity|task)\b\s*/gi, '')
    .replace(/depois\s+de\s+aman(h[ãa]|ha)\s*/gi, '')
    .replace(/aman(h[ãa]|ha)\s*/gi, '')
    .replace(/\b(hoje|agora|today|now)\b\s*/gi, '')
    .replace(/\btomorrow\b\s*/gi, '')
    .replace(/\b(próxim[oa]\s+)?(dom(ingo)?|seg(unda(-feira)?)?|ter(([cç][aã]|ca)(-feira)?)?|qua(rta(-feira)?)?|qui(nta(-feira)?)?|sex(ta(-feira)?)?|s[aá]b(ado)?)\b\s*/gi, '')
    .replace(/\b(next\s+)?(mon(day)?|tue(sday)?|wed(nesday)?|thu(rsday)?|fri(day)?|sat(urday)?|sun(day)?)\b\s*/gi, '')
    .replace(/\bdia\s+(?=\d)/gi, '')
    .replace(/\(?\b\d{1,2}\/\d{1,2}\)?\s*/g, '')
    .replace(/^(para|pra|de|do|da|no|na|for|to|on)\s+/i, '')
    .replace(/(?:às?|as|das?|at|para\s+as?|pra\s+as?)\s+\d{1,2}(?:[h:]\d{2}|\s*h(?:oras?)?)?\b/gi, '')
    .replace(/\b(ao\s+|à\s+)?meio[\s-]?dia(\s+e\s+(meia|\d{1,2}))?\b/gi, '')
    .replace(/\b(à\s+)?meia[\s-]?noite(\s+e\s+(meia|\d{1,2}))?\b/gi, '')
    .replace(/\b\d{1,2}:\d{2}\b/g, '')
    .replace(/\b\d{1,2}h\d{2}\b/gi, '')
    .replace(/\b\d{1,2}\s*h(?:oras?)?\b/gi, '')
    .replace(/\bhoras?\b/gi, '')
    .replace(/ às /gi, ' ').replace(/ às$/gi, '').replace(/^às /gi, '')
    .replace(/ as /gi, ' ').replace(/ as$/gi, '').replace(/^as /gi, '')
    .replace(/ das /gi, ' ').replace(/ das$/gi, '').replace(/^das /gi, '')
    .replace(/\b(uma|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\s+e\s+(quarenta\s+e\s+cinco|quarenta|cinquenta|trinta|vinte|quinze|meia)\s+da\s+(manh[ãa]|tarde|noite)\b/gi, '')
    .replace(/\b(uma|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\s+e\s+(quarenta\s+e\s+cinco|quarenta|cinquenta|trinta|vinte|quinze|meia)\b/gi, '')
    .replace(/\b(uma|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\s+da\s+(manh[ãa]|tarde|noite)\b/gi, '')
    .replace(/\bda\s+(manh[ãa]|tarde|noite)\b/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s.,;:!?]+$/, '')
    .trim();
  return result ? result.charAt(0).toUpperCase() + result.slice(1) : result;
}

function dateOffset(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
}

function extractDate(text) {
  const tl = text.toLowerCase();

  const dmMatch = tl.match(/\(?\b(\d{1,2})\/(\d{1,2})\)?/);
  if (dmMatch) {
    const day   = parseInt(dmMatch[1], 10);
    const month = parseInt(dmMatch[2], 10) - 1;
    const now   = new Date();
    const d     = new Date(now.getFullYear(), month, day);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (d < today) d.setFullYear(d.getFullYear() + 1);
    return d;
  }

  // "dia 12" — dia do mês sem barra nem mês. Assume o mês atual; se o dia já
  // passou, joga pro mês seguinte. Sem isto, "dia 12" não casava com nada e
  // caía no fallback (hoje). Vem depois do dd/mm pra "dia 12/08" usar aquele.
  const diaMatch = tl.match(/\bdia\s+(\d{1,2})\b/);
  if (diaMatch) {
    const day = parseInt(diaMatch[1], 10);
    if (day >= 1 && day <= 31) {
      const now   = new Date();
      const d     = new Date(now.getFullYear(), now.getMonth(), day);
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (d < today) d.setMonth(d.getMonth() + 1);
      return d;
    }
  }

  if (/depois\s+de\s+aman(h[ãa]|ha)|day after tomorrow/i.test(tl)) return dateOffset(2);
  if (/aman(h[ãa]|ha)|tomorrow/i.test(tl))                          return dateOffset(1);
  if (/\bhoje\b|\btoday\b/i.test(tl))                               return new Date();

  const WD_MAP = [
    [/\bdom(ingo)?|\bsun(day)?\b/i,                            0],
    [/\bseg(unda(-feira)?)?\b|\bmon(day)?\b/i,                 1],
    [/\bter([cç][aã](-feira)?|ca(-feira)?)?\b|\btue(sday)?\b/i,2],
    [/\bqua(rta(-feira)?)?\b|\bwed(nesday)?\b/i,               3],
    [/\bqui(nta(-feira)?)?\b|\bthu(rsday)?\b/i,                4],
    [/\bsex(ta(-feira)?)?\b|\bfri(day)?\b/i,                   5],
    [/\bs[aá]b(ado)?\b|\bsat(urday)?\b/i,                      6],
  ];
  for (const [re, wd] of WD_MAP) {
    if (re.test(tl)) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      let diff = (wd - today.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      return dateOffset(diff);
    }
  }

  return new Date();
}

function isToday(date) {
  return dayId(date) === dayId(new Date());
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8: HANDLERS DE COMANDOS
// ═══════════════════════════════════════════════════════════════

async function calcStreak() {
  // Usa a MESMA fonte do Desempenho. A versão antiga chamava getDay() dia a dia,
  // que lê só a tabela `days` e não enxerga tarefas — dias em que o usuário só
  // fez tarefas quebravam a sequência aqui e não lá (27 dias vs 40 na tela).
  const desde = new Date();
  desde.setDate(desde.getDate() - 400);
  const [dias, profile] = await Promise.all([
    fetchDaysRange(desde, new Date()),
    getProfile().catch(() => null),
  ]);
  return calcularConstancia(dias, profile?.streakOrigin || null).current;
}

async function calcWeekFailures() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysFromMon = (today.getDay() + 6) % 7;
  const weekStart   = new Date(today);
  weekStart.setDate(today.getDate() - daysFromMon);

  let failed = 0;
  const cursor = new Date(weekStart);
  while (cursor <= today) {
    const doc      = await getDay(dayId(cursor));
    const isActive = doc && (doc.hasActivity || (doc.hydrationMl || 0) > 0 || !!doc.sleepTime);
    if (!isActive) failed++;
    cursor.setDate(cursor.getDate() + 1);
  }
  return failed;
}

async function consistenciaBlock() {
  const [streak, failed] = await Promise.all([calcStreak(), calcWeekFailures()]);
  const weekPart   = failed === 0
    ? t('pet.streak.perfect')
    : t('pet.streak.failed', { n: failed });
  const streakPart = streak === 0
    ? t('pet.streak.none')
    : t('pet.streak.days', { n: streak });
  return `${weekPart} ${streakPart}`;
}

async function cmdSono() {
  const today     = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const [todayDoc, yestDoc] = await Promise.all([
    getDay(dayId(today)),
    getDay(dayId(yesterday))
  ]);

  const wake  = todayDoc?.wakeTime;
  const sleep = yestDoc?.sleepTime;

  let sleepMsg;
  if (!wake && !sleep) {
    sleepMsg = t('pet.sleep.none');
  } else if (!wake) {
    sleepMsg = t('pet.sleep.no.wake', { sleep });
  } else if (!sleep) {
    sleepMsg = t('pet.sleep.no.sleep', { wake });
  } else {
    const mins = sleepDuration(sleep, wake);
    if (!mins) {
      sleepMsg = t('pet.sleep.no.calc');
    } else {
      const h   = Math.floor(mins / 60);
      const m   = mins % 60;
      const rating = mins >= 420 ? t('pet.sleep.good') : mins >= 360 ? t('pet.sleep.ok') : t('pet.sleep.bad');
      sleepMsg = t('pet.sleep.result', { h, m: m > 0 ? m + 'min' : '', sleep, wake, rating });
    }
  }

  const consist = await consistenciaBlock();
  return `${sleepMsg}<br><br>${consist}`;
}

async function cmdSequencia() {
  const consist = await consistenciaBlock();
  return `🔥 ${consist}`;
}


async function cmdHidratacao() {
  const day = await getDay(dayId(new Date()));
  if (!day) return t('pet.hydration.none');

  const ml        = day.hydrationMl   || 0;
  const goal      = day.hydrationGoal || 2000;
  const pct       = Math.min(100, Math.round((ml / goal) * 100));
  const remaining = Math.max(0, goal - ml);

  const status  = remaining === 0 ? t('pet.hydration.goal') : t('pet.hydration.remaining', { remaining });
  const barHtml = `<div style="margin:6px 0;height:8px;border-radius:4px;background:var(--border);overflow:hidden"><div style="height:100%;width:${pct}%;background:var(--accent);border-radius:4px;transition:width .3s"></div></div>`;
  return `${t('pet.hydration.result', { ml, goal, pct })}${barHtml}${status}`;
}

// Botão "Tarefas" e "minhas tarefas": a lista do dia na ordem do Ritual
// (turno, horário, ordem), com a descrição. "De ontem" mostra ontem (27/10).
async function cmdTarefas(frase = '') {
  const { data } = PR.diaDaFrase(frase, new Date(), 'passado');
  return listaDoDia(data);
}

// Próximo item com horário, de agora até 7 dias. Se a pessoa disse
// "compromisso", procura só compromisso; senão qualquer tarefa com horário.
async function cmdProximo(frase = '') {
  const soCompromisso = /compromisso|commitment|appointment/i.test(frase);
  const agora = new Date();
  const hoje  = dayId(agora);
  const hhmm  = agora.toTimeString().slice(0, 5);
  const fim   = new Date(agora); fim.setDate(fim.getDate() + 7);
  const dias  = (await fetchDaysRange(agora, fim)).sort((a, b) => a.id.localeCompare(b.id));
  for (const dia of dias) {
    const candidatos = (dia.tasks || [])
      .filter(tk => !tk.done && !tk.cancelled && /^\d{1,2}:\d{2}/.test(tk.startTime || ''))
      .filter(tk => !soCompromisso || tk.kind === 'commitment')
      .filter(tk => dia.id > hoje || (dia.id === hoje && tk.startTime.padStart(5, '0') >= hhmm))
      .sort((a, b) => a.startTime.padStart(5, '0').localeCompare(b.startTime.padStart(5, '0')));
    if (!candidatos.length) continue;
    const tk = candidatos[0];
    const [y, m, d] = dia.id.split('-').map(Number);
    const data = new Date(y, m - 1, d);
    const amanha = new Date(agora); amanha.setDate(agora.getDate() + 1);
    const quando = dia.id === hoje ? 'hoje'
      : dia.id === dayId(amanha) ? 'amanhã'
      : new Intl.DateTimeFormat(getLang(), { weekday: 'long', day: 'numeric', month: 'numeric' }).format(data);
    const rotulo = tk.kind === 'commitment' ? 'Teu próximo compromisso' : 'Tua próxima tarefa';
    const desc = (tk.desc || '').trim();
    return `⏭️ ${rotulo}: <strong>${tk.title}</strong>, ${quando} às <strong>${tk.startTime.slice(0, 5)}</strong>.`
      + (desc ? `<br>📝 ${desc}` : '');
  }
  return soCompromisso
    ? '📅 Nenhum compromisso com horário nos próximos 7 dias.'
    : '📅 Nenhuma tarefa com horário nos próximos 7 dias.';
}

function askType(name, date = new Date(), time = '') {
  // Sobra de "academia com descrição X" / "academia, treino de perna": a descrição
  // é separada no card seguinte; aqui só não mostra o conector solto
  name = String(name || '').replace(/\s+,/g, ',').replace(/[\s,]+(com|de|e)$/i, '').trim();
  convState = { type: 'waiting_type', name, date, time };
  const dd    = date.getDate().toString().padStart(2, '0');
  const mm    = (date.getMonth() + 1).toString().padStart(2, '0');
  const dow   = new Intl.DateTimeFormat(getLang(), { weekday: 'short' }).format(date);
  const label = isToday(date) ? t('pet.type.today') : `${dow} (${dd}/${mm})`;
  addChoices(
    `"<strong>${name}</strong>" ${t('pet.ask.for')} <strong>${label}</strong>${time ? ` · <strong>${time}</strong>` : ''} — ${t('pet.ask.type.question')}`,
    [
      { label: t('pet.type.activity.btn'), value: 'atividade' },
      { label: t('pet.type.commitment.btn'), value: 'compromisso' }
    ]
  );
  return null;
}


// Semana do mês (1..5) da data + se é a ÚLTIMA ocorrência desse dia-da-semana.
function _semanaDoMes(date) {
  const dom = date.getDate();
  const nth = Math.ceil(dom / 7);
  const ultimoDia = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return { nth, isLast: dom + 7 > ultimoDia };
}
// Opções de repetição CONTEXTUAIS à data: "toda segunda", "todo dia 12",
// "a cada 3/6 meses", "2ª segunda do mês" (ou "última …" se for a última).
function _repeatOptions(date) {
  const wd = date.getDay(), dom = date.getDate();
  const DOWF = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const art = (wd === 0 || wd === 6) ? 'todo' : 'toda';
  const { nth, isLast } = _semanaDoMes(date);
  const opts = [
    { key: 'week', label: `${art} ${DOWF[wd]}`, rule: { freq: 'weekly', interval: 1, weekday: wd } },
    { key: 'day',  label: `todo dia ${dom}`,    rule: { freq: 'monthly', interval: 1, dayOfMonth: dom } },
    { key: '3m',   label: 'a cada 3 meses',     rule: { freq: 'monthly', interval: 3, dayOfMonth: dom } },
    { key: '6m',   label: 'a cada 6 meses',     rule: { freq: 'monthly', interval: 6, dayOfMonth: dom } },
  ];
  if (isLast) opts.push({ key: 'lastwd', label: `${ordWeekday(wd, 'last')} do mês`, rule: { freq: 'monthly', interval: 1, lastWeekday: wd } });
  else        opts.push({ key: 'nthwd',  label: `${ordWeekday(wd, nth)} do mês`,    rule: { freq: 'monthly', interval: 1, nthWeekday: nth, weekday: wd } });
  return opts;
}
// Qual key a regra atual corresponde (ou 'custom' se digitou algo fora das
// opções, ou null se não há repetição).
function _recToKey(rec) {
  if (!rec) return null;
  if (rec.freq === 'weekly' && (rec.interval || 1) === 1) return 'week';
  if (rec.freq === 'monthly') {
    if (rec.lastWeekday != null) return 'lastwd';
    if (rec.nthWeekday != null) return 'nthwd';
    if (!rec.lastDayOfMonth) {
      if (rec.interval === 1) return 'day';
      if (rec.interval === 3) return '3m';
      if (rec.interval === 6) return '6m';
    }
  }
  return 'custom';
}

// "… estrategista de marketing para" (sobrou do "para sexta às 14:30"): tira
// a palavra de ligação solta no fim
function _limparCauda(txt) {
  let t = String(txt || '').replace(/\s+/g, ' ').trim().replace(/[.,;:!?]+$/, '');
  for (let i = 0; i < 3; i++) t = t.replace(/\s+(para|pra|pro|na|no|em|de|do|da|as|às|dia|ate|até|com)$/i, '').trim();
  return t;
}
// Descrição sem o título na frente: título "Reunião de negócios" e frase
// "Reunião de negócios com a Tainara, estrategista" → "Tainara, estrategista"
function _descSemTitulo(desc, titulo) {
  const d = _limparCauda(desc);
  const pd = d.split(' '), pt = String(titulo || '').trim().split(/\s+/);
  let i = 0;
  while (i < pt.length && i < pd.length && _limpoTxt(pd[i]) === _limpoTxt(pt[i])) i++;
  if (i < pt.length) return d;   // não começa com o título: fica como está
  const resto = pd.slice(i).join(' ').replace(/^[\s,.:;·-]+/, '').replace(/^(com|c\/)\s+((a|o|as|os)\s+)?/i, '').trim();
  return resto ? resto.charAt(0).toUpperCase() + resto.slice(1) : d;
}

async function showRegistroPreview(name, done, date = new Date(), time = '') {
  const box = document.getElementById('pet-messages');
  if (!box) return;
  name = _limparCauda(name) || name;
  const cats = await getCategories().catch(() => []);
  // "Agenda Online" (atendimento) é aceito direto, sem precisar ser atividade.
  if (_ehAgendaOnline(name)) {
    // Se sobrou texto colado no título (parser não separou a descrição por causa de
    // typo tipo "discrição"), manda esse resto pro campo descrição.
    const resto = String(name).trim()
      .replace(/^agenda\s*online\b[\s:·.-]*/i, '')
      .replace(/^(d[ei]scri[çcs][ãa]o\w*|descr\w*|nome|t[ií]tulo)\b[\s:·.-]*/i, '')
      .trim();
    if (resto && !ditado.descricao) ditado.descricao = resto;
    _showMarcacao('Agenda Online', done, date, time);
    return;
  }
  // "Academia treino de perna", "Contas a pagar luz": começa com uma atividade
  // da pessoa → o título é a atividade e o resto vira a descrição
  if (!cats.some(c => _limpoTxt(c.name) === _limpoTxt(name))) {
    const ini = [...cats].sort((a, b) => b.name.length - a.name.length)
      .find(c => _limpoTxt(name).startsWith(_limpoTxt(c.name) + ' ') || _limpoTxt(name).startsWith(_limpoTxt(c.name) + ','));
    if (ini) {
      const resto = String(name).trim().slice(ini.name.length).replace(/^[\s,.:;·-]+/, '').replace(/^(com|de|do|da|pra|para|no|na)\b\s*((a|o|as|os)\s+)?/i, '').trim();
      if (resto && !ditado.descricao) ditado.descricao = resto.charAt(0).toUpperCase() + resto.slice(1);
      name = ini.name;
    }
  }
  const registrada = cats.some(c => _limpoTxt(c.name) === _limpoTxt(name));
  // Duas etapas: se o título ainda NÃO é atividade registrada, primeiro resolve
  // isso (escolher uma ou criar); só depois vem o card de marcação limpo.
  if (registrada) { _showMarcacao(name, done, date, time); return; }
  // Frase com pessoa ou comprida ("Negócios com a Taimara, estrategista de
  // marketing") não é nome de atividade: a frase vira a descrição e o Pet
  // SUGERE um título curto (Élton, 14/10)
  const sep = _separarTitulo(name);
  if (sep) {
    if (!ditado.descricao) ditado.descricao = sep.desc;
    _showGateAtividade(name, done, date, time, cats, sep);
  } else _showGateAtividade(name, done, date, time, cats);
}

// "Negócios com a Taimara…" → { curto: 'Negócios', desc: 'Negócios com a Taimara…',
// sugestoes: ['Reunião de negócios', …] }. null = o nome já é curto, segue como está.
function _separarTitulo(name) {
  const txt = String(name || '').replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
  const palavras = txt.split(' ');
  const mCom = txt.match(/^(.+?)\s+(?:com|c\/)\s+(.+)$/i);
  if (!mCom && palavras.length < 6) return null;
  const antes = mCom ? mCom[1].trim() : '';
  const curto = antes && antes.split(' ').length <= 3 ? antes.charAt(0).toUpperCase() + antes.slice(1) : '';
  return { curto, desc: txt.charAt(0).toUpperCase() + txt.slice(1), sugestoes: _sugerirAtividade(txt, !!mCom) };
}

// Nomes de atividade pelo assunto da frase. Agenda Online é pra atendimento de
// cliente, então não entra aqui.
const _SUGESTOES_ATV = [
  [/negoci|parceri|parceir|socio|investidor|estrategista|marketing|contrato|proposta|empresa/, ['Reunião de negócios', 'Reunião de parceiros']],
  [/medic|consulta|dentista|exame|terapeut|psicolog|fisio|nutri/, ['Consulta médica', 'Saúde']],
  [/aula|curso|faculdade|fiap|prova|estud|professor|mentor/, ['Estudo', 'Mentoria']],
  [/entrevista|emprego|vaga|recrutador/, ['Entrevista de emprego']],
  [/aniversari|festa|churrasco|amig|jantar|almoco|cafe|happy/, ['Encontro com amigos', 'Lazer']],
  [/famil|\bmae\b|\bpai\b|filh|\bavo\b|\bvo\b|irma|esposa|marido|namorad/, ['Família']],
  [/reuni|call|chamada|alinhamento/, ['Reunião']],
];
function _sugerirAtividade(texto, comPessoa) {
  const t = semAcento(texto);
  const out = [];
  for (const [re, nomes] of _SUGESTOES_ATV) if (re.test(t)) out.push(...nomes);
  if (!out.length && comPessoa) out.push('Reunião', 'Encontro');
  return [...new Set(out)].slice(0, 3);
}

// Etapa 1 — a atividade não existe: avisa e deixa escolher uma das suas ou criar.
// Com `sep` (frase comprida), sugere títulos curtos e a frase fica na descrição.
// Enquanto o card está aberto, a pessoa pode RESPONDER por texto ("usa reunião
// de negócios", "cria Parceiros") sem perder dia, hora e tipo (convState).
function _showGateAtividade(name, done, date, time, cats, sep = null) {
  const box = document.getElementById('pet-messages');
  if (!box) return;

  // Aviso como mensagem própria (guardo a referência pra fixar ela no TOPO).
  const aviso = document.createElement('div');
  aviso.className = 'pet-msg pet-msg-bot';
  const asp = document.createElement('span');
  asp.innerHTML = sep
    ? `Bora separar 🙂 O <b>título</b> é a atividade (é ela que conta no Desempenho e nos Objetivos) e o resto vai pra <b>descrição</b>.<br>📝 Descrição: <b>“${_esc(ditado.descricao || sep.desc)}”</b><br>Qual atividade é essa?${sep.sugestoes.length ? ' Sugiro:' : ''}`
    : `Opa, <b>“${_esc(name)}”</b> ainda não é uma atividade registrada 😅<br>Crie essa ou escolha uma das suas. Se escolher uma, <b>“${_esc(name)}”</b> vai pra descrição.<br><small>💡 O título é a atividade (é ela que conta no Desempenho e nos Objetivos). A descrição é o detalhe daquela vez.</small>`;
  aviso.appendChild(asp);
  box.appendChild(aviso);

  // Sugestões (as que a pessoa já tem viram atalho pra existente) e criar o
  // nome curto. Sem `sep`: criar o nome falado, como antes.
  const existe = (n) => cats.find(c => _limpoTxt(c.name) === _limpoTxt(n));
  const criar = sep
    ? [...sep.sugestoes, ...(sep.curto && !sep.sugestoes.some(x => _limpoTxt(x) === _limpoTxt(sep.curto)) ? [sep.curto] : [])]
    : [name];
  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot pet-msg-wide';
  div.innerHTML = `
    <span class="pet-preview-card pet-preview-tight">
      ${criar.map(n => existe(n)
        ? `<button type="button" class="pet-atv-create pet-atv-create-full" data-atv="${_esc(existe(n).name)}">${existe(n).icon || '🏷️'} ${_esc(existe(n).name)}</button>`
        : `<button type="button" class="pet-atv-create pet-atv-create-full" data-create="${_esc(n)}">➕ Criar “${_esc(n)}”</button>`).join('')}
      ${cats.length ? `<span class="pet-reco-lbl pet-atv-lbl">ou escolha uma das tuas${sep ? ' (ou me diz outro nome)' : ''}:</span><div class="pet-atv-grid" data-atv-grid></div>` : ''}
    </span>`;
  const atvGrid = div.querySelector('[data-atv-grid]');
  if (atvGrid) atvGrid.innerHTML = cats.map(c =>
    `<button type="button" class="pet-reco-chip pet-atv-chip" data-atv="${_esc(c.name)}">${c.icon || '🏷️'} ${_esc(c.name)}</button>`
  ).join('');

  let feito = false;
  const resolver = (nome) => {
    if (feito) return;
    feito = true;
    if (convState?.type === 'gate_atividade') convState = null;
    aviso.remove();   // resolvido: o aviso e o card de escolha somem da tela,
    div.remove();     // deixando só o card de marcação que vem a seguir.
    if (ditado.descricao) ditado.descricao = _descSemTitulo(ditado.descricao, nome);
    _showMarcacao(nome, done, date, time);
  };
  // Escolheu uma atividade existente: o que a pessoa falou ("Aniversário da
  // Grazi") não se perde, vira a descrição dessa vez
  const usar = (nomeAtv) => {
    if (!ditado.descricao && _limpoTxt(name) !== _limpoTxt(nomeAtv)) ditado.descricao = name;
    resolver(nomeAtv);
  };
  const criarAtv = async (nome) => {
    const ja = existe(nome);
    if (ja) return usar(ja.name);
    const icon  = _emojiAtividade(nome);
    const order = cats.length ? Math.max(...cats.map(x => x.order || 0)) + 1 : 1;
    const color = _CATCOLORS[cats.length % _CATCOLORS.length];
    await saveCategory(null, { name: nome, icon, color, order, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] });
    showCenterToast(`${icon} Atividade criada!`);
    if (_limpoTxt(nome) !== _limpoTxt(name) && !ditado.descricao) ditado.descricao = name;
    resolver(nome);
  };
  div.querySelectorAll('[data-atv]').forEach(chip => chip.addEventListener('click', () => usar(chip.dataset.atv)));
  div.querySelectorAll('[data-create]').forEach(cbtn => cbtn.addEventListener('click', async () => {
    const txt = cbtn.textContent;
    cbtn.disabled = true; cbtn.textContent = 'Criando…';
    try { await criarAtv(cbtn.dataset.create); }
    catch (e) { cbtn.disabled = false; cbtn.textContent = txt; console.error('[pet] criar atividade', e); }
  }));

  // Resposta por texto enquanto o card está na tela (ver tentarGateAtividade)
  convState = { type: 'gate_atividade', em: Date.now(), opcoes: criar, cats, usar, criarAtv,
    vivo: () => !feito && div.isConnected,
    // O card ainda é a última fala do Pet (a pessoa está respondendo a ele)
    ultimo: () => [...box.querySelectorAll('.pet-msg-bot:not(.pet-digitando)')].pop() === div };

  box.appendChild(div);
  // Rola pra deixar o AVISO no topo da área visível (sem o usuário precisar subir).
  requestAnimationFrame(() => {
    const delta = aviso.getBoundingClientRect().top - box.getBoundingClientRect().top;
    box.scrollTop += delta - 8;
  });
}

// Resposta digitada pro card "qual atividade é essa?": "usa agenda online e o
// restante como descrição", "cria reunião de parceiros", "a primeira", "Karate".
// Mantém o dia, a hora, o tipo e a descrição do pedido. undefined = não era
// resposta (o card sai de cena e o roteador segue normal).
// Card de registro ainda aberto (ver _showMarcacao) e a frase mexe na descrição:
// "a descrição é apenas: Tainara", "muda a descrição pra X", "sem descrição".
// undefined = não era isso.
let cardRegistro = null;
function tentarDescricaoDoCard(text) {
  // Card "qual atividade é essa?" aberto: a descrição fica guardada pro próximo card
  const card = cardRegistro?.vivo() ? cardRegistro
    : (convState?.type === 'gate_atividade' && convState.vivo()) ? { setDesc: (d) => { ditado.descricao = d || null; } } : null;
  if (!card) return undefined;
  const bruto = String(text || '').trim();
  const t = semAcento(bruto).toLowerCase();
  if (/^(tira|apaga|remove|sem)\s+(a\s+)?d[ei]scri[cs]ao\b/.test(t)) {
    card.setDesc('');
    return 'Pronto, tirei a descrição.';
  }
  const m = bruto.match(/^(?:(?:muda|troca|coloca|bota|p[õo]e|corrige|altera)\s+)?(?:a\s+)?d[ei]scri[çcs][ãa]o\s*(?:(?:é|e|eh|ê|vai ser|fica|será|sera|pra|para|como|por)\s+)?(?:(?:apenas|s[óo]|somente)\s*)?[:\-–]?\s*(.+)$/i);
  if (!m) return undefined;
  const nova = m[1].trim().replace(/^["“'”]+|["“'”.]+$/g, '').trim();
  if (!nova) return undefined;
  card.setDesc(nova.charAt(0).toUpperCase() + nova.slice(1));
  return `Pronto ✍️ Descrição: <b>${_esc(ditado.descricao)}</b>.${card === cardRegistro ? ' Agora é só tocar em <b>Registrar</b> 👆' : ''}`;
}

async function tentarGateAtividade(text) {
  const g = convState;
  if (g?.type !== 'gate_atividade') return undefined;
  if (!g.vivo() || Date.now() - g.em > 15 * 60000) { convState = null; return undefined; }
  const bruto = String(text || '').trim();
  let t = semAcento(bruto).replace(/[.,;:!?]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/\s+e\s+(?:o|a)\s+(?:restante|resto)\b.*$/, '')
    .replace(/\s+(?:o|a)\s+(?:restante|resto)\s+(?:como|na|pra|vai\s+(?:pra|na))\s+d[ei]scri\w*.*$/, '')
    .trim();
  const verbo = t.match(/^(?:(?:entao|pode|ok|beleza|blz)\s+)*(usa|use|usar|coloca|bota|poe|escolhe|escolho|seleciona|vai de|pode ser|cria|crie|criar|cadastra|registra)\b\s*/);
  const criarPedido = verbo && /^(cria|crie|criar|cadastra|registra)$/.test(verbo[1]);
  if (verbo) t = t.slice(verbo[0].length);
  t = t.replace(/^(?:uma?\s+|a\s+|o\s+)?(?:nova\s+)?(?:atividade\s+)?(?:chamada\s+|com o nome\s+|de nome\s+)?/, '').trim();
  if (/^(n[aã]o|cancela|deixa|esquece)\b/.test(t) && !verbo) { convState = null; return undefined; }
  // "sim", "a primeira", "essa": a primeira sugestão
  if (/^(sim|isso|pode|essa|esse|a primeira|primeira|o primeiro|bora)$/.test(t) || (verbo && !t)) {
    const n = g.opcoes[0];
    if (!n) return undefined;
    convState = null;
    await g.criarAtv(n);
    return null;
  }
  if (/^(a segunda|segunda opcao|a outra|outra)$/.test(t) && g.opcoes[1]) { convState = null; await g.criarAtv(g.opcoes[1]); return null; }
  if (!t) return undefined;
  // Agenda Online é aceita direto, como no registro
  if (/^agenda\s*online\b/.test(t)) { convState = null; g.usar('Agenda Online'); return null; }
  const cat = g.cats.find(c => semAcento(c.name) === t) ||
    (verbo && g.cats.find(c => t.startsWith(semAcento(c.name))));
  if (cat && !criarPedido) { convState = null; g.usar(cat.name); return null; }
  const sug = g.opcoes.find(n => semAcento(n) === t);
  if (sug) { convState = null; await g.criarAtv(sug); return null; }
  // Nome novo: com verbo ("cria Parceiros") ou resposta curta, sem cara de comando
  // Nome solto ("Parceiros") só vale logo depois do card, sem número nem cara de pedido
  // ("bebi 500 ml" não vira atividade)
  const nomeSolto = t.split(' ').length <= 4 && g.ultimo() && !/\d|\?$/.test(bruto) && !pareceComando(bruto) && !ehPedido(bruto);
  if (criarPedido || verbo || nomeSolto) {
    convState = null;
    const nome = bruto.replace(/[.!]+$/, '').trim()
      .replace(/^(?:(?:ent[aã]o|pode|ok|beleza|blz)\s+)*(?:usa|use|usar|coloca|bota|p[oõ]e|escolhe|escolho|seleciona|vai de|pode ser|cria|crie|criar|cadastra|registra)\b\s*/i, '')
      .replace(/\s+e\s+(?:o|a)\s+(?:restante|resto)\b.*$/i, '')
      .replace(/^(?:uma?\s+|a\s+|o\s+)?(?:nova\s+)?(?:atividade\s+)?(?:chamada\s+|com o nome\s+|de nome\s+)?/i, '').trim();
    if (!nome) return undefined;
    await g.criarAtv(nome.charAt(0).toUpperCase() + nome.slice(1));
    return null;
  }
  convState = null;
  return undefined;
}

// Etapa 2 — marcação limpa: título grande, data, repetir (retrátil) e lembrete.
function _showMarcacao(curName, done, date = new Date(), time = '') {
  const dd        = date.getDate().toString().padStart(2, '0');
  const mm        = (date.getMonth() + 1).toString().padStart(2, '0');
  const dow       = new Intl.DateTimeFormat(getLang(), { weekday: 'short' }).format(date);
  const hoje      = new Date(); hoje.setHours(0,0,0,0);
  const alvo      = new Date(date); alvo.setHours(0,0,0,0);
  const diff      = Math.round((alvo - hoje) / 86400000);
  const quandoLabel = diff === 0 ? `${t('pet.type.today')}, ${dow} (${dd}/${mm})`
                    : diff === 1 ? `${t('pet.type.tomorrow')}, ${dow} (${dd}/${mm})`
                    : `${dow} (${dd}/${mm})`;

  const tipoIcon  = done ? '✅' : '📌';
  const tipoLabel = done ? t('pet.type.activity') : t('pet.type.commitment');

  const box = document.getElementById('pet-messages');
  if (!box) return;

  const _typedRec = ditado.recorrencia;                 // regra digitada (pode ser "custom")
  const repOpts = _repeatOptions(date);

  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot';
  div.innerHTML = `
    <span class="pet-preview-card pet-preview-tight">
      <span class="pet-preview-title pet-preview-title-big">${tipoIcon} <strong>${_esc(curName)}</strong></span>
      ${ditado.descricao ? `<span class="pet-preview-desc">(${_esc(ditado.descricao)})</span>` : ''}
      <span class="pet-preview-sub">${quandoLabel}${time ? ` · ${time}` : ''} · ${tipoLabel}</span>
      <div class="pet-rep" data-rep-wrap></div>
      <div class="pet-check-row"><span>🔔 Lembrete</span><label class="ajustes-toggle"><input type="checkbox" data-bell><span class="ajustes-toggle-slider"></span></label></div>
      <button class="pet-reg-btn">${tipoIcon} ${t('pet.preview.register', { type: tipoLabel })}</button>
    </span>`;

  const repWrap  = div.querySelector('[data-rep-wrap]');
  const bellEl   = div.querySelector('[data-bell]');
  // (18/12, Élton) Compromisso já vem com o lembrete ligado (igual ao Ritual); "sem lembrete" desliga
  if (!done && !ditado.lembrete && !/\bsem\s+(?:o\s+)?(?:lembrete|sininho|sino)\b/i.test(ditado._texto || '')) ditado.lembrete = true;

  // 🔁 Repetir: botão retrátil. Fechado = só o botão; toca e abre as opções
  // empilhadas. Sem "Não" — não escolher = não repete; clicar na escolhida desmarca.
  let repOpen = false;
  function renderRep() {
    const selKey = _recToKey(ditado.recorrencia);
    const curLabel = ditado.recorrencia ? ruleLabel(ditado.recorrencia) : '';
    const customOpt = selKey === 'custom'
      ? `<button type="button" class="pet-rep-opt sel" data-rep="custom">${_esc(curLabel)} ✓</button>` : '';
    repWrap.innerHTML = `
      <button type="button" class="pet-rep-head ${curLabel ? 'has-sel' : ''}" data-rep-head>🔁 ${curLabel ? _esc(curLabel) : 'Repetir?'}</button>
      <div class="pet-rep-list${repOpen ? ' open' : ''}">${customOpt}${repOpts.map(o =>
        `<button type="button" class="pet-rep-opt ${o.key === selKey ? 'sel' : ''}" data-rep="${o.key}">${o.label}${o.key === selKey ? ' ✓' : ''}</button>`
      ).join('')}</div>`;
    repWrap.querySelector('[data-rep-head]').addEventListener('click', () => { repOpen = !repOpen; renderRep(); });
    repWrap.querySelectorAll('[data-rep]').forEach(opt => opt.addEventListener('click', () => {
      const k = opt.dataset.rep, cur = _recToKey(ditado.recorrencia);
      if (k === 'custom') ditado.recorrencia = cur === 'custom' ? null : _typedRec;
      else if (cur === k) ditado.recorrencia = null;                 // desmarca a escolhida
      else ditado.recorrencia = { ...repOpts.find(x => x.key === k).rule, anchor: dayId(date) };
      repOpen = false;                                               // colapsa ao escolher
      renderRep(); syncBell();
    }));
  }

  // 🔔 Lembrete = switch ligado/desligado (mesmo do Ajustes). TOTALMENTE manual:
  // a repetição não liga/desliga sozinha, a pessoa controla à vontade.
  function syncBell() { bellEl.checked = !!ditado.lembrete; }
  bellEl.addEventListener('change', () => { ditado.lembrete = bellEl.checked; });

  renderRep();
  syncBell();

  const btn = div.querySelector('.pet-reg-btn');
  // Card aberto: "a descrição é apenas X" troca a descrição aqui mesmo
  cardRegistro = {
    vivo: () => !btn.disabled && div.isConnected,
    setDesc(nova) {
      ditado.descricao = nova || null;
      let el = div.querySelector('.pet-preview-desc');
      if (!nova) { el?.remove(); return; }
      if (!el) {
        el = document.createElement('span'); el.className = 'pet-preview-desc';
        div.querySelector('.pet-preview-title').after(el);
      }
      el.textContent = `(${nova})`;
    },
  };
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = t('pet.preview.registering');
    try {
      // Já existe IGUAL nesse dia? Só é duplicata de verdade quando título, horário
      // E DESCRIÇÃO batem. Mesmo título com descrição diferente é outro compromisso
      // legítimo — ex.: "Contas a pagar / FIAP" e "Contas a pagar / Seguro do carro"
      // no mesmo dia 5. Antes olhava só título+horário e bloqueava esse caso.
      const jaTem = (await getDayTasks(dayId(date)))
        .some(tk => _limpoTxt(tk.title) === _limpoTxt(curName)
                 && (!time || (tk.startTime || '') === time)
                 && _limpoTxt(tk.desc || '') === _limpoTxt(ditado.descricao || ''));
      if (jaTem) {
        btn.disabled = false;
        btn.textContent = `${tipoIcon} ${t('pet.preview.register', { type: tipoLabel })}`;
        addMessage(t('pet.duplicate', { name: curName }), 'bot');
        return;
      }
      // Captura recorrência ANTES de zerar o ditado.
      const rec = ditado.recorrencia;
      const descAtual = ditado.descricao || '';
      const grpId = rec ? ('r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)) : null;
      // Lembrete é escolha da pessoa (não forçado pela recorrência).
      const lembreteFinal = !!ditado.lembrete;
      const cat = await executeRegistro(curName, done, date, time, descAtual, lembreteFinal, grpId);
      if (rec) {
        await salvarRegra({
          groupId: grpId, title: curName, desc: descAtual,
          kind: done ? 'task' : 'commitment', startTime: time || '',
          categoryId: cat?.id || null, icon: cat?.icon || '',
          reminderEnabled: lembreteFinal, ...rec,
        });
      }
      btn.textContent = t('pet.preview.done');
      btn.classList.add('pet-reg-done');
      ditado = { titulo: null, descricao: null, lembrete: false, recorrencia: null };
      if (done) { setPetState('excited'); setTimeout(() => setPetState('idle'), 1800); }
      showCenterToast(t(done ? 'pet.registered.activity' : 'pet.registered.commitment'));
      if (rec) setTimeout(() => addMessage(`🔁 Vou repetir <b>${_esc(curName)}</b> ${ruleLabel(rec)}.`, 'bot'), 300);
      if (time) {
        const [h, mi]  = time.split(':').map(Number);
        const ts       = new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, mi).getTime();
        const tag      = notifTag(dayId(date), curName);
        const result   = await scheduleNotif({ title: curName, body: done ? t('notif.body.activity', { title: curName }) : t('notif.body.commitment', { title: curName }), tag, timestamp: ts });
        if (result === 'scheduled') {
          setTimeout(() => addMessage(t('pet.notif.scheduled', { time }), 'bot'), 350);
        } else if (result === 'denied') {
          setTimeout(() => addMessage(t('pet.notif.blocked'), 'bot'), 350);
        }
      }
    } catch (err) {
      btn.disabled = false;
      btn.textContent = `${tipoIcon} ${t('pet.preview.register', { type: tipoLabel })}`;
      addMessage(t('pet.error.register'), 'bot');
      console.error('[pet] registro:', err);
    }
  });

  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

// Identidade de uma regra de recorrência (ignora groupId/anchor). Duas regras com
// esta mesma identidade são a MESMA recorrência — não devem coexistir.
function _regraId(r) {
  return [
    (r.title || '').trim().toLowerCase(), r.freq || '', r.interval || 1,
    r.dayOfMonth ?? '', r.weekday ?? '', r.lastDayOfMonth ? 1 : 0,
    r.lastWeekday ?? '', r.nthWeekday ?? '', r.startTime || '',
    (r.desc || '').trim().toLowerCase(),
  ].join('|');
}

// Salva uma regra de recorrência no profile (o motor do Ritual a lê e gera/fixa).
async function salvarRegra(rule) {
  try {
    const prof = await getProfile().catch(() => null);
    const list = Array.isArray(prof?.recurrenceRules) ? prof.recurrenceRules.slice() : [];
    // NÃO empilha regra idêntica (mesmo título+freq+dia+horário+descrição). Sem
    // isto, cada re-registro (ou clique repetido) criava outra recorrência e o dia
    // enchia de cópias — ex.: 3× "Contas a pagar / FIAP" no dia 5.
    const novoId = _regraId(rule);
    if (list.some(r => _regraId(r) === novoId)) return;
    list.push(rule);
    await setProfile({ recurrenceRules: list });
  } catch (e) { console.error('[pet] salvar regra recorrência:', e); }
}

async function executeRegistro(name, done, date, time = '', descricao = '', lembrete = false, recurrenceGroupId = null) {
  const targetId = dayId(date);
  const [, tasks, shifts, cats] = await Promise.all([
    setDayMeta(targetId, {}),
    getDayTasks(targetId),
    getShifts(),
    getCategories().catch(() => []),
  ]);
  // Sem atividade, a tarefa não conta pros objetivos: eles casam POR
  // ATIVIDADE. "Marquei um lazer pelo pet" virava um título solto que o
  // objetivo de Lazer ignorava — e não havia sinal nenhum disso na tela.
  const cat = _acharCategoria(cats, name);
  await addDayTask(targetId, {
    title: name,
    done,
    kind: done ? 'task' : 'commitment',
    startTime: time,
    order: tasks.length,
    desc: descricao || '',
    icon: cat?.icon || (_ehAgendaOnline(name) ? '📅' : ''),
    categoryId: cat?.id || null,
    shiftId: pickShift(shifts, time),
    reminderEnabled: !!lembrete,
    ...(recurrenceGroupId ? { recurrenceGroupId } : {}),
  });
  return cat;
}

// Acha a atividade pelo que a pessoa falou. Compara nos dois sentidos: "lazer"
// acha a atividade "Lazer", e "fui na academia hoje" acha "Academia" porque o
// nome dela está contido na frase.
function _acharCategoria(cats, texto) {
  const limpo = (v) => String(v || '').trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
  const alvo = limpo(texto);
  if (!alvo || !cats?.length) return null;
  // exata primeiro; só depois "contém", pra "Lazer" não perder pra "Lazer em
  // família" quando as duas existirem
  return cats.find(c => limpo(c.name) === alvo)
      || cats.find(c => limpo(c.name) && alvo.includes(limpo(c.name)))
      || null;
}

function _limpoTxt(v) {
  return String(v || '').trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// "Agenda Online" é um título ESPECIAL (atendimento de cliente) — não é uma
// atividade/categoria registrada, então o Pet aceita direto (sem o gate "criar").
function _ehAgendaOnline(v) {
  const s = _limpoTxt(v);
  return s === 'agenda online' || s === 'agendaonline' || s.startsWith('agenda online ');
}

function _esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// Cores pra atividade nova criada pelo pet (mesma vibe da paleta da Home).
const _CATCOLORS = ['#a78bfa', '#34d399', '#f472b6', '#60a5fa', '#fbbf24', '#f87171', '#fb923c', '#22d3ee', '#818cf8', '#4ade80'];

// Escolhe um emoji COERENTE pelo nome da atividade (a pessoa troca na Home se não
// gostar). Casa por palavra-chave; cai num 🏷️ genérico se não reconhecer.
const _EMOJI_ATIVIDADE = [
  [/academia|muscula|treino|malha|hipertrofia|gym/, '🏋️'],
  [/corr(er|ida)|cardio|cooper/, '🏃'],
  [/caminh|pedestr/, '🚶'],
  [/pilates|yoga|along|mobilidade|medit(a|ar)/, '🧘'],
  [/nata|nadar|piscina|hidro/, '🏊'],
  [/bike|bicicl|ciclis|pedal|spinning/, '🚴'],
  [/futebol|fute|society/, '⚽'],
  [/basquete|basket/, '🏀'],
  [/v[ôo]lei/, '🏐'],
  [/t[êe]nis/, '🎾'],
  [/luta|boxe|muay|jiu|jitsu|karat|jud[ôo]|taekwon|mma|krav|capoeira/, '🥋'],
  [/dan[çc]a|dan[çc]ar|ballet|zumba/, '💃'],
  [/skate/, '🛹'],
  [/patins|roller|rolimã/, '🛼'],
  [/escalada|escalar|boulder/, '🧗'],
  [/l(er|eitura)|livro|estud(ar|o)|curso|aula|faculdade|prova/, '📚'],
  [/trabalh|escrit[óo]rio|expediente|servi[çc]o/, '💼'],
  [/reuni[ãa]o|meeting|call|c[óo]digo|programa|dev/, '💻'],
  [/dentist/, '🦷'],
  [/m[ée]dic|consult|sa[úu]de|exame|terapia|psic[óo]log|fisio/, '🩺'],
  [/rem[ée]dio|medica|comprimido|farm[áa]cia/, '💊'],
  [/[áa]gua|hidrata|beber/, '💧'],
  [/sono|dormir|soneca|descan/, '😴'],
  [/comida|comer|almo[çc]|jant|caf[ée]|refei|dieta|cozinh/, '🍽️'],
  [/mercado|compras|feira|super/, '🛒'],
  [/limpeza|faxina|arruma|casa|louça|lavar/, '🧹'],
  [/viag|viaj|trip|f[ée]rias/, '✈️'],
  [/trilha|acamp|camping|montanha/, '⛺'],
  [/praia|mar|sol/, '🏖️'],
  [/fam[íi]lia|filho|filha|beb[êe]|esposa|marido|namora/, '👨‍👩‍👧'],
  [/amig|visit|encontr|social/, '🧑‍🤝‍🧑'],
  [/igreja|missa|culto|ora[çc]|f[ée]|deus|b[íi]blia|deus/, '🙏'],
  [/m[úu]sica|violã|guitarr|tocar|banda|cantar/, '🎸'],
  [/jogo|game|videogame|joga/, '🎮'],
  [/foto|fotografia|c[âa]mera/, '📷'],
  [/pintar|desenh|arte|pintura/, '🎨'],
  [/pet|cachorr|c[ãa]o|gato|dog/, '🐕'],
  [/dinheiro|finan[çc]|conta|pagar|banco|boleto/, '💰'],
  [/festa|anivers|comemora/, '🎉'],
  [/beleza|cabelo|sal[ãa]o|unha|maquia/, '💇🏻‍♀️'],
];
function _emojiAtividade(name) {
  const s = _limpoTxt(name);
  for (const [re, emoji] of _EMOJI_ATIVIDADE) if (re.test(s)) return emoji;
  return '🏷️';
}

// Escolhe o turno pelo horário — compara contra nomes armazenados em PT no Firestore
function pickShift(shifts, time) {
  if (!shifts.length) return null;
  if (!time) return shifts[0].id;
  const [h] = time.split(':').map(Number);
  const name = h >= 5 && h < 12 ? 'Manhã' : h >= 12 && h < 19 ? 'Tarde' : 'Noite';
  return (shifts.find(s => s.name === name) || shifts[0]).id;
}

function showCenterToast(message) {
  const el = document.createElement('div');
  el.className = 'pet-center-toast';
  el.textContent = message;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('pet-center-toast-show'));
  setTimeout(() => {
    el.classList.remove('pet-center-toast-show');
    setTimeout(() => el.remove(), 300);
  }, 2200);
}

function cmdAjuda() {
  return t('pet.help');
}

// FAQ: instalar o app + ativar notificações. Pergunta o aparelho (Android/iPhone)
// com botões e explica conforme a escolha. Retorna null (monta a própria mensagem).
function cmdNotificacoesAjuda() {
  const box = document.getElementById('pet-messages');
  if (!box) return '📱 Abra o assistente aqui embaixo pra eu te ajudar com as notificações.';

  addMessage('📱 Qual aparelho você usa? Te explico certinho como garantir os lembretes (som, vibração e banner):', 'bot');

  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot';
  div.innerHTML = `
    <span class="pet-preview-card">
      <button class="pet-reg-btn" data-dev="android">🤖 Android</button>
      <button class="pet-reg-btn" data-dev="ios">🍎 iPhone (iOS)</button>
    </span>`;
  div.querySelector('[data-dev="android"]').addEventListener('click', showAndroidNotifHelp);
  div.querySelector('[data-dev="ios"]').addEventListener('click', showIosNotifHelp);
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  return null;
}

// ── Android ──────────────────────────────────────────────────
function showAndroidNotifHelp() {
  const box = document.getElementById('pet-messages');
  addMessage('🤖 <strong>Android</strong> — antes de tudo: o Falcon já está <strong>instalado</strong> na tela inicial do celular?', 'bot');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot';
  div.innerHTML = `
    <span class="pet-preview-card">
      <button class="pet-reg-btn" data-inst="yes">✅ Já está instalado</button>
      <button class="pet-reg-btn" data-inst="no">📲 Ainda não / não sei</button>
    </span>`;
  div.querySelector('[data-inst="yes"]').addEventListener('click', showAndroidNotifSteps);
  div.querySelector('[data-inst="no"]').addEventListener('click', showAndroidInstallSteps);
  box.appendChild(div); box.scrollTop = box.scrollHeight;
}

function showAndroidInstallSteps() {
  const box = document.getElementById('pet-messages');
  const podeAgora = canInstallApp();

  // Se dá pra instalar com um toque, o BOTÃO vem primeiro. Antes eu despejava
  // o passo a passo do menu do Chrome mesmo tendo o botão logo abaixo — pedir
  // pra pessoa caçar opção em menu quando o app pode se instalar sozinho é
  // trabalho inventado.
  addMessage(podeAgora
    ? '🤖 <strong>Posso instalar agora mesmo</strong><br><br>É só tocar no botão aqui embaixo. 👇'
    : '🤖 <strong>Passo 1 · instalar o app</strong><br><br>' +
      'Por enquanto o Falcon é um web app (logo vira aplicativo). Pra instalar:<br>' +
      '• Menu do Chrome (<strong>⋮</strong> em cima) → <strong>“Instalar app”</strong> ou <strong>“Adicionar à tela inicial”</strong><br>' +
      '• Às vezes tem um ícone de <strong>instalar (⊕ / ↓)</strong> na barra de endereço<br>' +
      '• Ou o menu mostra <strong>“Adicionar ao Início”</strong>', 'bot');

  if (podeAgora && box) {
    const div = document.createElement('div');
    div.className = 'pet-msg pet-msg-bot';
    div.innerHTML = `<span class="pet-preview-card"><button class="pet-reg-btn" id="pet-install-btn">📲 Instalar Falcon agora</button></span>`;
    const b = div.querySelector('#pet-install-btn');
    b.addEventListener('click', async () => {
      b.disabled = true; b.textContent = 'Abrindo…';
      const o = await promptInstallApp();
      b.textContent = o === 'accepted' ? '✅ Instalando!' : '📲 Instalar Falcon agora';
      if (o !== 'accepted') b.disabled = false;
    });
    box.appendChild(div); box.scrollTop = box.scrollHeight;
  } else {
    addMessage('Não achou nenhuma dessas opções? Feche e abra o site de novo — às vezes o Chrome leva alguns segundos pra liberar a opção de instalar.', 'bot');
  }
  setTimeout(() => addMessage('Depois de instalar e abrir pelo ícone novo, me pergunta <strong>“notificação”</strong> de novo e escolha <strong>“Já está instalado”</strong> que te mostro como ativar som, pop-up e vibração. 😉', 'bot'), 450);
}

function showAndroidNotifSteps() {
  addMessage('🤖 <strong>Ativar som, pop-up e vibração</strong><br><br>' +
    '1. Configurações do Android → <strong>Apps → Falcon → Notificações</strong><br>' +
    '2. Abra a categoria <strong>Geral</strong><br>' +
    '3. Ative <strong>Mostrar como pop-up</strong> e <strong>Vibrar</strong><br><br>' +
    'Atalho: segure o dedo numa notificação do Falcon → toque na engrenagem ⚙️ ou em <strong>“Configurações”</strong> → Geral.', 'bot');
}

// ── iPhone ───────────────────────────────────────────────────
function showIosNotifHelp() {
  const box = document.getElementById('pet-messages');
  addMessage('🍎 <strong>iPhone</strong> — antes de tudo: o Falcon já está na <strong>Tela de Início</strong>?', 'bot');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot';
  div.innerHTML = `
    <span class="pet-preview-card">
      <button class="pet-reg-btn" data-inst="yes">✅ Já adicionei</button>
      <button class="pet-reg-btn" data-inst="no">📲 Ainda não / não sei</button>
    </span>`;
  div.querySelector('[data-inst="yes"]').addEventListener('click', showIosInstalledSteps);
  div.querySelector('[data-inst="no"]').addEventListener('click', showIosInstallSteps);
  box.appendChild(div); box.scrollTop = box.scrollHeight;
}

function showIosInstallSteps() {
  addMessage('🍎 <strong>Adicionar à Tela de Início</strong><br><br>' +
    'No iPhone os lembretes só chegam com o app na tela inicial (o Safari sozinho não recebe):<br><br>' +
    '1. Toque em <strong>Compartilhar</strong> (o quadrado com seta ↑) na barra do Safari<br>' +
    '2. Escolha <strong>“Adicionar à Tela de Início”</strong><br>' +
    '3. Abra o Falcon pelo ícone novo e permita as notificações<br><br>' +
    '<small>Precisa de iOS 16.4 ou mais novo.</small>', 'bot');
}

function showIosInstalledSteps() {
  addMessage('🍎 <strong>Tudo certo!</strong><br><br>' +
    'Os lembretes já aparecem como banner e tocam som. Pra ajustar som/estilo: <strong>Ajustes do iPhone → Notificações → Falcon</strong>. A vibração segue os ajustes de toque do próprio iPhone.', 'bot');
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.5: EDIÇÃO E REAGENDAMENTO VIA PET
// ═══════════════════════════════════════════════════════════════

function cleanSearchHint(hint) {
  return hint
    .replace(/\b(de\s+|do\s+|da\s+)?(hoje|aman[hã]|agora|now|today|tomorrow)\b/gi, '')
    .replace(/\b(próxim[ao]\s+)?(seg(unda(-feira)?)?|ter([çc][aã](-feira)?)?|qua(rta(-feira)?)?|qui(nta(-feira)?)?|sex(ta(-feira)?)?|s[aá]b(ado)?|dom(ingo)?)\b/gi, '')
    // (?:^|\s) e não \b, pelo mesmo motivo do extractTime: À não é "letra"
    // para \b, então "às 8" nunca era limpo daqui e sujava a busca por nome.
    .replace(/(?:^|\s)às?\s+\d{1,2}[h:]?\d*/gi, ' ')
    .replace(/(?:^|\s)as\s+\d{1,2}[h:]?\d*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function searchTasksByName(hint, tipo) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const past   = new Date(today); past.setDate(today.getDate() - 3);
  const future = new Date(today); future.setDate(today.getDate() + 14);
  const days = await fetchDaysRange(past, future);
  const q = semAcento(cleanSearchHint(hint));
  const isComp = tipo && /compromisso|commitment/.test(tipo);
  const results = [];
  for (const day of days) {
    for (const task of (day.tasks || [])) {
      if (task.done || task.cancelled) continue;
      if (tipo) {
        if (isComp && task.kind !== 'commitment') continue;
        if (!isComp && task.kind === 'commitment') continue;
      }
      // Acha por título OU descrição: a pessoa lembra da atividade tanto pelo
      // nome quanto pelo detalhe ("o compromisso Startup" = o de descrição
      // Startup). O card de confirmação evita edição errada em falso positivo.
      const alvo = semAcento(`${task.title || ''} ${task.desc || ''}`);
      if (alvo.includes(q)) {
        const [y, m, d] = day.id.split('-').map(Number);
        results.push({ task, dayDocId: day.id, date: new Date(y, m - 1, d) });
      }
    }
  }
  return results;
}

async function cmdEditarNome(nameHint, newName, tipo, textoDia = '') {
  let matches = await searchTasksByName(nameHint, tipo);
  if (!matches.length) { addMessage(t('pet.edit.notfound', { name: nameHint }), 'bot'); return; }
  // Disse o dia ("o de sexta"): fica só com o desse dia, se tiver
  if (textoDia) {
    const alvo = dayId(extractDate(textoDia));
    const doDia = matches.filter(x => x.dayDocId === alvo);
    if (doDia.length) matches = doDia;
  }
  // Repetição: um card só (a próxima), o nome novo vale pras seguintes também
  const vistos = new Set();
  matches = matches.sort((a, b) => a.date - b.date).filter(x => {
    const g = x.task.recurrenceGroupId;
    if (!g) return true;
    if (vistos.has(g)) return false;
    vistos.add(g); return true;
  });
  showEditCard(matches, 'rename', { newName });
}

// Renomeia as próximas repetições (do dia em diante) e o molde da semana, os
// mensais e as regras de repetição. Sem isso o Ritual recriava a tarefa com o
// nome antigo a partir do molde.
async function renomearRepeticoes(tk, data, novo) {
  const titulo = (tk.title || '').trim().toLowerCase(), cat = tk.categoryId || '', grupo = tk.recurrenceGroupId || '';
  const bate = (x) => grupo ? (x.recurrenceGroupId === grupo || x.groupId === grupo)
    : ((x.title || '').trim().toLowerCase() === titulo && (x.categoryId || '') === cat);
  const prof = await getProfile().catch(() => null);
  const tpls = { ...(prof?.weekdayTemplates || {}) };
  const mensais = Array.isArray(prof?.monthlyCommitments) ? prof.monthlyCommitments : [];
  const regras = Array.isArray(prof?.recurrenceRules) ? prof.recurrenceRules : [];
  const noMolde = Object.values(tpls).some(a => Array.isArray(a) && a.some(bate)) || mensais.some(bate) || regras.some(bate);
  if (!grupo && !noMolde) return;   // tarefa avulsa: só ela muda
  const fim = new Date(data); fim.setDate(fim.getDate() + 365);
  const dias = await fetchDaysRange(data, fim);
  for (const d of dias) for (const x of d.tasks || []) {
    if (x.id !== tk.id && !x.done && bate(x)) { try { await updateDayTask(d.id, x.id, { title: novo }); } catch { /* segue */ } }
  }
  const patch = {};
  let mudouTpl = false;
  for (const dow of Object.keys(tpls)) {
    const arr = Array.isArray(tpls[dow]) ? tpls[dow] : [];
    if (arr.some(bate)) { tpls[dow] = arr.map(x => bate(x) ? { ...x, title: novo } : x); mudouTpl = true; }
  }
  if (mudouTpl) patch.weekdayTemplates = tpls;
  if (mensais.some(bate)) patch.monthlyCommitments = mensais.map(x => bate(x) ? { ...x, title: novo } : x);
  if (regras.some(bate)) patch.recurrenceRules = regras.map(x => bate(x) ? { ...x, title: novo } : x);
  if (Object.keys(patch).length) await setProfile(patch);
}

async function cmdEditarHorario(nameHint, afterPara, tipo) {
  const newTime = extractTime(afterPara);
  if (!newTime) { addMessage(t('pet.ask.time.invalid'), 'bot'); return; }
  const matches = await searchTasksByName(nameHint, tipo);
  if (!matches.length) { addMessage(t('pet.edit.notfound', { name: nameHint }), 'bot'); return; }
  showEditCard(matches, 'time', { newTime });
}

async function cmdEditarDescricao(nameHint, newDesc, tipo) {
  const matches = await searchTasksByName(nameHint, tipo);
  if (!matches.length) { addMessage(t('pet.edit.notfound', { name: nameHint }), 'bot'); return; }
  showEditCard(matches, 'desc', { newDesc });
}

async function cmdEditarLembrete(nameHint, tipo, enabled) {
  const matches = await searchTasksByName(nameHint, tipo);
  if (!matches.length) { addMessage(t('pet.edit.notfound', { name: nameHint }), 'bot'); return; }
  showEditCard(matches, 'reminder', { reminderEnabled: enabled });
}

async function cmdEditarRepeticao(nameHint, tipo, recFrag) {
  const matches = await searchTasksByName(nameHint, tipo);
  if (!matches.length) { addMessage(t('pet.edit.notfound', { name: nameHint }), 'bot'); return; }
  showEditCard(matches, 'recur', { recFrag });
}

async function cmdReatgendar(nameHint, afterPara, tipo) {
  const newDate = extractDate(afterPara);
  const newTime = extractTime(afterPara);
  const matches = await searchTasksByName(nameHint, tipo);
  if (!matches.length) { addMessage(t('pet.edit.notfound', { name: nameHint }), 'bot'); return; }
  showEditCard(matches, 'reschedule', { newDate, newTime });
}

// Tarefa ↔ compromisso: "transforma a tarefa academia em compromisso das 18h às 19h".
// Acha a tarefa do usuário (título ou descrição), mostra o card e só grava no
// Confirmar. Compromisso precisa de horário: sem ele, pergunta.
async function converterTipo(c, texto, jaAchada) {
  const quer = c.para === 'commitment' ? 'compromisso' : 'tarefa';
  let match = jaAchada;
  if (!match) {
    let achados = (await searchTasksByName(c.nome)).sort((a, b) => a.date - b.date);
    if (c.temDia && texto) {
      const alvo = dayId(extractDate(texto));
      achados = achados.filter(x => x.dayDocId === alvo);
    }
    // Sem dia dito: a de hoje; senão a próxima; senão a mais recente
    const hoje = dayId(new Date());
    match = achados.find(x => x.dayDocId === hoje)
      || achados.find(x => x.dayDocId > hoje)
      || achados[achados.length - 1];
    // Do mesmo jeito que o "Não encontrei" das atividades de hoje
    if (!match) return `🤔 Não encontrei <b>${_esc(c.nome)}</b> na tua agenda. Me diz o nome exato da tarefa, do jeito que está no app.`;
  }
  const tk = match.task;
  const ehComp = tk.kind === 'commitment';
  if (c.para === 'task') {
    if (!ehComp) return `<b>${_esc(tk.title)}</b> já é tarefa 🙂`;
    showEditCard([match], 'kind', { newKind: 'task' });
    return null;
  }
  const ini = c.ini || (ehComp ? '' : tk.startTime || '');
  if (ehComp && !c.ini) return `<b>${_esc(tk.title)}</b> já é compromisso${tk.startTime ? ` (${tk.startTime}${tk.horaFim ? '–' + tk.horaFim : ''})` : ''} 🙂`;
  if (!ini) {
    convState = { type: 'conv_hora', c, match };
    return `Pra virar ${quer}, <b>${_esc(tk.title)}</b> precisa de horário. Que horas? Ex.: <em>das 14h às 15h</em> ou <em>às 18h</em>.`;
  }
  showEditCard([match], 'kind', { newKind: 'commitment', newTime: ini, horaFim: c.fim || '' });
  return null;
}

function showEditCard(matches, action, payload) {
  const box = document.getElementById('pet-messages');
  if (!box) return;

  function fmtDate(date) {
    const dd  = date.getDate().toString().padStart(2, '0');
    const mm  = (date.getMonth() + 1).toString().padStart(2, '0');
    const dow = new Intl.DateTimeFormat(getLang(), { weekday: 'short' }).format(date);
    return `${dow} ${dd}/${mm}`;
  }

  function applyEdit(match, btn) {
    btn.disabled = true;
    btn.textContent = t('pet.edit.updating');
    const { task, dayDocId, date } = match;
    const reschedCount = (task.rescheduleCount || 0) + 1;

    let p;
    // Como estava antes, pro botão Desfazer
    const antes = { title: task.title, desc: task.desc || '', reminderEnabled: !!task.reminderEnabled, startTime: task.startTime || '',
      horaFim: task.horaFim || null, kind: task.kind || 'task', shiftId: task.shiftId || null,
      rescheduled: !!task.rescheduled, rescheduleCount: task.rescheduleCount || 0 };
    let desfazer = null;
    if (action === 'rename') {
      desfazer = async () => {
        await updateDayTask(dayDocId, task.id, { title: antes.title });
        await renomearRepeticoes(task, date, antes.title).catch(() => {});
        task.title = antes.title;
      };
    } else if (action === 'desc') desfazer = () => updateDayTask(dayDocId, task.id, { desc: antes.desc });
    else if (action === 'reminder') desfazer = () => updateDayTask(dayDocId, task.id, { reminderEnabled: antes.reminderEnabled });
    else if (action === 'time' || (action !== 'recur' && action !== 'kind' && dayId(payload.newDate || date) === dayDocId)) {
      desfazer = () => updateDayTask(dayDocId, task.id, { startTime: antes.startTime, rescheduled: antes.rescheduled, rescheduleCount: antes.rescheduleCount });
    } else if (action === 'kind') {
      desfazer = async () => {
        const v = { kind: antes.kind, startTime: antes.startTime, horaFim: antes.horaFim, shiftId: antes.shiftId };
        await updateDayTask(dayDocId, task.id, v); Object.assign(task, v);
      };
    }
    if (action === 'rename') {
      p = updateDayTask(dayDocId, task.id, { title: payload.newName })
        .then(() => renomearRepeticoes(task, date, payload.newName).catch(e => console.warn('[pet] renomear repetições:', e)))
        .then(() => { task.title = payload.newName; _redesenharTela(); });
    } else if (action === 'desc') {
      p = updateDayTask(dayDocId, task.id, { desc: payload.newDesc });
    } else if (action === 'reminder') {
      p = updateDayTask(dayDocId, task.id, { reminderEnabled: payload.reminderEnabled });
    } else if (action === 'recur') {
      // Liga/troca a repetição da atividade: ancora na data dela, tagueia com um
      // groupId e salva a regra. Mensal+ nasce alfinetada (lembrete).
      const grpId = task.recurrenceGroupId || ('r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
      const rec = { ...payload.recFrag, anchor: dayId(date) };
      if (rec.freq === 'weekly') rec.weekday = date.getDay();
      if (rec.freq === 'monthly' && !rec.lastDayOfMonth && rec.lastWeekday == null) rec.dayOfMonth = date.getDate();
      const pin = rec.freq === 'monthly';
      p = updateDayTask(dayDocId, task.id, { recurrenceGroupId: grpId, ...(pin ? { reminderEnabled: true } : {}) })
        .then(() => salvarRegra({
          groupId: grpId, title: task.title, desc: task.desc || '', kind: task.kind || 'task',
          startTime: task.startTime || '', categoryId: task.categoryId || null, icon: task.icon || '',
          reminderEnabled: pin || !!task.reminderEnabled, ...rec,
        }));
    } else if (action === 'time') {
      p = updateDayTask(dayDocId, task.id, { startTime: payload.newTime, rescheduled: true, rescheduleCount: reschedCount });
    } else if (action === 'kind') {
      // Compromisso: horário de início (e fim, se dito) e o turno pelo horário
      const upd = { kind: payload.newKind };
      p = (async () => {
        if (payload.newKind === 'commitment') {
          upd.startTime = payload.newTime;
          upd.horaFim = payload.horaFim || null;
          const shifts = await getShifts().catch(() => []);
          if (shifts.length) upd.shiftId = pickShift(shifts, payload.newTime);
        }
        await updateDayTask(dayDocId, task.id, upd);
        Object.assign(task, upd);
        _redesenharTela();
      })();
    } else {
      const newDayId = dayId(payload.newDate);
      const newTime  = payload.newTime || task.startTime || '';
      if (newDayId === dayDocId) {
        p = updateDayTask(dayDocId, task.id, { startTime: newTime, rescheduled: true, rescheduleCount: reschedCount });
      } else {
        const { id: _drop, ...rest } = task;
        p = deleteDayTask(dayDocId, task.id).then(() =>
          addDayTask(newDayId, { ...rest, startTime: newTime, rescheduled: true, rescheduleCount: reschedCount, done: false, cancelled: false, order: 0 })
        );
      }
    }

    p.then(() => {
      btn.textContent = t('pet.edit.done');
      btn.classList.add('pet-reg-done');
      if (desfazer) ofereceDesfazer(desfazer);
      showCenterToast(t('pet.edit.done'));
      setPetState('excited');
      setTimeout(() => setPetState('idle'), 1800);
    }).catch(err => {
      btn.disabled = false;
      btn.textContent = '✅ Confirmar';
      console.error('[pet] edit:', err);
    });
  }

  // Cria um card com título descritivo + botão Confirmar separado
  function makeCard(match) {
    const { task, date } = match;
    const card = document.createElement('span');
    card.className = 'pet-preview-card';

    const title = document.createElement('span');
    title.className = 'pet-preview-title';
    const sub   = document.createElement('span');
    sub.className = 'pet-preview-sub';

    if (action === 'rename') {
      title.textContent = `✏️ ${task.title}`;
      sub.textContent   = `→ "${payload.newName}" · ${fmtDate(date)}${task.recurrenceGroupId ? ' e as próximas' : ''}`;
    } else if (action === 'desc') {
      title.textContent = `📝 ${task.title}`;
      sub.textContent   = `descrição → "${payload.newDesc}" · ${fmtDate(date)}`;
    } else if (action === 'reminder') {
      title.textContent = `🔔 ${task.title}`;
      sub.textContent   = `lembrete ${payload.reminderEnabled ? 'ligado' : 'desligado'} · ${fmtDate(date)}`;
    } else if (action === 'recur') {
      title.textContent = `🔁 ${task.title}`;
      const rl = ruleLabel({ ...payload.recFrag, weekday: date.getDay(), dayOfMonth: date.getDate() });
      sub.textContent   = `repetir → ${rl}`;
    } else if (action === 'kind') {
      title.textContent = `${payload.newKind === 'commitment' ? '📌' : '✅'} ${task.title}`;
      const faixa = payload.newKind === 'commitment'
        ? ` · ${payload.newTime}${payload.horaFim ? '–' + payload.horaFim : ''}` : '';
      const de = task.kind === 'commitment' ? 'compromisso' : 'tarefa';
      const para = payload.newKind === 'commitment' ? 'compromisso' : 'tarefa';
      sub.textContent   = `${de === para ? para : de + ' → ' + para} · ${fmtDate(date)}${faixa}`;
    } else if (action === 'time') {
      title.textContent = `⏰ ${task.title}`;
      sub.textContent   = `${fmtDate(date)} · ${task.startTime || '—'} → ${payload.newTime}`;
    } else {
      title.textContent = `📅 ${task.title}`;
      sub.textContent   = `${fmtDate(date)} → ${fmtDate(payload.newDate)}${payload.newTime ? ' · ' + payload.newTime : ''}`;
    }

    const btn = document.createElement('button');
    btn.className   = 'pet-reg-btn';
    btn.textContent = '✅ Confirmar';
    btn.addEventListener('click', () => applyEdit(match, btn));

    card.appendChild(title);
    card.appendChild(sub);
    card.appendChild(btn);
    return card;
  }

  const div = document.createElement('div');
  // pet-msg-stack: empilha os cards na VERTICAL. Sem isso, .pet-msg (flex row)
  // punha um card ao lado do outro, estourando a largura e deslocando a tela.
  div.className = 'pet-msg pet-msg-bot pet-msg-stack';

  if (matches.length > 1) {
    const intro = document.createElement('span');
    intro.className = 'pet-preview-card';
    const introSub = document.createElement('span');
    introSub.className = 'pet-preview-sub';
    introSub.textContent = t('pet.edit.ambiguous', { n: matches.length });
    intro.appendChild(introSub);
    div.appendChild(intro);
  }

  for (const match of matches) div.appendChild(makeCard(match));
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.6: CAIXA DE FERRAMENTAS (LISTAS) VIA PET
// A leitura do pedido fica em pet-listas.js; aqui busca as listas, pergunta
// quando há dúvida e grava só depois do card de confirmação.
// ═══════════════════════════════════════════════════════════════

let _arvore = null, _arvoreEm = 0;
async function arvoreListas(forcar = false) {
  if (forcar || !_arvore || Date.now() - _arvoreEm > 60000) {
    _arvore = await carregarFerramentas();
    _arvoreEm = Date.now();
  }
  return _arvore;
}

// Contexto da conversa: a última lista mostrada ou mexida. "Me mostra a lista
// do mercado" e logo depois "bota leite como feito" = o leite DESSA lista.
// Vale 10 minutos; frase que nomeia outra lista passa por cima.
let _ctxLista = null;
function lembrarLista(grupo, secao) {
  if (grupo) _ctxLista = { grupo: grupo.nome, secaoId: secao?.id || null, em: Date.now() };
}
function alvoDoContexto(arvore) {
  if (!_ctxLista || Date.now() - _ctxLista.em > 10 * 60000) return null;
  const grupo = arvore.find(g => g.nome === _ctxLista.grupo);
  if (!grupo) return null;
  const secao = _ctxLista.secaoId ? grupo.secoes.find(s => s.id === _ctxLista.secaoId) || null : null;
  return { grupo, secao, trechos: [], candidatos: [], doContexto: true };
}

// Depois de gravar: badge da Home e, se a Caixa estiver aberta, avisa pra reabrir
async function aposMudarLista() {
  _arvore = null;
  import('./ferramentas-ui.js').then(m => m.pintarBadgeFerramentas?.()).catch(() => {});
}

// Devolve undefined quando a frase não é sobre listas (o roteador segue).
// Atividades de HOJE da Home no mesmo formato dos itens de lista, pra usar a
// mesma busca por palavras ("marca academia como feita", "fiz a hidratação").
async function candidatosHoje(text, acao) {
  if (acao !== 'marcar' && acao !== 'desmarcar') return [];
  const tasks = await getDayTasks(dayId(new Date())).catch(() => []);
  const pseudo = [{ nome: 'Hoje', soltos: tasks.filter(tk => !tk.cancelled)
    .map(tk => ({ id: tk.id, texto: tk.title || '', feito: !!tk.done, task: tk })), secoes: [] }];
  return PL.acharItens(pseudo, text, {}, acao === 'marcar' ? 'pendentes' : 'feitos').map(x => ({ ...x, hoje: true }));
}

async function tentarLista(text) {
  // "mostra como ficou" logo depois de mexer numa lista: mostra ela de novo
  if (_ctxLista && Date.now() - _ctxLista.em < 10 * 60000 && _ctxLista.em > _ctxPreparo && PP.pedeVerDeNovo(text)) {
    const arvore = await arvoreListas();
    const alvo = alvoDoContexto(arvore);
    if (alvo) return listaVer(arvore, alvo);
  }
  // A lista em si: limpar feitos, renomear/apagar lista, criar grupo
  const est = PL.detectarEstrutura(text);
  if (est) { const r = await listaEstrutura(est, text); if (r !== undefined) return r; }
  const acao = PL.detectarAcao(text);
  if (!acao) return undefined;
  const dica = PL.DICA_LISTA.test(text);
  if (acao === 'somar') return listaSomar(text, dica);
  if (acao === 'ver_prioridades' || acao === 'prioridade' || acao === 'desprioridade') return listaPrioridade(text, acao);
  // "fiz a academia", "marca academia como feita": se bate numa atividade de
  // hoje, marca ela (em vez de registrar outra igual). Vale mesmo com "hoje"
  // na frase; "marca academia amanhã" (sem fiz/feito/check) segue pra agenda.
  const ehConclusao = /\b(fiz|feit[oa]s?|terminei|acabei|conclu\w*|check|desmarc\w*)\b/i.test(text);
  const hoje = ehConclusao ? await candidatosHoje(text, acao) : [];
  if (hoje.length && !dica) {
    let arv = [];
    try { arv = await arvoreListas(); } catch { /* listas são extra aqui */ }
    return listaItemAcao(arv, text, PL.acharAlvo(arv, text), acao, hoje);
  }
  // Sem falar em "lista", só entra se não for agenda nem lembrete
  // (extractDate cai em "hoje" quando não acha data, então aqui é por palavra)
  const temData = /\b(hoje|amanh[ãa]|dia \d|\d{1,2}\/\d{1,2}|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo|semana que vem)/i.test(text);
  if (!dica && (/lembrete|sininho|\bsino\b|notifica|aviso|alarme/i.test(text) || extractTime(text) || temData)) return undefined;
  if (!dica && acao === 'ver') return undefined;   // "qual meu próximo compromisso" etc.

  let arvore;
  try { arvore = await arvoreListas(); }
  catch (err) { console.warn('[pet-listas]', err); return dica ? 'Não consegui abrir tuas listas agora. Tenta de novo daqui a pouco.' : undefined; }

  let alvo = PL.acharAlvo(arvore, text);
  if (!alvo.grupo && !alvo.candidatos.length) alvo = alvoDoContexto(arvore) || alvo;
  const temAlvo = !!(alvo.grupo || alvo.candidatos.length);
  if (!dica) {
    // Sem a palavra "lista": "marca academia" / "bota mercado" continuam sendo
    // agenda. Só vira lista se bater num item que existe (marcar, apagar,
    // editar) ou se nomear a lista E sobrar o que adicionar.
    if (acao === 'adicionar') { if (!temAlvo || !PL.textoParaAdicionar(text, alvo)) return undefined; }
    else if (!PL.acharItens(arvore, acao === 'editar' ? (PL.partesEdicao(text, alvo)?.antigo || '') : text, alvo).length) return undefined;
  }

  switch (acao) {
    case 'ver':       return listaVer(arvore, alvo);
    case 'adicionar': return listaAdicionar(arvore, text, alvo);
    case 'criar':     return listaCriar(arvore, text, alvo);
    case 'editar':    return listaEditar(arvore, text, alvo);
    default:          return listaItemAcao(arvore, text, alvo, acao, hoje);
  }
}

// Limpar feitos, renomear/apagar lista ou grupo, criar grupo. Sempre com card.
// Grupos que vêm com o app (Casa, Pessoal…) não mudam de nome nem se apagam,
// igual na tela.
async function listaEstrutura(est, text) {
  let arvore;
  try { arvore = await arvoreListas(); }
  catch (err) { console.warn('[pet-listas]', err); return 'Não consegui abrir tuas listas agora. Tenta de novo daqui a pouco.'; }
  const nomeDe = (o) => _esc(PL.ondeTexto(o.grupo, o.secao));

  if (est.tipo === 'criarGrupo') {
    if (!est.nome) return 'Qual o nome do grupo? Ex.: <em>"cria o grupo Faculdade"</em>.';
    if (arvore.some(g => _limpoTxt(g.nome) === _limpoTxt(est.nome))) return `Já existe o grupo <strong>${_esc(est.nome)}</strong>.`;
    cardConfirmarLista(`🗂️ Criar o grupo <strong>${_esc(est.nome)}</strong> nos Objetivos?`,
      async () => { await criarGrupo(est.nome); return `Pronto! Pra criar uma lista nele: <em>"cria a lista X no ${_esc(est.nome)}"</em>.`; });
    return null;
  }

  let alvo = PL.acharAlvo(arvore, est.tipo === 'renomear' ? est.antes : text);
  if (!alvo.grupo && !alvo.candidatos.length && est.tipo === 'limpar') alvo = alvoDoContexto(arvore) || alvo;
  // Nome repetido em dois grupos ("Lazer"): pergunta qual e segue com ele
  if (!alvo.grupo && alvo.candidatos.length) {
    addChoices('Qual delas?', alvo.candidatos.map(c => ({ label: PL.ondeTexto(c.grupo, c.secao),
      action: () => { listaEstruturaEm(est, { grupo: c.grupo, secao: c.secao }, arvore); return null; } })));
    return null;
  }

  if (est.tipo === 'limpar') {
    if (alvo.grupo) return listaEstruturaEm(est, alvo, arvore);
    const comFeitos = arvore.filter(g => PL.todosItens([g]).some(x => x.item.feito));
    if (!comFeitos.length) return 'Nenhuma lista tem item feito pra limpar 👍';
    if (est.todas || comFeitos.length === 1) {
      const n = comFeitos.reduce((a, g) => a + PL.todosItens([g]).filter(x => x.item.feito).length, 0);
      cardConfirmarLista(`🧹 Apagar <strong>${n} item(ns) feito(s)</strong> de ${comFeitos.map(g => _esc(g.nome)).join(', ')}?`,
        async () => { for (const g of comFeitos) await limparFeitos(g.nome); return 'Listas limpas 🧹'; });
      return null;
    }
    addChoices('Limpar os feitos de qual grupo?', [
      ...comFeitos.map(g => ({ label: g.nome, action: () => { listaEstruturaEm(est, { grupo: g, secao: null }, arvore); return null; } })),
      { label: 'Todos', action: () => { listaEstrutura({ ...est, todas: true }, text); return null; } },
    ]);
    return null;
  }
  if (!alvo.grupo) {
    // Sem nome de lista conhecido: "apaga a lista X" de uma lista que não existe
    if (!PL.DICA_LISTA.test(text) && !/\bgrupo\b/i.test(text)) return undefined;
    return 'Não achei essa lista 🤔 Diz <em>"quais minhas listas"</em> pra ver os nomes.';
  }
  return listaEstruturaEm(est, alvo, arvore);
}

function listaEstruturaEm(est, alvo, arvore) {
  const { grupo, secao } = alvo;
  const onde = _esc(PL.ondeTexto(grupo, secao));
  if (est.tipo === 'limpar') {
    const feitos = PL.todosItens([grupo], secao ? { grupo, secao } : {}).filter(x => x.item.feito);
    if (!feitos.length) { addMessage(`<strong>${onde}</strong> não tem item feito pra limpar 👍`, 'bot'); return null; }
    lembrarLista(grupo, secao);
    cardConfirmarLista(`🧹 Apagar <strong>${feitos.length} item(ns) feito(s)</strong> de <strong>${onde}</strong>?<br><small>${feitos.slice(0, 6).map(x => '✅ ' + _esc(x.item.texto)).join('<br>')}${feitos.length > 6 ? '<br>…' : ''}</small>`,
      async () => {
        if (secao) for (const x of feitos) await apagarItem(x.item.id);
        else await limparFeitos(grupo.nome);
        return null;
      }, aposMudarLista, () => mostrarListaNaConversa(grupo.nome, secao?.id || null));
    return null;
  }
  if (est.tipo === 'renomear') {
    if (secao) {
      if (grupo.secoes.some(s => s !== secao && _limpoTxt(s.nome) === _limpoTxt(est.novo))) { addMessage(`Já existe <strong>${_esc(est.novo)}</strong> em ${_esc(grupo.nome)}.`, 'bot'); return null; }
      cardConfirmarLista(`✏️ Renomear a lista <strong>${onde}</strong> pra <strong>${_esc(est.novo)}</strong>?`,
        async () => { await renomearSecao(secao.id, est.novo); return 'Renomeada ✏️'; });
      return null;
    }
    if (!grupo.custom) { addMessage(`O grupo <strong>${_esc(grupo.nome)}</strong> vem com o app e não muda de nome. Dá pra renomear as listas dele ou criar um grupo novo: <em>"cria o grupo ${_esc(est.novo)}"</em>.`, 'bot'); return null; }
    if (arvore.some(g => g !== grupo && _limpoTxt(g.nome) === _limpoTxt(est.novo))) { addMessage(`Já existe o grupo <strong>${_esc(est.novo)}</strong>.`, 'bot'); return null; }
    cardConfirmarLista(`✏️ Renomear o grupo <strong>${onde}</strong> pra <strong>${_esc(est.novo)}</strong>?`,
      async () => { await renomearGrupo(grupo.nome, est.novo); return 'Renomeado ✏️'; });
    return null;
  }
  // apagar
  if (secao) {
    const n = secao.itens.length;
    cardConfirmarLista(`🗑️ Apagar a lista <strong>${onde}</strong>?${n ? `<br><small>Os ${n} item(ns) dela vão junto.</small>` : ''}`,
      async () => { await apagarSecao(secao.id); return 'Lista apagada 🗑️'; });
    return null;
  }
  if (!grupo.custom) { addMessage(`O grupo <strong>${_esc(grupo.nome)}</strong> vem com o app e não se apaga. Dá pra apagar uma lista dele: <em>"apaga a lista X"</em>.`, 'bot'); return null; }
  const n = PL.todosItens([grupo]).length;
  cardConfirmarLista(`🗑️ Apagar o grupo <strong>${onde}</strong>?<br><small>${grupo.secoes.length} lista(s) e ${n} item(ns) vão junto.</small>`,
    async () => {
      if (grupo.grupoId) await apagarGrupo(grupo.grupoId, grupo.nome);
      else {   // grupo que só existe pelos itens (sem registro próprio)
        for (const sc of grupo.secoes) await apagarSecao(sc.id);
        for (const it of grupo.soltos) await apagarItem(it.id);
      }
      return 'Grupo apagado 🗑️';
    });
  return null;
}

const _itemLinha = (it) => `${it.feito ? '✅' : '⬜'} ${_esc(it.texto)}`;

// ⭐ Prioridades: ver a ordem, marcar ou tirar um item (com card)
async function listaPrioridade(text, acao) {
  let arvore;
  try { arvore = await arvoreListas(); }
  catch (err) { console.warn('[pet-listas]', err); return 'Não consegui abrir teus objetivos agora. Tenta de novo daqui a pouco.'; }
  const todas = PL.todosItens(arvore).filter(x => x.item.prioridade != null).sort((a, b) => a.item.prioridade - b.item.prioridade);
  const tipo = PL.tipoPrioridade(text);
  if (acao === 'ver_prioridades') {
    const pend = todas.filter(x => !x.item.feito);
    if (!pend.length) return 'Tu ainda não tem prioridades ⭐ Me fala <em>"põe ler nas prioridades de atividade"</em>, <em>"marca o cimento como prioridade"</em> ou toca na ☆ do item nos Objetivos.';
    // Duas listas (Élton, 26/10): 🔥 Atividades e 🛒 Realizar e Comprar
    const cats = await getCategories().catch(() => []);
    const ativ = pend.filter(x => ehPrioAtividade(x.item)), compra = pend.filter(x => !ehPrioAtividade(x.item));
    const virou = (x) => cats.find(c => c.prioItemId === x.item.id);
    const total = compra.reduce((n, x) => n + (valorDoItem(x.item.texto) || 0), 0);
    const partes = [];
    if (tipo !== 'compra') partes.push('🔥 <strong>Atividades</strong><br>' + (ativ.length
      ? ativ.map((x, i) => `${i + 1}. ${_esc(x.item.texto)}${virou(x) ? ' <small>✓ virou atividade</small>' : ''}`).join('<br>')
      : '<small>Nenhuma ainda.</small>'));
    if (tipo !== 'ativ') partes.push(`🛒 <strong>Realizar e Comprar</strong>${total ? ` <small>(${reais(total)})</small>` : ''}<br>` + (compra.length
      ? compra.map((x, i) => `${i + 1}. ${_esc(x.item.texto)} <small>(${_esc(PL.ondeTexto(x.grupo, x.secao))})</small>`).join('<br>')
      : '<small>Nada ainda.</small>'));
    return '⭐ <strong>Tuas prioridades</strong><br>' + partes.join('<br><br>') +
      '<br><small>Pra mudar a ordem: Método Falcon › ⭐ Prioridades, segura o ⠿ e arrasta. Lá, o ➕ Criar atividade põe a atividade no teu Ritual.</small>';
  }
  const ligar = acao === 'prioridade';
  const ondeTipo = tipo === 'ativ' ? '🔥 Atividades' : '🛒 Realizar e Comprar';
  const alvo = PL.acharAlvo(arvore, text);
  const base = ligar ? arvore : arvore.map(g => ({ ...g, soltos: g.soltos.filter(i => i.prioridade != null), secoes: g.secoes.map(s => ({ ...s, itens: s.itens.filter(i => i.prioridade != null) })) }));
  const achados = PL.acharItens(base, text, alvo, ligar ? 'pendentes' : null);
  if (!achados.length) {
    if (!ligar) return 'Esse item não tá nas tuas prioridades 🤔';
    // Não está nos Objetivos: escreve direto na lista de Prioridades dita
    const nome = PL.textoPrioridade(text);
    if (!tipo || !nome) return 'Não achei esse item nos teus Objetivos 🤔 Me diz o nome como tá na lista, ou fala <em>"põe ler nas prioridades de atividade"</em>.';
    cardConfirmarLista(`⭐ Pôr <strong>${_esc(nome)}</strong> nas Prioridades, em <strong>${ondeTipo}</strong>?`,
      async () => { await adicionarPrioridade(nome, tipo === 'ativ'); return tipo === 'ativ'
        ? '⭐ Foi pra 🔥 Atividades. Lá, toca em <b>➕ Criar atividade</b> pra ela entrar no teu Ritual com a meta de quantas vezes.'
        : '⭐ Foi pra 🛒 Realizar e Comprar. O valor tu põe na caixinha + R$ quando pesquisar o preço.'; });
    return null;
  }
  const fazer = (x) => {
    // Disse a lista ("de atividade"/"de compra") e o item está na outra: muda junto
    const mover = ligar && tipo && (tipo === 'ativ') !== ehPrioAtividade(x.item);
    cardConfirmarLista(ligar ? `⭐ Marcar <strong>${_esc(x.item.texto)}</strong> como prioridade${tipo ? `, em <strong>${ondeTipo}</strong>` : ''}?` : `Tirar <strong>${_esc(x.item.texto)}</strong> das prioridades?`,
      async () => {
        if (!ligar || x.item.prioridade == null) await marcarPrioridade(x.item.id, ligar);
        if (mover) await moverPrioridade(x.item.id, tipo === 'ativ');
        return ligar ? '⭐ Foi pras Prioridades. Lá tu arrasta pra pôr no topo o que é mais importante.' : 'Tirei das prioridades 👍';
      });
    return null;
  };
  if (achados.length === 1) return fazer(achados[0]);
  addChoices('Qual deles?', achados.slice(0, 6).map(x => ({ label: x.item.texto.slice(0, 60), action: () => fazer(x) })));
  return null;
}

// Soma os preços escritos nos itens que faltam ("leite R$ 6", "2x R$ 4,50").
// Sem lista citada: todas. Mostra o total por lista e o que ficou sem preço.
async function listaSomar(text, dica) {
  let arvore;
  try { arvore = await arvoreListas(); }
  catch (err) { console.warn('[pet-listas]', err); return dica ? 'Não consegui abrir teus objetivos agora. Tenta de novo daqui a pouco.' : undefined; }
  const alvo = PL.acharAlvo(arvore, text);
  const temAlvo = !!(alvo.grupo || alvo.candidatos.length);
  if (!dica && !temAlvo && !/\b(compr\w*|gast\w*|mercado)\b/i.test(text)) return undefined;
  const lugares = alvo.grupo ? [{ grupo: alvo.grupo, secao: alvo.secao }] : alvo.candidatos.length ? alvo.candidatos : null;
  const itens = (lugares ? lugares.flatMap(l => PL.todosItens(arvore, l)) : PL.todosItens(arvore)).filter(x => !x.item.feito);
  if (alvo.grupo) lembrarLista(alvo.grupo, alvo.secao);
  if (!itens.length) return 'Não tem nada pendente aí pra somar 👍';
  const comPreco = itens.map(x => ({ ...x, valor: valorDoItem(x.item.texto) })).filter(x => x.valor);
  const semPreco = itens.filter(x => !valorDoItem(x.item.texto));
  const dica2 = 'Pra eu somar, escreve o preço no item, tipo <em>leite R$ 6</em> ou <em>2x R$ 4,50 pão</em>. Dá pra editar na tela ou me falar: <em>troca leite por leite R$ 6</em>.';
  if (!comPreco.length) return `Nenhum dos ${itens.length} itens pendentes tem preço ainda 🤔<br>${dica2}`;
  const porLista = new Map();
  for (const x of comPreco) {
    const k = PL.ondeTexto(x.grupo, x.secao);
    porLista.set(k, (porLista.get(k) || 0) + x.valor);
  }
  const total = comPreco.reduce((n, x) => n + x.valor, 0);
  const linhas = [...porLista].map(([k, v]) => `• ${_esc(k)}: <strong>${reais(v)}</strong>`);
  const nomesSem = semPreco.slice(0, 8).map(x => _esc(x.item.texto)).join(', ') + (semPreco.length > 8 ? '…' : '');
  return `💰 Total do que falta: <strong>${reais(total)}</strong> (${comPreco.length} ${comPreco.length === 1 ? 'item' : 'itens'} com preço)` +
    (linhas.length > 1 ? `<br>${linhas.join('<br>')}` : '') +
    (semPreco.length ? `<br><br>⚠️ ${semPreco.length === 1 ? '1 item ficou' : `${semPreco.length} itens ficaram`} de fora por não ter preço: ${nomesSem}.<br>${dica2}` : '');
}

function listaVer(arvore, alvo) {
  if (alvo.grupo) lembrarLista(alvo.grupo, alvo.secao);
  if (alvo.secao) {
    const itens = alvo.secao.itens;
    if (!itens.length) return `📋 <strong>${_esc(PL.ondeTexto(alvo.grupo, alvo.secao))}</strong> está vazia.`;
    return `📋 <strong>${_esc(PL.ondeTexto(alvo.grupo, alvo.secao))}</strong><br>` + itens.map(_itemLinha).join('<br>');
  }
  const pend = (lista) => lista.filter(i => !i.feito).length;
  if (alvo.grupo) {
    const g = alvo.grupo;
    const linhas = g.secoes.map(s => `• ${_esc(s.nome)}: ${pend(s.itens)} pendente(s)`);
    if (g.soltos.length) linhas.unshift(...g.soltos.map(_itemLinha));
    return `📋 <strong>${_esc(g.nome)}</strong><br>` + (linhas.join('<br>') || 'Nada aqui ainda.');
  }
  if (alvo.candidatos.length) {
    addChoices('Qual delas?', alvo.candidatos.map(c => ({
      label: PL.ondeTexto(c.grupo, c.secao), action: () => listaVer(arvore, { grupo: c.grupo, secao: c.secao }),
    })));
    return null;
  }
  const linhas = arvore.map(g => {
    const n = pend(g.soltos) + g.secoes.reduce((a, s) => a + pend(s.itens), 0);
    return `• ${_esc(g.nome)}: ${n} pendente(s)`;
  });
  return '📋 <strong>Tuas listas</strong><br>' + linhas.join('<br>') + '<br><br>Pra ver uma: <em>"o que tem na lista do Mercado"</em>.';
}

// ── Depois de confirmar: mostra o RESULTADO na própria conversa ──
// (Elton: nada de atalho pra outra tela — a lista/dia/perfil aparece no chat,
// com um botão "Ver … completo" que também abre ali mesmo.)
const _LIMITE_CHAT = 8;
const _linhaDestaque = (txt, feito, destaque) => {
  const t = _esc(txt);
  const novo = destaque && _limpoTxt(txt) === _limpoTxt(destaque);
  return `${feito ? '✅' : '⬜'} ${novo ? `<strong>${t}</strong> ✨` : t}`;
};
function _htmlListaChat(titulo, itens, destaque, completa) {
  const pend = itens.filter(i => !i.feito), feitos = itens.filter(i => i.feito);
  if (!itens.length) return { html: `${titulo}<br><em>vazia</em>`, temMais: false };
  if (completa) return { html: titulo + '<br>' + [...pend, ...feitos].map(i => _linhaDestaque(i.texto, i.feito, destaque)).join('<br>'), temMais: false };
  const mostra = pend.slice(0, _LIMITE_CHAT);
  // o item mexido aparece mesmo se já estiver feito (ex.: acabou de marcar)
  const mexido = destaque && feitos.find(i => _limpoTxt(i.texto) === _limpoTxt(destaque));
  const linhas = mostra.map(i => _linhaDestaque(i.texto, false, destaque));
  if (mexido) linhas.push(_linhaDestaque(mexido.texto, true, destaque));
  const resto = [];
  if (pend.length > _LIMITE_CHAT) resto.push(`+${pend.length - _LIMITE_CHAT} pendente(s)`);
  const feitosOcultos = feitos.length - (mexido ? 1 : 0);
  if (feitosOcultos > 0) resto.push(`${feitosOcultos} já feito(s)`);
  return { html: titulo + '<br>' + (linhas.join('<br>') || '<em>tudo feito 🎉</em>') + (resto.length ? `<br><small>${resto.join(' · ')}</small>` : ''), temMais: resto.length > 0 };
}

// Lista (grupo/categoria) do jeito que ficou depois da mudança
async function mostrarListaNaConversa(grupoNome, secaoId, destaque) {
  const arv = await arvoreListas(true);
  const grupo = arv.find(g => g.nome === grupoNome); if (!grupo) return;
  const secao = secaoId ? grupo.secoes.find(s => s.id === secaoId) || null : null;
  const itens = secao ? secao.itens : grupo.soltos;
  const titulo = `📋 <strong>${_esc(PL.ondeTexto(grupo, secao))}</strong> · como ficou`;
  const { html, temMais } = _htmlListaChat(titulo, itens, destaque, false);
  if (!temMais) return addMessage(html, 'bot');
  addChoices(html, [{ label: '📋 Ver lista completa', action: () => _htmlListaChat(`📋 <strong>${_esc(PL.ondeTexto(grupo, secao))}</strong> · completa`, itens, destaque, true).html }]);
}

// Atividades de HOJE (Ritual) depois de marcar/desmarcar uma delas
async function mostrarHojeNaConversa(destaque) {
  const tasks = (await getDayTasks(dayId(new Date())).catch(() => []))
    .filter(tk => !tk.cancelled)
    .sort((a, b) => String(a.startTime || '99').localeCompare(String(b.startTime || '99')));
  const itens = tasks.map(tk => ({ texto: (tk.startTime ? tk.startTime.slice(0, 5) + ' · ' : '') + (tk.title || ''), feito: !!tk.done, _t: tk.title || '' }));
  // destaque compara pelo título (sem a hora na frente)
  const alvo = destaque && itens.find(i => _limpoTxt(i._t) === _limpoTxt(destaque));
  const { html, temMais } = _htmlListaChat('📅 <strong>Teu dia hoje</strong> · como ficou', itens, alvo?.texto, false);
  if (!temMais) return addMessage(html, 'bot');
  addChoices(html, [{ label: '📅 Ver o dia completo', action: () => _htmlListaChat('📅 <strong>Teu dia hoje</strong> · completo', itens, alvo?.texto, true).html }]);
}

// Card de confirmação genérico: resumo + Confirmar/Cancelar. `acao` grava e
// devolve o texto de sucesso.
function cardConfirmarLista(resumo, acao, depois = aposMudarLista, mostrar = null) {
  const box = document.getElementById('pet-messages');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot';
  div.innerHTML = `<span class="pet-preview-card">
      <span class="pet-preview-title">${resumo}</span>
      <button class="pet-reg-btn" data-ok>✅ Confirmar</button>
      <button class="pet-choice-btn" data-nao>Cancelar</button>
    </span>`;
  const ok = div.querySelector('[data-ok]'), nao = div.querySelector('[data-nao]');
  ok.addEventListener('click', async () => {
    ok.disabled = nao.disabled = true; ok.textContent = 'Salvando…';
    try {
      const res = await acao();
      // A ação pode devolver { msg, desfazer } pra oferecer o botão Desfazer
      const msg = res && typeof res === 'object' ? res.msg : res;
      ok.textContent = '✅ Feito'; ok.classList.add('pet-reg-done'); nao.remove();
      depois?.();
      if (msg) addMessage(msg, 'bot');
      if (res && typeof res === 'object' && res.desfazer) ofereceDesfazer(res.desfazer);
      // resultado na conversa (lista/dia/perfil como ficou) — falha aqui não
      // desfaz nada: o dado já foi gravado
      if (mostrar) { try { await mostrar(); } catch (e) { console.warn('[pet-mostrar]', e); } }
    } catch (err) {
      console.error('[pet-listas]', err);
      ok.disabled = nao.disabled = false; ok.textContent = '✅ Confirmar';
      addMessage('Não consegui salvar 😕 ' + _esc(err.message || ''), 'bot');
    }
  });
  nao.addEventListener('click', () => { ok.disabled = nao.disabled = true; nao.textContent = 'Cancelado'; ok.remove(); });
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  return div;
}

// Botão "↩️ Desfazer" logo depois de uma mudança feita pelo Pet: volta como
// estava se ele entendeu errado (pedido do Élton: "pra quando ele faz caca")
function ofereceDesfazer(desfazer) {
  const box = document.getElementById('pet-messages');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot';
  div.innerHTML = `<span class="pet-preview-card"><button class="pet-choice-btn" data-desfazer>↩️ Desfazer</button></span>`;
  const bt = div.querySelector('[data-desfazer]');
  bt.addEventListener('click', async () => {
    bt.disabled = true; bt.textContent = 'Desfazendo…';
    try {
      await desfazer();
      bt.textContent = '↩️ Desfeito';
      _redesenharTela();
      addMessage('Pronto, voltei como estava ↩️', 'bot');
    } catch (err) {
      console.error('[pet-desfazer]', err);
      bt.disabled = false; bt.textContent = '↩️ Desfazer';
      addMessage('Não consegui desfazer 😕 ' + _esc(err.message || ''), 'bot');
    }
  });
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

// Quando falta escolher grupo/categoria: chips com os destinos possíveis
function escolherDestino(arvore, titulo, aoEscolher, candidatos = null) {
  const opcoes = candidatos || arvore.flatMap(g => [{ grupo: g, secao: null }, ...g.secoes.map(s => ({ grupo: g, secao: s }))]);
  addChoices(titulo, opcoes.slice(0, 24).map(o => ({ label: PL.ondeTexto(o.grupo, o.secao), action: () => { aoEscolher(o); return null; } })));
}

// Vários itens numa frase ("aveia, alho e legumes"). Falado sem vírgula
// ("aveia flocão alho legumes pro refogado"), a IA da nuvem separa; sem nuvem,
// separa por vírgula / "e" / "mais".
async function itensParaAdicionar(novo, text) {
  const local = PL.separarItens(novo);
  const palavras = novo.trim().split(/\s+/).length;
  if (palavras >= 4 && PN.nuvemLigada()) {
    const j = await PN.perguntarNuvem({ texto: text }).catch(() => null);
    if (j?.acao === 'lista_adicionar' && Array.isArray(j.itens)) {
      const nuvem = PL.separarItens(j.itens.map(i => String(i).replace(/[<>,;]/g, ' ')).join(', '));
      if (nuvem.length) return nuvem;
    }
  }
  return local.length ? local : [novo];
}

async function listaAdicionar(arvore, text, alvo) {
  const novo = PL.textoParaAdicionar(text, alvo);
  if (!novo) return 'O que eu adiciono? Ex.: <em>"adiciona leite na lista do Mercado"</em>.';
  const itens = await itensParaAdicionar(novo, text);
  const nomes = itens.length > 1 ? `${itens.length} itens` : `<strong>${_esc(itens[0])}</strong>`;
  const confirmar = ({ grupo, secao }) => { lembrarLista(grupo, secao); cardConfirmarLista(
    itens.length > 1
      ? `➕ Adicionar ${itens.length} itens em <strong>${_esc(PL.ondeTexto(grupo, secao))}</strong>?<br>${itens.map(i => `• ${_esc(i)}`).join('<br>')}`
      : `➕ Adicionar <strong>${_esc(itens[0])}</strong> em <strong>${_esc(PL.ondeTexto(grupo, secao))}</strong>?`,
    async () => { for (const i of itens) await adicionarItem(grupo.nome, i, secao?.id || null); return null; },
    aposMudarLista, () => mostrarListaNaConversa(grupo.nome, secao?.id || null, itens[itens.length - 1])); };
  if (alvo.grupo) { confirmar(alvo); return null; }
  escolherDestino(arvore, `Em qual lista eu ponho ${nomes}?`, confirmar, alvo.candidatos.length ? alvo.candidatos : null);
  return null;
}

function listaCriar(arvore, text, alvo) {
  const nome = PL.nomeNovaLista(text, alvo);
  if (!nome) return 'Qual o nome da lista? Ex.: <em>"cria uma lista de Viagem no Pessoal"</em>.';
  const confirmar = (grupo) => {
    if (grupo.secoes.some(s => _limpoTxt(s.nome) === _limpoTxt(nome)))
      return addMessage(`Já existe <strong>${_esc(nome)}</strong> em ${_esc(grupo.nome)}.`, 'bot');
    cardConfirmarLista(`🗂️ Criar a lista <strong>${_esc(nome)}</strong> em <strong>${_esc(grupo.nome)}</strong>?`,
      async () => { await adicionarSecao(grupo.nome, nome); return `Pronto! Agora é só pedir: <em>"adiciona … na lista ${_esc(nome)}"</em>.`; });
  };
  if (alvo.grupo) { confirmar(alvo.grupo); return null; }
  addChoices(`Em qual grupo fica a lista <strong>${_esc(nome)}</strong>?`,
    arvore.map(g => ({ label: g.nome, action: () => { confirmar(g); return null; } })));
  return null;
}

// marcar / desmarcar / apagar um item que já existe. `hoje` = atividades de
// hoje da Home que também bateram (só marcar/desmarcar; apagar é só de lista).
function listaItemAcao(arvore, text, alvo, acao, hoje = []) {
  const filtro = acao === 'marcar' ? 'pendentes' : acao === 'desmarcar' ? 'feitos' : null;
  let daLista = PL.acharItens(arvore, text, alvo, filtro);
  // Contexto é só preferência: se na lista de antes não tem, procura em todas
  if (!daLista.length && alvo.doContexto) { alvo = {}; daLista = PL.acharItens(arvore, text, alvo, filtro); }
  let achados = [...(acao === 'apagar' ? [] : hoje), ...daLista];
  if (achados.length) { const topo = Math.max(...achados.map(x => x.nota)); achados = achados.filter(x => x.nota >= topo - 0.01); }
  if (!achados.length) {
    const todos = PL.acharItens(arvore, text, alvo);
    if (todos.length && acao === 'marcar') return `<strong>${_esc(todos[0].item.texto)}</strong> já está marcado ✅`;
    if (todos.length && acao === 'desmarcar') return `<strong>${_esc(todos[0].item.texto)}</strong> não está marcado.`;
    return 'Não achei esse item pendente nas tuas listas nem nas atividades de hoje. Diz <em>"o que tem na lista do Mercado"</em> pra ver uma lista.';
  }
  const verbo = { marcar: '✅ Marcar', desmarcar: '⬜ Desmarcar', apagar: '🗑️ Apagar' }[acao];
  const onde = (x) => x.hoje
    ? `hoje${x.item.task.startTime ? ' às ' + x.item.task.startTime.slice(0, 5) : ''}`
    : PL.ondeTexto(x.grupo, x.secao);
  const confirmar = (x) => (x.hoje || lembrarLista(x.grupo, x.secao), cardConfirmarLista(
    `${verbo} <strong>${_esc(x.item.texto)}</strong> · ${_esc(onde(x))}?`,
    async () => {
      if (x.hoje) {
        // Atividade física/leitura: a mesma pergunta do Ritual (o que treinou, páginas),
        // já com o que a pessoa falou ("fiz a academia, musculação e luta")
        let registro = {};
        if (acao === 'marcar') {
          const cat = (await getCategories().catch(() => [])).find(c => c.id === x.item.task.categoryId);
          if (TRN.tipoRegistro(cat)) registro = await TRN.perguntarAoConcluir(cat, x.item.task, TRN.lerTreinoFalado(text));
        }
        await updateDayTask(dayId(new Date()), x.item.id, { done: acao === 'marcar', ...(registro.patch || {}) });
        if (registro.msg) return registro.msg;
        if (acao === 'marcar') return x.item.task.kind === 'commitment' ? 'Compromisso cumprido 💪' : 'Boa! Mais uma feita 💪';
        return null;
      }
      if (acao === 'apagar') await apagarItem(x.item.id);
      else await marcarItem(x.item.id, acao === 'marcar');
      return null;
    }, aposMudarLista, () => x.hoje
      ? mostrarHojeNaConversa(x.item.texto)
      : mostrarListaNaConversa(x.grupo.nome, x.secao?.id || null, acao === 'apagar' ? null : x.item.texto)));
  if (achados.length === 1) { confirmar(achados[0]); return null; }
  addChoices('Achei mais de um. Qual?', achados.slice(0, 8).map(x => ({
    label: `${x.item.texto} · ${onde(x)}`, action: () => { confirmar(x); return null; },
  })));
  return null;
}

function listaEditar(arvore, text, alvo) {
  const partes = PL.partesEdicao(text, alvo);
  if (!partes || !partes.novo) return 'Me fala assim: <em>"troca arroz por arroz integral na lista do Mercado"</em>.';
  let achados = PL.acharItens(arvore, partes.antigo, alvo);
  if (!achados.length && alvo.doContexto) achados = PL.acharItens(arvore, partes.antigo, {});
  if (!achados.length) return `Não achei <strong>${_esc(partes.antigo)}</strong> nas tuas listas.`;
  const confirmar = ({ item, grupo, secao }) => (lembrarLista(grupo, secao), cardConfirmarLista(
    `✏️ Trocar <strong>${_esc(item.texto)}</strong> por <strong>${_esc(partes.novo)}</strong> em ${_esc(PL.ondeTexto(grupo, secao))}?`,
    async () => { await editarItem(item.id, partes.novo); return null; },
    aposMudarLista, () => mostrarListaNaConversa(grupo.nome, secao?.id || null, partes.novo)));
  if (achados.length === 1) { confirmar(achados[0]); return null; }
  addChoices('Achei mais de um. Qual?', achados.slice(0, 8).map(x => ({
    label: `${x.item.texto} · ${PL.ondeTexto(x.grupo, x.secao)}`, action: () => { confirmar(x); return null; },
  })));
  return null;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.7: PREPARO FÍSICO VIA PET
// ═══════════════════════════════════════════════════════════════
// Perfil de treino (profile.perfilTreino) e peso/altura/sexo (profile). Quem
// interpreta é o pet-preparo.js; aqui só mostra o card e grava. Medidas da fita
// + fotos ficam na tela (bloco mensal travado), o Pet só leva até lá.
const _rotPreparo = (r) => r.linhas.map(l => '• ' + l).join('<br>');

function botaoIrPreparo(texto) {
  addChoices(texto, [{ label: '💪 Abrir Preparo Físico', action: () => { location.hash = '#/preparo'; return null; } }]);
}

// Contexto: depois de mexer no Preparo, "mostra como ficou" é sobre ele (10 min),
// a não ser que a pessoa tenha mexido numa lista depois.
let _ctxPreparo = 0;
const preparoNoContexto = () => Date.now() - _ctxPreparo < 10 * 60000 && _ctxPreparo > (_ctxLista?.em || 0);

async function tentarPreparo(text) {
  if (PP.querVerPreparo(text)) return verPreparo();
  if (preparoNoContexto() && PP.pedeVerDeNovo(text) && !PP.interpretarPreparo(text)) return verPreparo();
  if (PP.falaDeMedidas(text) && !PP.interpretarPreparo(text)) {
    botaoIrPreparo('As medidas (cintura, braço…) e as fotos ficam juntas num registro por mês, lá na <strong>Composição corporal</strong>. Te levo lá:');
    return null;
  }
  // Data/hora/lembrete = agenda ("treino amanhã às 7"), não perfil.
  if (extractTime(text) || /\blembr/i.test(text)) return undefined;
  const r = PP.interpretarPreparo(text);
  if (!r) return undefined;
  _ctxPreparo = Date.now();
  cardConfirmarLista(`💪 Atualizar teu Preparo Físico?<br>${_rotPreparo(r)}`, async () => {
    if (Object.keys(r.treino).length) await salvarPerfilTreino(r.treino);
    if (Object.keys(r.corpo).length) {
      const { salvarDadosCorpo } = await import('./corpo.js');
      await salvarDadosCorpo(r.corpo);
    }
    _ctxPreparo = Date.now();
    return null;
  }, null, () => addChoices('✅ <strong>Preparo Físico atualizado.</strong>',
    [{ label: '💪 Ver perfil completo', action: () => verPreparo() }]));
  return null;
}

// Junta o patch no perfil de treino salvo e grava
async function salvarPerfilTreino(patch) {
  const { getPerfilTreino } = await import('./perfil-treino-ui.js');
  const atual = getPerfilTreino(await getProfile().catch(() => null));
  const novo = { ...atual, ...patch, freqPorMusculo: { ...atual.freqPorMusculo, ...(patch.freqPorMusculo || {}) } };
  // Mesma regra da tela: músculo não treina mais vezes que os treinos da semana
  for (const k of Object.keys(novo.freqPorMusculo)) novo.freqPorMusculo[k] = Math.min(novo.freqPorMusculo[k], novo.freqSemana, 3);
  await setProfile({ perfilTreino: novo });
}

async function verPreparo() {
  _ctxPreparo = Date.now();
  const prof = await getProfile().catch(() => null);
  const { getPerfilTreino, MUSCULOS } = await import('./perfil-treino-ui.js');
  const pt = getPerfilTreino(prof);
  const mus = MUSCULOS.map(m => `${m.nome} ${pt.freqPorMusculo[m.k] ?? 0}×`).join(', ');
  const corpo = [];
  if (prof?.pesoKg) corpo.push(`Peso <b>${String(prof.pesoKg).replace('.', ',')} kg</b>`);
  if (prof?.alturaCm) corpo.push(`Altura <b>${String(prof.alturaCm / 100).replace('.', ',')} m</b>`);
  return `💪 <strong>Teu Preparo Físico</strong><br>` +
    `• Objetivo: <b>${PP.OBJETIVO_ROTULO[pt.objetivo] || pt.objetivo}</b>${pt.forca ? ' + 💥 Força' : ''}<br>` +
    `• Treinos por semana: <b>${pt.freqSemana}×</b><br>` +
    `• Por músculo: ${mus}<br>` +
    (corpo.length ? `• ${corpo.join(' · ')}<br>` : '• Peso e altura: <em>ainda não informados</em> (ex.: "meu peso é 80 kg")<br>') +
    `<br>Pra mudar, fala: <em>"treino 5 vezes por semana"</em>, <em>"meu objetivo é volume"</em>, <em>"fiquei 2 meses parado"</em>.`;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.8: CHECK-IN — o Pet puxa conversa
// ═══════════════════════════════════════════════════════════════
// Quando o app abre (logado), o pet-checkin.js lista os assuntos pendentes.
// A bolinha vermelha mostra quantos são; ao abrir o chat ele puxa um por vez
// e, depois de cada resposta, já emenda o próximo.
const CK_KEY = 'falcon_pet_checkin';
let _fila = [], _checkinRodou = false, _CK = null, _ckDias = [];

function lerCheckin() { try { return JSON.parse(localStorage.getItem(CK_KEY)) || {}; } catch { return {}; } }
function gravarCheckin(st) { try { localStorage.setItem(CK_KEY, JSON.stringify(st)); } catch { /* sem storage: só não lembra */ } }
const chatAberto = () => !!document.getElementById('pet-chat')?.classList.contains('pet-chat-open');

// Desafios de exercício com corrida por semana em que a pessoa está (pro check-in)
async function _corridasDaSemana() {
  const c = await _carregarDesafios();
  const hoje = _diaDesafio();
  return c.desafios.filter(d => c.sou(d) && !c.M.aindaNaoComecou(d)).map(d => {
    const meus = c.checks.filter(x => x.desafio_id === d.id && x.user_id === c.uid);
    const joined = c.parts.find(x => x.desafio_id === d.id && x.user_id === c.uid)?.joined_at;
    if (c.M.semanaSemCorrida(d, meus, joined, hoje)) return null;   // já perdeu: não cobra mais
    const sem = c.M.corridasDaSemana(d, meus, hoje);
    return sem ? { titulo: d.titulo, falta: sem.falta, troca: sem.troca } : null;
  }).filter(Boolean);
}

async function prepararCheckin() {
  if (_checkinRodou || !String(getLang()).startsWith('pt')) return;
  _checkinRodou = true;
  try {
    _CK = await import('./pet-checkin.js?v=20261214a');
    const agora = Date.now();
    const ontem = new Date(agora - 86400000);
    const [prof, dias] = await Promise.all([
      getProfile().catch(() => null),
      fetchDaysRange(new Date(agora - 60 * 86400000), new Date(agora)),
    ]);
    _ckDias = dias || [];
    const corridas = await _corridasDaSemana().catch(() => []);
    const uber = await _contextoUber(agora).catch(() => null);
    const ctx = { dias, prof, agora, corridas, uber, ontemId: dayId(ontem), hojeId: dayId(new Date(agora)) };
    _fila = _CK.listarPerguntas(ctx, lerCheckin())
      .map(p => ({ ...p, ontemId: dayId(ontem) }));
    agendarFimDoDia(ctx);
    agendarUber(ctx);
    if (!_fila.length) return;
    if (chatAberto()) mostrarCheckin();
    else setBadge(_fila.length);
  } catch (err) {
    console.warn('[pet-checkin]', err);
  }
}

// (14/12) Fechamento da Uber: só na segunda lê as transações (o resto da semana nem busca)
async function _contextoUber(agora) {
  const [PU, TX] = await Promise.all([import('./pet-uber.js?v=20261214f'), import('./transacoes.js')]);
  const hoje = dayId(new Date(agora));
  const txs = await TX.lerTransacoes(dayId(new Date(agora - 35 * 86400000)), hoje);
  if (!PU.horaDeFechar(agora)) return null;
  const { app, noRaioX } = await import('./raio-x.js').then(m => m.lerRaioX().then(d => ({ app: m.usaApp(d), noRaioX: m.temApp(d, PU.CONTA_UBER) }))).catch(() => ({ app: true, noRaioX: false }));
  if (!app) return null;   // (20/12) não marcou no Raio-X que trabalha com aplicativo
  const c = PU.contextoUber(txs, hoje, noRaioX);
  if (!c) return null;
  // Contas pra escolher, se ainda não se sabe em qual banco a Uber paga
  const contas = [...new Set(txs.map(t => t.conta).filter(x => x && !/^(cofre|negocio):/.test(x) && x !== 'invest' && x !== PU.CONTA_UBER && x !== 'Dinheiro'))].slice(0, 5);
  return { ...c, contas, hoje };
}

// Segunda com o app aberto antes das 12h30: às 12h30 o Pet puxa a pergunta da Uber
function agendarUber(ctx) {
  if (!ctx.uber) return;
  const as1230 = new Date(ctx.agora); as1230.setHours(12, 30, 0, 0);
  if (ctx.agora >= as1230.getTime()) return;
  setTimeout(() => {
    const p = _CK.listarPerguntas({ ...ctx, agora: Date.now() }, lerCheckin()).find(x => x.tipo === 'uber');
    if (!p || _fila.some(x => x.tipo === 'uber')) return;
    _fila.unshift({ ...p, ontemId: ctx.ontemId });
    if (chatAberto() && !conversaAtiva()) mostrarCheckin(); else setBadge(_fila.length);
  }, as1230.getTime() - ctx.agora);
}

// Fim do dia: com o app aberto, às 21h o Pet já puxa a nota de hoje (bolinha
// vermelha no Pet, sem notificação). Abrindo o app depois das 21h, ela já vem na fila.
function agendarFimDoDia(ctx) {
  const hoje = new Date(ctx.agora);
  const as21 = new Date(hoje); as21.setHours(_CK.HORA_NOTA_HOJE, 0, 0, 0);
  if (ctx.agora < as21.getTime()) {
    setTimeout(async () => {
      try {
        // Relê o dia de hoje: a nota pode ter sido feita na tela depois que o app abriu
        const atual = await getDay(ctx.hojeId).catch(() => null);
        const dias = ctx.dias.filter(d => d.id !== ctx.hojeId).concat(atual ? [{ ...(ctx.dias.find(d => d.id === ctx.hojeId) || { tasks: [] }), ...atual }] : ctx.dias.filter(d => d.id === ctx.hojeId));
        const p = _CK.listarPerguntas({ ...ctx, dias, agora: Date.now() }, lerCheckin()).find(x => x.tipo === 'nota_hoje');
        if (!p || _fila.some(x => x.tipo === 'nota_hoje')) return;
        _fila.push({ ...p, ontemId: ctx.ontemId });
        if (chatAberto() && !conversaAtiva()) mostrarCheckin(); else setBadge(_fila.length);
      } catch (_) { /* sem check-in: tudo bem */ }
    }, as21.getTime() - ctx.agora);
  }
}

// A fila é montada quando o app abre: até a pergunta aparecer, a nota pode ter
// sido feita na tela (ou pelo Pet). Relê o dia antes de pedir de novo.
async function _notaAindaFalta(p) {
  // Uber: pode ter sido respondida no card do Controle financeiro
  if (p.tipo === 'uber') { try { return !!(await _contextoUber(Date.now())); } catch { return true; } }
  if (p.tipo !== 'nota' && p.tipo !== 'nota_hoje') return true;
  try {
    const dia = await getDay(p.dados?.diaId);
    const n = dia?.dayNote || {};
    const temNota = !!(String(n.prideFail || '').trim() || String(n.improve || '').trim());
    const temSono = !!dia?.sleepTime;
    if (temNota) p.dados = { ...p.dados, semNota: false };
    if (temSono) p.dados = { ...p.dados, semSono: false };
    if (dia?.wakeTime) p.dados = { ...p.dados, semAcordar: false };
    if ((dia?.hydrationMl || 0) > 0) p.dados = { ...p.dados, semAgua: false };
    return !!(p.dados.semNota || p.dados.semSono || p.dados.semAcordar || p.dados.semAgua);
  } catch { return true; }
}

async function mostrarCheckin() {
  let p = _fila.shift();
  while (p && !(await _notaAindaFalta(p))) p = _fila.shift();
  if (!p) { if (!chatAberto()) setBadge(_fila.length); return; }
  if (!p.repetida) {
    const st = lerCheckin();
    st.tipos = { ...(st.tipos || {}), [p.tipo]: { ...(st.tipos?.[p.tipo] || {}), perguntadoEm: Date.now() } };
    gravarCheckin(st);
  }
  if (p.tipo === 'uber') { iniciarConversaUber(p); return; }
  if (p.conversa) { if (p.tipo === 'nota' || p.tipo === 'nota_hoje') iniciarConversaNota(p); else iniciarConversaTreino(p); return; }
  if (p.tipo === 'ontem') { checklistOntem(p); return; }
  addChoices(p.texto, p.botoes.map(b => ({ label: b.label, action: async () => {
    const msg = await responderCheckin(p, b);
    proximoAssunto();
    return msg;
  } })));
}

// Ontem: a pessoa marca quantas quiser NA MESMA mensagem (cada toque marca
// ou desmarca na hora, o botão vira ✔️) e fecha com "Pronto". Sem repetir a pergunta.
function checklistOntem(p) {
  const box = document.getElementById('pet-messages');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot';
  const span = document.createElement('span');
  span.innerHTML = p.texto.replace(/Tu fez alguma\?$/, 'Toca nas que tu fez:').replace(/Tu fez\?$/, 'Toca se tu fez:');
  const lista = document.createElement('div');
  lista.className = 'pet-choices';
  const feitos = new Set();
  const itens = p.botoes.filter(b => b.resp === 'marcar_ontem');
  const nomeDe = (b) => b.label.replace(/^✅\s*/, '');
  let fim;
  const atualizarFim = () => { fim.textContent = feitos.size ? `👍 Pronto (${feitos.size})` : '🙅 Não fiz nenhuma'; };
  for (const b of itens) {
    const btn = document.createElement('button');
    btn.className = 'pet-choice-btn';
    btn.textContent = `⬜ ${nomeDe(b)}`;
    btn.addEventListener('click', async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      const marcar = !feitos.has(b.valor);
      try {
        await updateDayTask(p.ontemId, b.valor, { done: marcar });
        if (marcar) feitos.add(b.valor); else feitos.delete(b.valor);
        btn.textContent = `${marcar ? '✅' : '⬜'} ${nomeDe(b)}`;
        btn.classList.toggle('pet-choice-selected', marcar);
      } catch (_) {
        addMessage('Não consegui marcar agora. Tenta de novo daqui a pouco.', 'bot');
      }
      btn.disabled = false;
      atualizarFim();
    });
    lista.appendChild(btn);
  }
  // Fiz todas: marca o que falta de uma vez e fecha
  if (itens.length > 1) {
    const todas = document.createElement('button');
    todas.className = 'pet-choice-btn';
    todas.textContent = '✅ Fiz todas';
    todas.addEventListener('click', async () => {
      if (todas.disabled) return;
      div.querySelectorAll('.pet-choice-btn').forEach(x => { x.disabled = true; });
      let erro = false;
      for (const b of itens) {
        if (feitos.has(b.valor)) continue;
        try { await updateDayTask(p.ontemId, b.valor, { done: true }); feitos.add(b.valor); }
        catch (_) { erro = true; }
      }
      div.querySelectorAll('.pet-choice-btn').forEach(x => x.classList.add('pet-choice-used'));
      todas.classList.add('pet-choice-selected');
      addMessage(erro ? 'Marquei o que deu, mas algumas não salvaram. Tenta de novo daqui a pouco.'
        : `✅ Marquei as ${feitos.size} coisas de ontem como feito. Mandou bem 💪`, 'bot');
      proximoAssunto();
    });
    lista.appendChild(todas);
  }
  fim = document.createElement('button');
  fim.className = 'pet-choice-btn';
  atualizarFim();
  fim.addEventListener('click', () => {
    div.querySelectorAll('.pet-choice-btn').forEach(x => { x.disabled = true; x.classList.add('pet-choice-used'); });
    fim.classList.add('pet-choice-selected');
    addMessage(feitos.size ? `✅ Marquei ${feitos.size === 1 ? '1 coisa' : `${feitos.size} coisas`} de ontem como feito.` : 'Tranquilo, hoje é outro dia 💪', 'bot');
    proximoAssunto();
  });
  lista.appendChild(fim);
  span.appendChild(lista);
  div.appendChild(span);
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

// Emenda o próximo assunto da fila depois da resposta aparecer
function proximoAssunto() {
  if (_fila.length) setTimeout(() => { if (chatAberto()) mostrarCheckin(); else setBadge(_fila.length); }, 900);
}

function adiarTipos(tipos, dias) {
  const st = lerCheckin();
  st.tipos = { ...(st.tipos || {}) };
  for (const tp of tipos) st.tipos[tp] = { ...(st.tipos[tp] || {}), adiadoAte: Date.now() + dias * 86400000 };
  gravarCheckin(st);
}

async function responderCheckin(p, b) {
  switch (b.resp) {
    case 'depois': {
      const st = lerCheckin();
      st.tipos = { ...(st.tipos || {}), [p.tipo]: { ...(st.tipos?.[p.tipo] || {}), adiadoAte: Date.now() + _CK.ADIA[p.tipo] * 86400000 } };
      gravarCheckin(st);
      return 'Combinado, deixo isso pra depois 👍';
    }
    case 'corrida_passos': {
      const P = await import('./desafios-prova.js');
      P.passoAPassoCorrida();
      return 'Abri o passo a passo da corrida 🏃 Bora!';
    }
    case 'nao_marco':
      return 'Beleza! Pra marcar rápido, é só me falar <em>"fiz a academia"</em> que eu marco pra ti.';
    case 'parei':
      await salvarPerfilTreino({ pausa: 'menos1m' });
      return '⏸️ Anotei no teu perfil que tu tá parado. A volta começa mais leve, e quando quiser recomeçar é só agendar o treino comigo 💪';
    case 'diminui':
      await salvarPerfilTreino({ freqSemana: b.valor });
      return `📉 Atualizei teu perfil pra <strong>${b.valor}× por semana</strong>. Melhor um ritmo que tu mantém do que um que fica só no papel.`;
    case 'marcar_ontem': {
      await updateDayTask(p.ontemId, b.valor, { done: true });
      // Sobrou mais coisa de ontem? Pergunta de novo só com o que falta
      const resto = p.botoes.filter(x => x.resp === 'marcar_ontem' && x.valor !== b.valor);
      if (resto.length) _fila.unshift({ ...p, repetida: true, texto: 'Mais alguma de ontem?',
        botoes: [...resto, { label: '👍 Só essa', resp: 'so_essa' }] });
      return `✅ Marquei <strong>${_esc(b.label.replace(/^✅\s*/, ''))}</strong> como feito ontem.`;
    }
    case 'nao_fiz':
      return 'Tranquilo, hoje é outro dia 💪';
    case 'so_essa':
      return 'Fechado 👍';
    default:
      return null;
  }
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.9: CONVERSA GUIADA — entende a resposta no contexto
// ═══════════════════════════════════════════════════════════════
// Quando o Pet pergunta algo ("vi 1 treino, o que rolou?"), a próxima frase é
// RESPOSTA. Fora de contexto, "só fiz um na terça" não quer dizer nada; aqui
// quer dizer "faltei". Ele entende, pergunta o PORQUÊ (sem julgar) e só então
// age: ajusta o plano, marca o que ficou sem marcar, para de cobrar…
// Botão e texto livre caem no mesmo passo (PASSOS). Um passo devolve
// undefined quando a frase não é resposta: se parecer comando, a conversa sai
// e o roteador normal assume; senão o Pet pergunta de novo, mais curto.
let _conversa = null;   // { passo, dados, em, texto, botoes, curta, tentativas }
const CONVERSA_MS = 15 * 60000;
const CMD_RE = /^(marca\w*|agenda\w*|registra\w*|adiciona\w*|coloca|apaga\w*|remove\w*|desmarca\w*|edita\w*|reagenda\w*|mostra\w*|qual|quais|quanto|quantos|quando|cria\w*|abre|ajuda|lembra\w*|me lembra|o que)\b/i;
const pareceComando = (text) => !!text && (CMD_RE.test(String(text).trim()) || PL.DICA_LISTA.test(text) || !!PP.interpretarPreparo(text));
const diz = (html) => addMessage(html, 'bot');
const BT = (id, label) => ({ id, label });

function conversaAtiva() {
  if (_conversa && Date.now() - _conversa.em > CONVERSA_MS) _conversa = null;
  return !!_conversa;
}

// Faz a pergunta e guarda em que passo a conversa está
function perguntar(passo, texto, botoes, dados, curta = null) {
  _conversa = { passo, dados, em: Date.now(), texto, botoes, curta, tentativas: 0 };
  addChoices(texto, botoes.map(b => ({ label: b.label, action: () => continuarConversa(null, b.id, passo) })));
  return null;
}

function encerrarConversa(msg) {
  _conversa = null;
  proximoAssunto();
  return msg;
}

// Texto livre (texto) ou botão (id). Botão de uma pergunta antiga não faz nada.
async function continuarConversa(texto, id = null, passoBotao = null) {
  if (!conversaAtiva() || (passoBotao && _conversa.passo !== passoBotao)) return passoBotao ? null : undefined;
  const c = _conversa;
  c.em = Date.now();
  const r = await PASSOS[c.passo]({ id, texto: texto || '' }, c.dados);
  if (r !== undefined) return r;
  if (pareceComando(texto) || (texto && ehPedido(texto))) { _conversa = null; return undefined; }   // era comando/pedido novo
  // As regras não pegaram: a IA na nuvem lê a resposta e escolhe o botão certo
  if (texto && PN.nuvemLigada()) {
    const j = await PN.perguntarNuvem({
      texto, pergunta: String(c.curta || c.texto).replace(/<[^>]+>/g, ''),
      opcoes: c.botoes.map(b => ({ id: b.id, label: b.label })),
    });
    if (_conversa !== c) return null;   // a conversa mudou enquanto esperava
    if (j?.opcao && c.botoes.some(b => b.id === j.opcao)) {
      if (j.resposta) diz(_esc(String(j.resposta).slice(0, 160)));
      return PASSOS[c.passo]({ id: j.opcao, texto }, c.dados);
    }
    // A IA disse que não é resposta à pergunta (é outro pedido): sai da conversa
    if (j && j.acao !== 'responder_pergunta') {
      _conversa = null;
      // Frase falada: a IA entende o pedido direto (o regex costuma pegar só um pedaço)
      const n = await entenderNaNuvem(texto);
      if (n !== 'fora' && n !== undefined) return n;
      // Nem resposta nem pedido do app: não chuta, volta pra conversa e pergunta
      _conversa = c;
    }
  } else if (texto) {
    // Sem nuvem: se o classificador reconhece um pedido do app, também sai
    try {
      const rc = (await classificador())(texto);
      if (rc.entendeu && rc.intencao !== 'fora') { _conversa = null; return undefined; }
    } catch { /* sem classificador: segue perguntando */ }
  }
  if (PADRAO_PASSO[c.passo]) return PASSOS[c.passo]({ id: PADRAO_PASSO[c.passo], texto }, c.dados);
  if (++c.tentativas >= 2) {
    if (texto) anotarNoDiario(texto, 'nao_entendi');
    return encerrarConversa(NAO_CONSIGO_AINDA);
  }
  addChoices(`Não peguei bem 😅 ${c.curta || c.texto}`, c.botoes.map(b => ({ label: b.label, action: () => continuarConversa(null, b.id, c.passo) })));
  return null;
}

// ─── Treino: dados de apoio ──────────────────────────────────
async function freqAtual(d) {
  if (!d.f) {
    const { getPerfilTreino } = await import('./perfil-treino-ui.js');
    d.f = getPerfilTreino(await getProfile().catch(() => null)).freqSemana || 3;
  }
  return d.f;
}

const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const DOW_FALA = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const dataDoId = (id) => { const [y, m, d] = String(id).split('-').map(Number); return new Date(y, m - 1, d); };
const rotuloTreino = (x) => { const dt = dataDoId(x.dia); return `${x.title} · ${DOW[dt.getDay()]} ${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`; };

// Treinos agendados nos últimos 14 dias que ficaram sem marcar
function treinosSemMarcar() {
  const limite = dayId(new Date(Date.now() - 14 * 86400000));
  const out = [];
  for (const dia of _ckDias) {
    if (dia.id < limite) continue;
    for (const t of dia.tasks || []) {
      if (!t.done && !t.cancelled && _CK?.TREINO_RE.test(t.title || '')) out.push({ dia: dia.id, id: t.id, title: t.title });
    }
  }
  return out.slice(-6);
}

// Média de sono (min) das últimas noites registradas, ou null
function mediaSono() {
  const porId = new Map(_ckDias.map(d => [d.id, d]));
  const noites = [];
  for (const dia of _ckDias.slice(-8)) {
    const antes = new Date(dataDoId(dia.id).getTime() - 86400000);
    const dorme = porId.get(dayId(antes))?.sleepTime;
    const mins = dia.wakeTime && dorme ? sleepDuration(dorme, dia.wakeTime) : 0;
    if (mins > 0) noites.push(mins);
  }
  return noites.length >= 2 ? Math.round(noites.reduce((a, b) => a + b, 0) / noites.length) : null;
}

// Guarda o motivo (profile.extra.faltas, últimas 20) e devolve quantas vezes o
// mesmo motivo já tinha aparecido nos últimos 30 dias
async function registrarFalta(motivo, texto) {
  try {
    const prof = await getProfile().catch(() => null);
    const faltas = Array.isArray(prof?.faltas) ? prof.faltas : [];
    const desde = Date.now() - 30 * 86400000;
    const antes = faltas.filter(x => x.motivo === motivo && new Date(x.em).getTime() >= desde).length;
    faltas.push({ em: new Date().toISOString(), motivo, texto: String(texto || '').slice(0, 140) });
    await setProfile({ faltas: faltas.slice(-20) });
    return motivo === 'outro' ? 0 : antes;
  } catch (err) {
    console.warn('[pet-conversa] falta', err);
    return 0;
  }
}

function opcoesFreq(f, comManter) {
  const ops = [f - 1, f - 2].filter(n => n >= 1).map(n => BT(String(n), `📉 ${n}× por semana`));
  return comManter ? [BT('manter', `💪 Manter ${f}×`), ...ops] : [...ops, BT(String(Math.min(7, f + 1)), `📈 ${Math.min(7, f + 1)}× por semana`)];
}

async function salvarNovaFreq(d, n) {
  const f = await freqAtual(d);
  if (n === f) return encerrarConversa(`Fechado, o plano segue <strong>${f}× por semana</strong> 💪 Tô contigo.`);
  await salvarPerfilTreino({ freqSemana: n });
  return encerrarConversa(n < f
    ? `📉 Atualizei teu perfil pra <strong>${n}× por semana</strong>. Melhor um ritmo que tu mantém do que um que fica só no papel. Quando ficar fácil, a gente sobe de novo.`
    : `📈 Atualizei teu perfil pra <strong>${n}× por semana</strong>. Bora! 💪`);
}

// ─── Treino: início (vem do check-in "ritmo" ou "parou") ─────
function iniciarConversaTreino(p) {
  const dados = { tipo: p.tipo, f: p.dados?.f, feitos: p.dados?.feitos };
  if (p.tipo === 'parou') {
    return perguntar('plano', p.texto,
      [BT('parou', '⏸️ Dei uma parada'), BT('esqueci', '✍️ Treinei, só não marquei'), BT('depois', '⏰ Depois')],
      dados, 'Tu deu uma parada ou só não tá marcando?');
  }
  return perguntar('plano', p.texto,
    [BT('faltou', '🙋 Faltei alguns'), BT('mudou', '📉 Mudei o plano'), BT('esqueci', '✍️ Treinei, só não marquei'), BT('depois', '⏰ Depois')],
    dados, 'Tu faltou alguns treinos, mudou o plano ou só não marcou?');
}

// Se a pessoa já disse o motivo junto ("faltei porque tava cansado"), não pergunta de novo
function perguntarMotivo(d, texto, pergunta) {
  const m = texto ? PC.motivoFalta(texto) : null;
  if (m) return tratarMotivo(d, m, texto);
  return perguntar('motivo', pergunta,
    [...Object.entries(PC.MOTIVOS).map(([k, v]) => BT(k, v.label)), BT('outro', '🤷 Outro')],
    d, 'O que fez tu faltar? Rotina, cansaço, preguiça, dor… sem julgamento.');
}

async function tratarMotivo(d, m, texto) {
  const f = await freqAtual(d);
  const antes = await registrarFalta(m, texto);
  const repete = antes >= 1 ? `É a ${antes + 1}ª vez no último mês que ${PC.MOTIVOS[m].nome} atrapalha. ` : '';
  switch (m) {
    case 'rotina':
      return perguntar('ajuste',
        `${repete}Rotina mudou, acontece. Melhor um plano que cabe na tua vida do que um que fica no papel. Quantas vezes por semana cabem agora?`,
        [...opcoesFreq(f, true), BT('so_semana', '🗓️ Foi só essa semana')], d,
        'Quantas vezes por semana cabem na tua rotina agora?');
    case 'cansaco': {
      const sono = mediaSono();
      const fmt = sono ? `${Math.floor(sono / 60)}h${String(sono % 60).padStart(2, '0')}` : '';
      const txtSono = !sono
        ? 'Não tenho teu sono anotado; se tu registrar a hora que dorme e acorda, eu te aviso quando ele tiver atrapalhando.'
        : sono < 420
          ? `Tua média de sono nos últimos dias foi <strong>${fmt}</strong>, abaixo das 7h. Isso derruba o treino; vale priorizar dormir mais essa semana.`
          : `Tua média de sono nos últimos dias foi <strong>${fmt}</strong>, então parece mais o dia puxado do que o sono.`;
      return perguntar('ajuste',
        `Cansaço pesa mesmo. ${txtSono} Num dia cansado, um treino mais curto ou mais leve vale mais que nenhum. ${repete}Quer manter o plano?`,
        [BT('manter', `💪 Manter ${f}×`), ...(f > 1 ? [BT(String(f - 1), `📉 Baixar pra ${f - 1}×`)] : [])], d,
        `Quer manter ${f}× por semana ou baixar um pouco?`);
    }
    case 'preguica':
      return perguntar('agendar',
        `Valeu pela sinceridade, acontece com todo mundo 🙂 O segredo é não depender da vontade: treino com dia e hora marcados vira compromisso. ` +
        (repete ? `${repete}Talvez ${f}× esteja puxado agora; baixar um pouco por um tempo ajuda a criar o hábito. ` : '') +
        'Quer que eu agende o próximo treino?',
        [BT('agendar', '📅 Agenda pra amanhã'), ...(repete && f > 1 ? [BT(String(f - 1), `📉 Baixar pra ${f - 1}×`)] : []), BT('nao', '💪 Deixa comigo')], d,
        'Quer que eu agende o próximo treino pra amanhã?');
    case 'saude':
      adiarTipos(['ritmo', 'parou'], 14);
      return encerrarConversa(`Saúde primeiro 🙏 Nada de forçar com dor. ${repete}Vou parar de te cobrar treino pelas próximas 2 semanas. Se não melhorar, vale procurar um médico ou fisio, e na volta começa mais leve.`);
    case 'imprevisto':
      return encerrarConversa(`${repete}Imprevisto acontece, não muda nada no plano 👊 ${repete ? 'Se tá acontecendo direto, vale deixar um dia de folga na semana pra encaixar o treino que caiu. ' : ''}Semana que vem é vida normal: ${f}× por semana.`);
    default:
      return perguntar('ajuste', `Entendi, obrigado por me contar 🙂 Quer manter teu plano de <strong>${f}× por semana</strong> ou ajustar?`,
        opcoesFreq(f, true), d, `Quer manter ${f}× por semana ou ajustar?`);
  }
}

// "Treinei, só não marquei": mostra os treinos sem marcar pra marcar ali mesmo
function passoMarcar(d, primeira, pergunta = null) {
  d.pendentes = d.pendentes || treinosSemMarcar();
  const lista = d.pendentes;
  if (!lista.length) {
    return encerrarConversa(primeira
      ? 'Beleza! Não achei treino agendado sem marcar nos últimos dias. Pra marcar rápido, é só me falar <em>"fiz a academia"</em> logo depois do treino 💪'
      : 'Pronto, tudo marcado 💪 Pra próxima, é só me falar <em>"fiz a academia"</em> logo depois do treino.');
  }
  return perguntar('marcar',
    pergunta || (primeira ? 'Beleza! Achei estes treinos agendados que ficaram sem marcar. Quais tu fez?' : 'Mais algum?'),
    [...lista.map(x => BT(`${x.dia}|${x.id}`, `✅ ${rotuloTreino(x)}`)), ...(lista.length > 1 ? [BT('todos', '✅ Todos')] : []), BT('pronto', '👍 Pronto')],
    d, 'Quais desses tu fez? Pode falar o dia, tipo "o de terça".');
}

// ─── Treino: substituir dia e mudar só aquela semana ─────
// "vou compensar o treino de ontem na sexta" (substituição, seja qual for o
// motivo) e "semana passada o karate foi segunda, quarta e sexta": a pessoa
// explica o que aconteceu e o Pet ajusta a agenda, sem mexer no modelo da semana.
async function ajustesDeTreino(d, texto) {
  if (!texto) return undefined;
  const mud = PC.mudancaSemana(texto);
  if (mud) { const r = await moverSemana(d, mud, texto); if (r !== undefined) return r; }
  const comp = PC.compensacao(texto);
  if (comp) { const r = await compensarTreino(d, comp, texto); if (r !== undefined) return r; }
  return undefined;
}

const _hoje0 = () => { const h = new Date(); h.setHours(0, 0, 0, 0); return h; };
const _maisDias = (dt, n) => { const x = new Date(dt); x.setDate(x.getDate() + n); return x; };
// 'ontem' / 'hoje' / dia da semana (o último que passou)
function _diaPassado(o) {
  const h = _hoje0();
  if (o === 'hoje') return h;
  if (o === 'ontem') return _maisDias(h, -1);
  if (o === 'anteontem') return _maisDias(h, -2);
  return _maisDias(h, -(((h.getDay() - o) + 7) % 7 || 7));
}
// 'amanha' / dia da semana (o próximo que vem)
function _diaFuturo(o) {
  const h = _hoje0();
  if (o === 'amanha') return _maisDias(h, 1);
  return _maisDias(h, ((o - h.getDay()) + 7) % 7 || 7);
}
// Cópia da tarefa pra outro dia, fora da repetição (o modelo da semana não muda)
const _copiaAvulsa = (tk) => {
  const { id: _i, movedTo: _m, rescheduled: _r, rescheduleCount: _c, recurrenceGroupId: _g, recurrenceType: _t, ...resto } = tk;
  return resto;
};
// Tira dos pendentes da conversa o que já foi resolvido
function _tirarPendentes(d, fn) {
  d.pendentes = (d.pendentes || treinosSemMarcar()).filter(x => !fn(x));
}

// O Pet NÃO adivinha (Élton, 14/10): antes de mexer na agenda ele diz como
// entendeu e pergunta. "Não" → pede pra explicar de outro jeito; na 2ª vez
// diz que não entendeu e anota no Diário do Pet pra aprender.
function confirmarEntendimento(d, resumo, executar, texto, voltar) {
  d.confirmar = { executar, texto, voltar };
  return perguntar('confirmar', `Deixa eu ver se entendi: ${resumo}<br>Tá certo?`,
    [BT('sim', '✅ Isso'), BT('nao', '🤔 Não é isso')], d, 'Entendi certo? É isso?');
}

const NAO_CONSIGO_AINDA = 'Essa é uma função que eu não consigo fazer no momento, mas anotei aqui 📝 Enquanto isso, dá pra fazer direto na tela.';

function naoEntendiNaConversa(d, texto) {
  d.naoEntendi = (d.naoEntendi || 0) + 1;
  if (d.naoEntendi >= 2) {
    anotarNoDiario(texto, 'nao_entendi');
    return encerrarConversa(NAO_CONSIGO_AINDA);
  }
  return null;
}

async function compensarTreino(d, comp, texto) {
  if (comp.origem == null) return undefined;
  const origem = _diaPassado(comp.origem), oid = dayId(origem);
  const quando = typeof comp.origem === 'string' ? comp.origem : rotData(origem);
  const dia = (await fetchDaysRange(origem, origem).catch(() => []))[0];
  let treinos = (dia?.tasks || []).filter(t => !t.done && !t.cancelled && _CK?.TREINO_RE.test(t.title || ''));
  const citados = treinos.filter(t => semAcento(texto).includes(semAcento(t.title || '')));
  if (citados.length) treinos = citados;
  if (!treinos.length) return undefined;   // nada a passar: segue o fluxo normal
  const novo = _diaFuturo(comp.destino), nid = dayId(novo);
  const nomes = treinos.map(t => `<strong>${_esc(t.title)}</strong>`).join(' e ');
  const executar = async () => {
    const destino = (await fetchDaysRange(novo, novo).catch(() => []))[0];
    for (const tk of treinos) {
      // O dia novo já tem esse treino: não duplica, só risca a original
      const jaTem = (destino?.tasks || []).some(t => !t.cancelled && semAcento(t.title || '') === semAcento(tk.title || ''));
      await updateDayTask(oid, tk.id, { cancelled: true, movedTo: nid });
      if (!jaTem) await addDayTask(nid, { ..._copiaAvulsa(tk), done: false, cancelled: false, rescheduled: true, rescheduleCount: (tk.rescheduleCount || 0) + 1, order: 0 });
    }
    const la = typeof comp.origem === 'string' ? quando.charAt(0).toUpperCase() + quando.slice(1) : `Na ${quando}`;
    diz(`👊 Passei ${nomes} de ${_esc(quando)} pra <strong>${rotData(novo)}</strong>. ${_esc(la)} fica riscado como transferido.`);
    const ids = new Set(treinos.map(t => t.id));
    _tirarPendentes(d, x => x.dia === oid && ids.has(x.id));
    if (!d.pendentes.length) return encerrarConversa('Pra próxima, é só me falar <em>"fiz a academia"</em> logo depois do treino 💪');
    return passoMarcar(d, false, 'E estes outros, tu fez?');
  };
  return confirmarEntendimento(d, `tu quer passar ${nomes} de ${_esc(quando)} pra <strong>${rotData(novo)}</strong> (substituição).`,
    executar, texto, () => passoMarcar(d, true, 'Beleza, me explica de outro jeito: quais treinos tu fez ou quer passar pra outro dia?'));
}

// "Semana passada o karate foi segunda, quarta e sexta": naquela semana o
// treino vai pros dias falados e fica feito; o que estava nos outros dias fica
// riscado (transferido). Só aquela semana: as cópias saem da repetição.
async function moverSemana(d, mud, texto) {
  const h = _hoje0();
  let seg = _maisDias(h, -((h.getDay() + 6) % 7));
  if (mud.semana === 'passada') seg = _maisDias(seg, -7);
  if (mud.semana === 'retrasada') seg = _maisDias(seg, -14);
  const dom = _maisDias(seg, 6);
  const dias = await fetchDaysRange(seg, dom).catch(() => []);
  const tn = semAcento(texto);
  const titulos = [...new Set(dias.flatMap(x => (x.tasks || []).map(t => t.title)).filter(Boolean))];
  const titulo = titulos.filter(ti => tn.includes(semAcento(ti))).sort((a, b) => b.length - a.length)[0];
  if (!titulo) return undefined;
  const mesmo = (t) => !t.cancelled && semAcento(t.title || '') === semAcento(titulo);
  const doDia = (id) => (dias.find(x => x.id === id)?.tasks || []).filter(mesmo);
  const alvos = mud.dias.map(dw => _maisDias(seg, (dw + 6) % 7)).filter(x => x <= h).sort((a, b) => a - b);
  if (!alvos.length) return undefined;
  const alvoIds = alvos.map(dayId);
  const sobras = [];
  for (const x of dias) if (!alvoIds.includes(x.id)) for (const t of doDia(x.id)) if (!t.done) sobras.push({ dia: x.id, tk: t });
  const modelo = sobras[0]?.tk || dias.flatMap(x => doDia(x.id))[0];
  if (!modelo) return undefined;
  const semana = mud.semana === 'essa' ? 'dessa semana' : mud.semana === 'retrasada' ? 'da semana retrasada' : 'da semana passada';
  const lista = alvos.map(rotData);
  const txtDias = lista.length > 1 ? `${lista.slice(0, -1).join(', ')} e ${lista[lista.length - 1]}` : lista[0];
  const executar = async () => {
    const resto = [...sobras];
    for (const aid of alvoIds) {
      const ja = doDia(aid)[0];
      if (ja) { if (!ja.done) await updateDayTask(aid, ja.id, { done: true }); continue; }
      const orig = resto.shift();
      if (orig) await updateDayTask(orig.dia, orig.tk.id, { cancelled: true, movedTo: aid });
      await addDayTask(aid, { ..._copiaAvulsa(orig?.tk || modelo), done: true, cancelled: false, order: 0 });
    }
    // Sobrou dia antigo sem par: naquela semana ele não aconteceu
    for (const o of resto) await updateDayTask(o.dia, o.tk.id, { cancelled: true });
    diz(`✅ Fechado: <strong>${_esc(titulo)}</strong> ${semana} ficou ${txtDias}, tudo feito. Teu modelo da semana segue igual.`);
    const ini = dayId(seg), fim = dayId(dom);
    _tirarPendentes(d, x => x.dia >= ini && x.dia <= fim && semAcento(x.title || '') === semAcento(titulo));
    if (!d.pendentes.length) return encerrarConversa('Pra próxima, é só me falar <em>"fiz a academia"</em> logo depois do treino 💪');
    return passoMarcar(d, false, 'E estes outros, tu fez?');
  };
  return confirmarEntendimento(d,
    `<strong>${_esc(titulo)}</strong> ${semana} foi ${txtDias}, e tu fez todos. Mudou só naquela semana, o modelo da semana fica igual.`,
    executar, texto, () => passoMarcar(d, true, 'Beleza, me explica de outro jeito: quais treinos tu fez e em que dia?'));
}

// Resposta que ninguém entendeu, num passo onde qualquer coisa vale: usa esta opção
const PADRAO_PASSO = { motivo: 'outro' };

const PASSOS = {
  // "Mudou o plano, faltou ou não marcou?"
  async plano({ id, texto }, d) {
    if (!id) { const a = await ajustesDeTreino(d, texto); if (a !== undefined) return a; }
    const r = id ? { op: id } : PC.respostaPlano(texto);
    const f = await freqAtual(d);
    if (r.op === 'faltou' && r.feitos != null && r.feitos >= f) r.op = 'esqueci';   // fez tudo: só não marcou
    switch (r.op) {
      case 'depois':
        adiarTipos([d.tipo], _CK.ADIA[d.tipo]);
        return encerrarConversa('Combinado, deixo isso pra depois 👍');
      case 'esqueci':
        return passoMarcar(d, true);
      case 'mudou':
        if (r.novo) return salvarNovaFreq(d, r.novo);
        return perguntar('ajuste', 'Beleza. Quantas vezes por semana tu vai treinar agora?', opcoesFreq(f, false), d);
      case 'parou':
        await salvarPerfilTreino({ pausa: 'menos1m' });
        diz('⏸️ Anotei no teu perfil que tu deu uma parada. A volta começa mais leve.');
        return perguntarMotivo(d, texto, 'Sem julgamento, tô aqui pra te ajudar a voltar, não pra cobrar 🙂 O que fez tu parar? Pode ser sincero.');
      case 'faltou': {
        if (!id) {
          let ack = r.feitos != null
            ? `Entendi: foram <strong>${r.feitos} de ${f}</strong>. Então o plano continua o mesmo, tu só faltou ${f - r.feitos === 1 ? '1 dia' : `${f - r.feitos} dias`}.`
            : 'Entendi: o plano continua o mesmo, tu só faltou alguns dias.';
          if (r.hoje) ack += ' E boa que hoje tem treino 💪 Quando terminar, me fala <em>"fiz a academia"</em> que eu marco.';
          diz(ack);
        }
        return perguntarMotivo(d, texto, 'Sem julgamento, tô aqui pra te ajudar a manter o ritmo, não pra cobrar 🙂 O que levou tu a faltar? Pode ser sincero.');
      }
      default:
        return undefined;
    }
  },

  // "O que levou tu a faltar?" Sem palavra-chave, a IA na nuvem tenta; senão vira "outro" (PADRAO_PASSO)
  async motivo({ id, texto }, d) {
    const m = id || PC.motivoFalta(texto);
    if (!m) return undefined;
    return tratarMotivo(d, m, texto);
  },

  // Quantas vezes por semana (ou manter)
  async ajuste({ id, texto }, d) {
    const f = await freqAtual(d);
    if (id === 'so_semana' || (!id && /\b(so essa semana|so esta semana|foi so essa|semana atipica)\b/.test(PC.norm(texto)))) {
      return encerrarConversa(`Fechado, foi só uma semana fora da curva. O plano segue <strong>${f}× por semana</strong> 💪`);
    }
    if (id === 'manter' || (!id && PC.querManter(texto))) return salvarNovaFreq(d, f);
    const n = id ? Number(id) : PC.numeroPorSemana(texto);
    if (n) return salvarNovaFreq(d, n);
    return undefined;
  },

  // "Quer que eu agende o próximo treino?"
  async agendar({ id, texto }, d) {
    if (/^\d$/.test(id || '')) return salvarNovaFreq(d, Number(id));
    const sn = id ? (id === 'agendar') : PC.simNao(texto);
    if (sn === true || (!id && /\bagend/.test(PC.norm(texto)))) {
      _conversa = null;
      // Usa a atividade de treino que a pessoa já tem (ex.: "Musculação"); sem nenhuma, o fluxo normal oferece criar
      const cats = await getCategories().catch(() => []);
      const nome = cats.find(c => _CK?.TREINO_RE.test(c.name || ''))?.name || 'Academia';
      return routeCommand(`agendar atividade ${nome} amanhã`);
    }
    if (sn === false || (!id && /\b(deixa comigo|eu me viro|eu vou|pode deixar)\b/.test(PC.norm(texto)))) {
      return encerrarConversa('Fechado, confio em ti 💪 Quando treinar, me fala <em>"fiz a academia"</em> que eu marco.');
    }
    return undefined;
  },

  // "Deixa eu ver se entendi… Tá certo?"
  async confirmar({ id, texto }, d) {
    const c = d.confirmar;
    if (!c) return undefined;
    const sn = id ? id === 'sim' : PC.simNao(texto);
    if (sn === true) { d.confirmar = null; return c.executar(); }
    if (sn === false || (!id && /\b(nao e isso|errado|nada a ver|nao foi isso|entendeu errado)\b/.test(PC.norm(texto)))) {
      d.confirmar = null;
      const fim = naoEntendiNaConversa(d, c.texto);
      return fim !== null ? fim : c.voltar();
    }
    return undefined;
  },

  // Marcar os treinos que ficaram sem marcar
  async marcar({ id, texto }, d) {
    if (!id) { const a = await ajustesDeTreino(d, texto); if (a !== undefined) return a; }
    const t = PC.norm(texto);
    if (id === 'pronto' || (!id && (PC.simNao(texto) === false || /\b(pronto|so isso|so esse|so esses|nenhum mais|mais nenhum|era so)\b/.test(t)))) {
      return encerrarConversa('Fechado 👍 Pra próxima, é só me falar <em>"fiz a academia"</em> logo depois do treino.');
    }
    let alvos;
    if (id === 'todos' || (!id && /\b(todos|todas|tudo)\b/.test(t))) alvos = d.pendentes;
    else if (id) alvos = d.pendentes.filter(x => `${x.dia}|${x.id}` === id);
    else {
      const dias = [...t.matchAll(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)\b/g)].map(m => DOW_FALA[m[1]]);
      alvos = d.pendentes.filter(x => dias.includes(dataDoId(x.dia).getDay()));
      // "o karate de segunda": só o karate, não tudo que caiu na segunda
      const citados = alvos.filter(x => t.includes(PC.norm(x.title)));
      if (citados.length) alvos = citados;
    }
    if (!alvos.length) return undefined;
    const marcar = async () => {
      for (const x of alvos) await updateDayTask(x.dia, x.id, { done: true });
      d.pendentes = d.pendentes.filter(x => !alvos.includes(x));
      diz(`✅ Marquei como feito: ${alvos.map(x => `<strong>${_esc(rotuloTreino(x))}</strong>`).join(', ')}.`);
      return passoMarcar(d, false);
    };
    if (id) return marcar();   // tocou no botão: não tem o que adivinhar
    // Pelo texto ("o de segunda e sexta") confirma antes: a frase pode estar falando de outra coisa
    return confirmarEntendimento(d, `tu fez ${alvos.map(x => `<strong>${_esc(rotuloTreino(x))}</strong>`).join(', ')}.`,
      marcar, texto, () => passoMarcar(d, false, 'Beleza, me diz de outro jeito: quais tu fez?'));
  },
};

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.10: NOTA DE ONTEM PELO PET
// ═══════════════════════════════════════════════════════════════
// Check-in "nota": a nota de ontem ficou em branco (ou sem a hora de dormir).
// Check-in "nota_hoje": a partir das 21h, a nota de hoje (fechar o dia).
// O Pet pergunta uma coisa por vez, do jeito do modal da nota (tela-ritual.js):
// orgulho/falha → o que melhorar → hora de dormir (+ cochilo e madrugada).
// A pessoa pode falar tudo do sono numa frase só; no fim um card confirma e
// grava no mesmo lugar da tela (days.meta.dayNote + sleepTime).
const ehComandoCurto = (texto) => pareceComando(texto) && String(texto).trim().split(/\s+/).length <= 6;
// Pedido novo no meio da nota ("pode mudar a academia de hoje pra sexta"): não é resposta
const PEDIDO_RE = /\b(muda|mudar|mude|troca|trocar|troque|passa|passar|passe|remarca\w*|cancela\w*|agenda\w*|desmarca\w*|adiciona\w*|apaga\w*|marca|marcar|marque|cria|criar|crie|lembra|lembrar|lembre)\b/;
const ehPedido = (texto) => {
  // "eu preciso que tu troque…", "olha, queria que tu marcasse…"
  const t = PC.norm(texto).replace(/^(?:(?:eu|olha|entao|ai|tipo)[\s,]+)+/, '');
  // "me manda as atividades de hoje", "quais tarefas eu tenho?": consulta, não resposta
  if (/\?\s*$/.test(String(texto)) || /^(me (manda|mostra|passa|diz|fala|lista|ve)|mostra|manda|lista|quais|qual|quanto|quantos|quantas|cade)\b/.test(t)) return true;
  return /^(pode|podes|consegue|preciso que|quero que|queria que|da pra|tem como|me ajuda)\b/.test(t) ||
    PEDIDO_RE.test(t.split(/\s+/).slice(0, 6).join(' ')) || ehComandoCurto(texto);
};
const PULAR = BT('pular', '⏭️ Pular');

function iniciarConversaNota(p) {
  const dados = { tipo: p.tipo, diaId: p.ontemId, ...(p.dados || {}) };
  return perguntar('nota_inicio', p.texto, [BT('bora', '📝 Bora'), BT('depois', '⏰ Depois')], dados, `Bora preencher a nota de ${qualDia(dados)}?`);
}

const qualDia = (d) => d.hoje ? 'hoje' : (d.rotulo || 'ontem');

// ─── Fechamento da Uber (14/12, Élton) ───────────────────────
// "Quanto caiu?" → transferência Uber → banco. Se veio menos do que as corridas lançadas na
// semana, a diferença costuma ser corrida paga na mão: oferece passar pro Dinheiro (zera a Uber).
const _brlU = v => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const _ddmm = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const UBER_AINDA = BT('ainda', '⏰ Ainda não caiu');

function iniciarConversaUber(p) {
  const d = { ...(p.dados || {}) };
  if (!d.banco) {
    const ops = (d.contas || []).map((c, i) => BT('conta_' + i, c));
    return perguntar('uber_banco', '💵 A Uber já pagou a semana? Em qual conta ela te paga?', [...ops, UBER_AINDA], d,
      'Em qual conta a Uber te paga? Pode escrever o nome do banco.');
  }
  return perguntar('uber_valor', p.texto, [UBER_AINDA], d, `Quanto caiu da Uber no ${_esc(d.banco)} hoje?`);
}

async function _salvarTransfUber(valor, destino, descricao, detalhe, hoje) {
  const TX = await import('./transacoes.js');
  return TX.salvarTransacao({ tipo: 'transf', data: hoje, valor, conta: 'Uber', destino, descricao, detalhe });
}

Object.assign(PASSOS, {
  async uber_banco({ id, texto }, d) {
    if (id === 'ainda') { adiarTipos(['uber'], _CK.ADIA.uber); return encerrarConversa('Beleza, eu pergunto de novo mais tarde 👍'); }
    let banco = id?.startsWith('conta_') ? d.contas[Number(id.slice(6))] : null;
    if (!banco && texto && !/\d/.test(texto) && texto.trim().length <= 40) banco = texto.trim().replace(/^(no|na|em|o|a)\s+/i, '').replace(/^./, c => c.toUpperCase());
    if (!banco) return undefined;
    d.banco = banco;
    return perguntar('uber_valor', `E quanto caiu no <strong>${_esc(banco)}</strong> hoje?`, [UBER_AINDA], d, `Quanto caiu da Uber no ${_esc(banco)}?`);
  },
  async uber_valor({ id, texto }, d) {
    if (id === 'ainda' || (!id && /\b(ainda nao|ainda não|nao caiu|não caiu|nada ainda)\b/i.test(texto))) {
      adiarTipos(['uber'], _CK.ADIA.uber);
      return encerrarConversa('Beleza, eu pergunto de novo mais tarde 👍');
    }
    const PU = await import('./pet-uber.js?v=20261214f');
    const v = PU.lerValor(texto);
    if (!v) return undefined;
    const semana = d.ini && d.fim ? `Semana ${_ddmm(d.ini)} a ${_ddmm(d.fim)}` : '';
    try { await _salvarTransfUber(v, d.banco, 'Pagamento da Uber', semana, d.hoje); }
    catch (e) { return encerrarConversa(`Não consegui registrar agora (${_esc(e.message)}). Tenta de novo daqui a pouco.`); }
    window.dispatchEvent(new CustomEvent('falcon:financas-mudou'));
    const feito = `✅ Registrei a transferência de <strong>${_brlU(v)}</strong> da Uber pro <strong>${_esc(d.banco)}</strong>.`;
    const sobra = Math.round((d.pendente - v) * 100) / 100;
    if (!d.pendente) return encerrarConversa(feito);
    if (sobra < -0.5) return encerrarConversa(`${feito}<br>Caíram <strong>${_brlU(-sobra)}</strong> a mais do que as corridas que tu lançou na semana (${_brlU(d.pendente)}). Vê se faltou lançar algum dia.`);
    if (sobra <= 0.5) return encerrarConversa(`${feito} Bateu com as corridas da semana 👌`);
    diz(feito);
    d.sobra = sobra;
    const baixo = v < d.pendente * 0.7 ? `<br>⚠️ Veio bem abaixo do que tu lançou. Se não foi corrida paga na mão, vale conferir no app da Uber.` : '';
    return perguntar('uber_sobra', `Tu lançou <strong>${_brlU(d.pendente)}</strong> de corridas na semana e caíram <strong>${_brlU(v)}</strong>. A diferença de <strong>${_brlU(sobra)}</strong> foi paga na mão pelos passageiros (dinheiro ou Pix)?${baixo}`,
      [BT('dinheiro', '💵 Sim, passa pro Dinheiro'), BT('conferir', '🤔 Vou conferir')], d,
      `Os ${_brlU(sobra)} de diferença foram pagos na mão?`);
  },
  async uber_sobra({ id, texto }, d) {
    const op = id || (/^\s*(sim|foi|isso|pode|passa|s)\b/i.test(texto) ? 'dinheiro' : /^\s*(n[aã]o|vou conferir|depois)\b/i.test(texto) ? 'conferir' : null);
    if (!op) return undefined;
    if (op === 'conferir') return encerrarConversa('Combinado. Quando conferir, é só registrar a transferência da Uber pro Dinheiro (ou me falar).');
    try { await _salvarTransfUber(d.sobra, 'Dinheiro', 'Corridas pagas na mão', d.ini && d.fim ? `Semana ${_ddmm(d.ini)} a ${_ddmm(d.fim)}` : '', d.hoje); }
    catch (e) { return encerrarConversa(`Não consegui registrar agora (${_esc(e.message)}).`); }
    window.dispatchEvent(new CustomEvent('falcon:financas-mudou'));
    return encerrarConversa(`✅ Passei <strong>${_brlU(d.sobra)}</strong> da Uber pro Dinheiro. A conta Uber fechou a semana zerada 👌`);
  },
});

function perguntarOrgulho(d) {
  d.textoFeito = true;
  return perguntar('nota_orgulho', `Do que tu te orgulha de ${qualDia(d)} e onde falhou?`, [PULAR], d,
    `Me conta: do que tu te orgulha de ${qualDia(d)} e onde falhou?`);
}
function perguntarMelhorar(d) {
  const quando = d.hoje ? 'amanhã' : d.rotulo && d.rotulo !== 'ontem' ? 'nos próximos dias' : 'hoje';
  return perguntar('nota_melhorar', `E quais medidas tu vai tomar pra fazer melhor ${quando}?`, [PULAR], d,
    `O que tu vai fazer diferente ${quando}?`);
}
// Hora de acordar daquele dia (Élton, 21/10: o check-in não perguntava)
async function perguntarAcordar(d) {
  d.acordouFeito = true;
  const prof = await getProfile().catch(() => null);
  d.padraoAcordar = String(prof?.defaultWakeTime || '').slice(0, 5);
  return perguntar('nota_acordar', `Que horas tu acordou ${qualDia(d)}?`,
    [...(d.padraoAcordar ? [BT('padrao', `☀️ No horário de sempre (${d.padraoAcordar})`)] : []), PULAR], d,
    `Que horas tu acordou ${qualDia(d)}?`);
}
async function perguntarSono(d) {
  if (d.semAcordar && !d.acordouFeito && !d.acordou) return perguntarAcordar(d);
  if (!d.semSono || d.dormiu) return perguntarExtra(d);
  const prof = await getProfile().catch(() => null);
  d.padrao = prof?.defaultSleepTime || '';
  return perguntar('nota_sono',
    'Que horas tu foi dormir ontem? Se tirou cochilo de dia ou ficou acordado de madrugada, me conta junto. Tipo <em>"dormi 23h30, cochilei 20 min e fiquei 1h acordado"</em>.',
    [...(d.padrao ? [BT('padrao', `🛏️ No horário de sempre (${d.padrao})`)] : []), PULAR], d,
    'Que horas tu foi dormir ontem?');
}
function perguntarExtra(d) {
  const falta = [d.cochiloMin == null && `cochilou de dia${d.hoje ? ' hoje' : ''}`, d.madrugadaMin == null && `ficou acordado de madrugada${d.hoje ? ' (na noite passada)' : ''}`].filter(Boolean);
  if (!falta.length) return fecharNota(d);
  return perguntar('nota_extra', `E tu ${falta.join(' ou ')}? Se sim, quanto tempo?`, [BT('nenhum', '🙅 Não')], d,
    `Tu ${falta.join(' ou ')}? Quanto tempo?`);
}

// Falou do sono primeiro: ainda pergunta o orgulho/melhorar antes do card
function fecharNota(d) {
  if (d.semNota && !d.textoFeito) return perguntarOrgulho(d);
  if (d.semAgua && !d.aguaFeito) return perguntarAgua(d);
  return mostrarCardNota(d);
}

// (02/12, Élton) Água do dia: a nota pedia orgulho/sono mas esquecia a água
async function perguntarAgua(d) {
  d.aguaFeito = true;
  const dia = await getDay(d.diaId).catch(() => null);
  d.metaAgua = dia?.hydrationGoal || 2000;
  const bebeu = d.hoje ? 'tu bebeu hoje' : `tu bebeu ${qualDia(d)}`;
  return perguntar('nota_agua', `💧 E de água, quanto ${bebeu}? Pode ser em copos, garrafas ou litros, tipo <em>"6 copos"</em> ou <em>"1,5 litro"</em>.`,
    [BT('meta', `🎯 Bati a meta (${d.metaAgua} ml)`), BT('1000', '1 litro'), BT('1500', '1,5 litro'), PULAR], d,
    `Quanto de água ${bebeu}?`);
}

const dataCurta = (id) => { const dt = dataDoId(id); return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`; };

function mostrarCardNota(d) {
  const linhas = [];
  if (d.prideFail) linhas.push(`🏆 <strong>Orgulho e falha:</strong> ${_esc(d.prideFail)}`);
  if (d.improve) linhas.push(`🎯 <strong>Melhorar:</strong> ${_esc(d.improve)}`);
  if (d.acordou) linhas.push(`☀️ <strong>Acordou:</strong> ${d.acordou}`);
  if (d.dormiu) linhas.push(`🌙 <strong>Dormiu:</strong> ${d.dormiu}`);
  if (d.cochiloMin != null) linhas.push(`☀️ <strong>Cochilo de dia:</strong> ${PNT.fmtMin(d.cochiloMin)}`);
  if (d.madrugadaMin != null) linhas.push(`🌌 <strong>Acordado de madrugada:</strong> ${PNT.fmtMin(d.madrugadaMin)}`);
  if (d.aguaMl != null) linhas.push(`💧 <strong>Água:</strong> ${d.aguaMl} ml${d.metaAgua ? ` (meta ${d.metaAgua} ml)` : ''}`);
  if (!linhas.length) return encerrarConversa('Tranquilo, não anotei nada. Quando quiser, é só me falar 👍');
  return perguntar('nota_confirmar', `📝 Nota de ${qualDia(d)} (${dataCurta(d.diaId)}):<br>${linhas.join('<br>')}<br><br>Salvo assim?`,
    [BT('salvar', '✅ Salvar'), BT('refazer', '✏️ Refazer'), BT('cancelar', '❌ Cancelar')], d, 'Salvo a nota assim?');
}

async function salvarNotaOntem(d) {
  const dia = await getDay(d.diaId).catch(() => null);
  const patch = {};
  const temNota = d.prideFail || d.improve || d.cochiloMin != null || d.madrugadaMin != null;
  if (temNota) {
    const nota = { ...(dia?.dayNote || {}) };
    if (d.prideFail) nota.prideFail = d.prideFail;
    if (d.improve) nota.improve = d.improve;
    if (d.cochiloMin != null) { nota.daySleepMinutes = d.cochiloMin; nota.daySleepHours = Math.round(d.cochiloMin / 60 * 10) / 10; }
    if (d.madrugadaMin != null) { nota.nightAwakeMinutes = d.madrugadaMin; nota.nightAwakeHours = Math.round(d.madrugadaMin / 60 * 10) / 10; }
    nota.registeredAt = new Date().toISOString();
    patch.dayNote = nota;
  }
  if (d.dormiu) patch.sleepTime = d.dormiu;
  if (d.acordou) patch.wakeTime = d.acordou;
  if (d.aguaMl != null) patch.hydrationMl = d.aguaMl;
  await setDayMeta(d.diaId, patch);
}

Object.assign(PASSOS, {
  async nota_inicio({ id, texto }, d) {
    const sn = id ? (id === 'bora') : PC.simNao(texto);
    if (id === 'depois' || sn === false || (!id && /\b(depois|agora nao|mais tarde)\b/.test(PC.norm(texto)))) {
      if (_CK?.ADIA?.[d.tipo]) adiarTipos([d.tipo], _CK.ADIA[d.tipo]);
      return encerrarConversa('Combinado, deixo pra depois 👍');
    }
    if (sn === true) return d.semNota ? perguntarOrgulho(d) : (!d.semSono && !d.semAcordar && d.semAgua) ? perguntarAgua(d) : perguntarSono(d);
    // Já respondeu direto ("me orgulho de…" / "dormi 23h")
    if (texto && !ehPedido(texto)) {
      const sono = PNT.lerSono(texto);
      if (sono.dormiu || sono.cochiloMin != null || sono.madrugadaMin != null) return PASSOS.nota_sono({ texto }, d);
      if (d.semNota && texto.trim().split(/\s+/).length >= 4) return PASSOS.nota_orgulho({ texto }, d);
    }
    return undefined;
  },

  async nota_orgulho({ id, texto }, d) {
    if (id !== 'pular') {
      if (!texto.trim() || ehPedido(texto)) return undefined;
      d.prideFail = texto.trim().slice(0, 1000);
    }
    return perguntarMelhorar(d);
  },

  async nota_melhorar({ id, texto }, d) {
    if (id !== 'pular') {
      if (!texto.trim() || ehPedido(texto)) return undefined;
      d.improve = texto.trim().slice(0, 1000);
    }
    return perguntarSono(d);
  },

  async nota_acordar({ id, texto }, d) {
    if (id === 'pular') return perguntarSono(d);
    if (id === 'padrao') { d.acordou = d.padraoAcordar; return perguntarSono(d); }
    if (!texto.trim() || ehPedido(texto)) return undefined;
    if (!id && /\b(de sempre|horario de sempre|mesmo horario|normal)\b/.test(PC.norm(texto)) && d.padraoAcordar) { d.acordou = d.padraoAcordar; return perguntarSono(d); }
    // "7 e meia" → 7:30 (o extractTime leria só o 7)
    const fala = texto.replace(/(\d{1,2})\s*(?:h|horas?)?\s*e\s*meia\b/i, '$1:30');
    let h = extractTime(fala);
    if (!h) {
      const m = PC.norm(fala).match(/^\D*(\d{1,2})(?:\s*[:h]\s*(\d{2}))?\b/);
      if (m && Number(m[1]) < 24 && Number(m[2] || 0) < 60) h = `${m[1].padStart(2, '0')}:${String(m[2] || '00').padStart(2, '0')}`;
    }
    if (!h) return undefined;
    d.acordou = h;
    return perguntarSono(d);
  },

  async nota_sono({ id, texto }, d) {
    if (id === 'pular') return perguntarExtra(d);
    if (id === 'padrao') { d.dormiu = d.padrao; return perguntarExtra(d); }
    const sono = PNT.lerSono(texto);
    if (!sono.dormiu && sono.cochiloMin == null && sono.madrugadaMin == null) {
      if (!id && /\b(de sempre|horario de sempre|mesmo horario|normal)\b/.test(PC.norm(texto)) && d.padrao) { d.dormiu = d.padrao; return perguntarExtra(d); }
      return undefined;
    }
    if (sono.dormiu) d.dormiu = sono.dormiu;
    if (sono.cochiloMin != null) d.cochiloMin = sono.cochiloMin;
    if (sono.madrugadaMin != null) d.madrugadaMin = sono.madrugadaMin;
    if (!d.dormiu && d.semSono) {
      return perguntar('nota_sono', 'Anotado. E que horas tu foi dormir?', [...(d.padrao ? [BT('padrao', `🛏️ No horário de sempre (${d.padrao})`)] : []), PULAR], d, 'Que horas tu foi dormir ontem?');
    }
    return perguntarExtra(d);
  },

  async nota_extra({ id, texto }, d) {
    const zera = () => { if (d.cochiloMin == null) d.cochiloMin = 0; if (d.madrugadaMin == null) d.madrugadaMin = 0; };
    if (id === 'nenhum') { zera(); return fecharNota(d); }
    const sono = PNT.lerSono(texto);
    if (sono.cochiloMin != null) d.cochiloMin = sono.cochiloMin;
    if (sono.madrugadaMin != null) d.madrugadaMin = sono.madrugadaMin;
    if (sono.cochiloMin != null || sono.madrugadaMin != null) { zera(); return fecharNota(d); }
    if (PC.simNao(texto) === false || /\b(nenhum|nada|nem um nem outro|dormi direto|direto)\b/.test(PC.norm(texto))) { zera(); return fecharNota(d); }
    return undefined;
  },

  async nota_agua({ id, texto }, d) {
    if (id === 'pular') return mostrarCardNota(d);
    if (id === 'meta') { d.aguaMl = d.metaAgua; return mostrarCardNota(d); }
    if (id && /^\d+$/.test(id)) { d.aguaMl = Number(id); return mostrarCardNota(d); }
    if (!texto.trim() || ehPedido(texto)) return undefined;
    const t = PC.norm(texto);
    if (/\b(bati|batí|cheguei na|atingi)\b.*\bmeta\b/.test(t)) { d.aguaMl = d.metaAgua; return mostrarCardNota(d); }
    if (PC.simNao(texto) === false || /\b(nada|nenhuma|zero|nao bebi|nem lembro|nao sei)\b/.test(t)) return mostrarCardNota(d);
    let ml = PR.mlDaFrase(texto);
    // só o número: até 10 = litros ("2" / "1,5"), acima = ml ("1500")
    if (ml == null) { const m = t.match(/^\D*(\d+(?:[.,]\d+)?)\D*$/); if (m) { const n = Number(m[1].replace(',', '.')); ml = n <= 10 ? Math.round(n * 1000) : Math.round(n); } }
    if (ml == null || ml <= 0 || ml > 8000) return undefined;
    d.aguaMl = ml;
    return mostrarCardNota(d);
  },

  async nota_confirmar({ id, texto }, d) {
    const sn = id ? (id === 'salvar') : PC.simNao(texto);
    if (id === 'refazer' || (!id && /\b(refaz\w*|corrig\w*|muda\w*|errado)\b/.test(PC.norm(texto)))) {
      for (const k of ['prideFail', 'improve', 'dormiu', 'cochiloMin', 'madrugadaMin', 'textoFeito', 'acordou', 'acordouFeito', 'aguaMl', 'aguaFeito']) delete d[k];
      return d.semNota ? perguntarOrgulho(d) : perguntarSono(d);
    }
    if (id === 'cancelar' || sn === false) return encerrarConversa('Beleza, não salvei nada 👍');
    if (sn !== true) return undefined;
    try {
      await salvarNotaOntem(d);
    } catch (err) {
      console.warn('[pet-nota]', err);
      return encerrarConversa('Não consegui salvar agora 😕 Tenta de novo daqui a pouco.');
    }
    const sono = d.dormiu ? ` ${d.hoje ? 'Anotei que tu vai dormir' : 'Tu dormiu'} às <strong>${d.dormiu}</strong>.` : '';
    return encerrarConversa(d.hoje
      ? `✅ Nota de hoje salva!${sono} Dia fechado, bom descanso 🌙`
      : `✅ Nota de ontem salva!${sono} Bora fazer de hoje um dia melhor 💪`);
  },
});

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.11: RITUAL PELO PET — água, acordei/dormi, nota de qualquer dia,
// excluir tarefa, feito em outro dia e "o que tenho sexta?"
// Quem entende a frase é o pet-ritual.js; aqui busca, mostra o card e grava.
// Devolve undefined quando a frase não é disso (o roteador segue).
// ═══════════════════════════════════════════════════════════════
const _hojeId = () => dayId(new Date());
const _dataDoId = (id) => { const [y, m, d] = id.split('-').map(Number); return new Date(y, m - 1, d); };
// "de hoje", "de ontem", "de sex 09/10"
const _de = (d) => `de ${PR.nomeDia(d)}`;

async function tentarRitual(text) {
  const t = PR.semPedido(text);
  const per = PR.lerNotasPeriodo(t);
  if (per) return ritualNotasPeriodo(per);
  const nota = PR.lerNota(t);
  if (nota) return ritualNota(t, nota);
  const varias = await ritualVarias(t);
  if (varias !== undefined) return varias;
  const agua = PR.lerAgua(t);
  if (agua) return ritualAgua(t, agua);
  if (PR.lerSonoDoDia(t)) { const r = await ritualSono(t); if (r !== undefined) return r; }
  const exc = PR.lerExcluir(t);
  if (exc) { const r = await ritualExcluir(t, exc); if (r !== undefined) return r; }
  const feito = PR.lerFeito(t);
  if (feito) {
    const { data, dito } = PR.diaDaFrase(t);
    if (dito && PR.isoDia(data) !== _hojeId()) { const r = await ritualFeito(t, feito, data); if (r !== undefined) return r; }
  }
  const cons = PR.lerConsultaAgenda(t);
  if (cons) return ritualConsulta(t, cons);
  return undefined;
}

// ── Várias atividades numa frase ("alongamento fiz, janta leve sim, academia sim") ──
// Um card só, com caixinha por atividade. Se a frase também fala de água, o
// card da água vem logo depois.
async function ritualVarias(t) {
  if (t.trim().split(/\s+/).length < 6 || !PR.temSinalFeito(t) || PR.ehPergunta(t)) return undefined;
  const { data } = PR.diaDaFrase(t);
  const id = PR.isoDia(data);
  if (id > _hojeId()) return undefined;
  const tasks = await getDayTasks(id).catch(() => []);
  const achados = PR.tarefasCitadas(tasks, t);
  // O que a pessoa citou e não existe nas atividades dela: pergunta o nome certo
  const faltam = PR.citacoesSemTarefa(tasks, t);
  if (!achados.length || achados.length + faltam.length < 2) return undefined;
  const box = document.getElementById('pet-messages');
  if (!box) return undefined;
  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot';
  div.innerHTML = `<span class="pet-preview-card">
      <span class="pet-preview-title">✅ Marcar como feito ${_de(data)}?</span>
      <span class="pet-contas-lista">${achados.map((a, i) => `<label class="pet-conta"><input type="checkbox" data-i="${i}" checked> ${_esc(a.titulo)}${a.total > 1 ? ` <em>${a.tarefas.length} de ${a.total}${a.tarefas.some(tk => tk.startTime) ? ` (${a.tarefas.map(tk => tk.startTime?.slice(0, 5)).filter(Boolean).join(', ')})` : ''}</em>` : ''}</label>`).join('')}</span>
      <button class="pet-reg-btn" data-ok>✅ Marcar</button>
      <button class="pet-choice-btn" data-nao>Cancelar</button>
    </span>`;
  const ok = div.querySelector('[data-ok]'), nao = div.querySelector('[data-nao]');
  ok.addEventListener('click', async () => {
    const marcadas = [...div.querySelectorAll('input[data-i]:checked')].map(c => achados[Number(c.dataset.i)]);
    if (!marcadas.length) { addMessage('Nenhuma marcada. Desmarca só o que tu não fez 😉', 'bot'); return; }
    ok.disabled = nao.disabled = true; ok.textContent = 'Salvando…';
    div.querySelectorAll('input[data-i]').forEach(c => { c.disabled = true; });
    try {
      for (const a of marcadas) for (const tk of a.tarefas) await updateDayTask(id, tk.id, { done: true });
      ok.textContent = '✅ Feito'; ok.classList.add('pet-reg-done'); nao.remove();
      const n = marcadas.reduce((s, a) => s + a.tarefas.length, 0);
      addMessage(`✅ Marquei ${n === 1 ? '1 atividade' : `${n} atividades`} ${_de(data)}. Boa! 💪`, 'bot');
    } catch (err) {
      console.error('[pet-varias]', err);
      ok.disabled = nao.disabled = false; ok.textContent = '✅ Marcar';
      div.querySelectorAll('input[data-i]').forEach(c => { c.disabled = false; });
      addMessage('Não consegui salvar 😕 ' + _esc(err.message || ''), 'bot');
    }
  });
  nao.addEventListener('click', () => { ok.disabled = nao.disabled = true; nao.textContent = 'Cancelado'; ok.remove(); });
  box.appendChild(div);
  if (faltam.length) {
    const nomes = faltam.map(f => `"${_esc(f)}"`);
    const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];
    addMessage(`🤔 Não encontrei ${lista} nas tuas atividades ${_de(data)}. Me diz o nome exato da atividade como tá no app (ou cria ela, se ainda não existe).`, 'bot');
  }
  box.scrollTop = box.scrollHeight;
  const agua = PR.lerAgua(t);
  if (agua?.ml != null) await ritualAgua(t, agua);
  return null;
}

// ── Água ──
async function ritualAgua(t, { ml, modo }) {
  const { data } = PR.diaDaFrase(t);
  if (PR.isoDia(data) > _hojeId()) return 'Água eu só anoto de hoje pra trás 😉';
  if (ml == null) return 'Quanto tu bebeu? Ex.: <em>"bebi 500 ml"</em> ou <em>"tomei 2 copos"</em> (1 copo = 250 ml).';
  if (ml > 8000) return `${ml} ml é muita água 😅 Confere o valor e me fala de novo?`;
  const id = PR.isoDia(data);
  const dia = await getDay(id).catch(() => null);
  const atual = dia?.hydrationMl || 0, meta = dia?.hydrationGoal || 2000;
  const novo = modo === 'somar' ? atual + ml : modo === 'tirar' ? Math.max(0, atual - ml) : ml;
  const verbo = modo === 'somar' ? `Somar <b>${ml} ml</b> na água ${_de(data)}`
    : modo === 'tirar' ? `Tirar <b>${ml} ml</b> da água ${_de(data)}`
    : `Deixar a água ${_de(data)} em <b>${ml} ml</b>`;
  cardConfirmarLista(`💧 ${verbo}?<br>${atual} → <b>${novo} ml</b> (meta ${meta} ml)`, async () => {
    await setDayMeta(id, { hydrationMl: novo });
    const falta = meta - novo;
    return falta > 0 ? `✅ Anotado: ${novo} ml ${_de(data)}. Faltam ${falta} ml pra meta.` : `✅ Anotado: ${novo} ml ${_de(data)}. Meta batida! 🎉`;
  }, null);
  return null;
}

// ── Acordei / dormi / cochilo / madrugada ──
async function ritualSono(t) {
  const { data, dito } = PR.diaDaFrase(t);
  const ts = PR.semAcento(t);
  const sono = PNT.lerSono(t);
  // "acordei 6h30": a hora sozinha não é hora de dormir
  if (!/\b(dorm\w*|deitei|cama|peguei no sono|apaguei|capotei)\b/.test(ts)) sono.dormiu = null;
  const acordou = /\b(acordei|levantei|despertei)\b/.test(ts) && !/madrugada|de noite|no meio da noite/.test(ts) ? extractTime(t) : null;
  if (!acordou && !sono.dormiu && sono.cochiloMin == null && sono.madrugadaMin == null) return undefined;
  if (PR.isoDia(data) > _hojeId()) return 'Sono eu só anoto de hoje pra trás 😉';
  const patches = {};   // id do dia → patch
  const linhas = [];
  const add = (id, p) => { patches[id] = { ...(patches[id] || {}), ...p }; };
  if (acordou) { add(PR.isoDia(data), { wakeTime: acordou }); linhas.push(`☀️ Acordou às <b>${acordou}</b> ${_de(data)}`); }
  if (sono.dormiu) {
    // "dormi às 23h" de manhã/tarde = a noite de ontem. Dito o dia, vale ele.
    const noite = new Date(data);
    if (!dito && new Date().getHours() < 18) noite.setDate(noite.getDate() - 1);
    add(PR.isoDia(noite), { sleepTime: sono.dormiu });
    linhas.push(`🌙 Dormiu às <b>${sono.dormiu}</b> (noite ${_de(noite)})`);
  }
  const notaDia = PR.isoDia(data);
  if (sono.cochiloMin != null) linhas.push(`😴 Cochilo ${_de(data)}: <b>${PNT.fmtMin(sono.cochiloMin)}</b>`);
  if (sono.madrugadaMin != null) linhas.push(`🌌 Acordado de madrugada ${_de(data)}: <b>${PNT.fmtMin(sono.madrugadaMin)}</b>`);
  cardConfirmarLista(`🛌 Anotar no Ritual?<br>${linhas.join('<br>')}`, async () => {
    if (sono.cochiloMin != null || sono.madrugadaMin != null) {
      const dia = await getDay(notaDia).catch(() => null);
      const nota = { ...(dia?.dayNote || {}) };
      if (sono.cochiloMin != null) { nota.daySleepMinutes = sono.cochiloMin; nota.daySleepHours = Math.round(sono.cochiloMin / 60 * 10) / 10; }
      if (sono.madrugadaMin != null) { nota.nightAwakeMinutes = sono.madrugadaMin; nota.nightAwakeHours = Math.round(sono.madrugadaMin / 60 * 10) / 10; }
      nota.registeredAt = new Date().toISOString();
      add(notaDia, { dayNote: nota });
    }
    for (const [id, p] of Object.entries(patches)) await setDayMeta(id, p);
    return '✅ Anotado no Ritual.';
  }, null);
  return null;
}

// ── Notas de um período (falhas e/ou melhorias, com o dia da semana) ──
const SEMANA_LONGA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
async function ritualNotasPeriodo({ campo, ini, fim, rotulo }) {
  const dias = await fetchDaysRange(ini, fim).catch(() => null);
  if (!dias) return 'Não consegui abrir tuas notas agora 😕 Tenta de novo daqui a pouco.';
  const campos = campo ? [campo] : ['prideFail', 'improve'];
  const nome = { prideFail: '🏆 Orgulho e falha', improve: '🎯 O que melhorar' };
  const blocos = [];
  for (const c of campos) {
    const linhas = dias.map(d => [d.id, String(d.dayNote?.[c] || '').trim()]).filter(([, txt]) => txt)
      .map(([id, txt]) => { const [a, m, dd] = id.split('-').map(Number); return `• <b>${SEMANA_LONGA[new Date(a, m - 1, dd).getDay()]} ${String(dd).padStart(2, '0')}/${String(m).padStart(2, '0')}:</b> ${_esc(txt).replace(/\n/g, '<br>')}`; });
    if (linhas.length) blocos.push(`<b>${nome[c]}</b><br>${linhas.join('<br>')}`);
  }
  const oque = campo === 'prideFail' ? 'falhas' : campo === 'improve' ? 'melhorias' : 'anotações';
  if (!blocos.length) return `Tu não anotou ${oque} nas notas ${rotulo}. Quer preencher a de hoje? É só dizer "preenche a nota de hoje".`;
  return `📝 Tuas ${oque} ${rotulo}:<br><br>${blocos.join('<br><br>')}`;
}

// ── Nota de qualquer dia ──
async function ritualNota(t, nota) {
  const { data } = PR.diaDaFrase(t);
  const id = PR.isoDia(data);
  if (id > _hojeId()) return 'A nota é do dia que já passou (ou de hoje). Pra lembrar de algo no futuro, agenda uma tarefa 😉';
  const dia = await getDay(id).catch(() => null);
  if (nota.apagar) {
    if (!PNT.notaDoDia(dia).temNota) return `A nota ${_de(data)} já está em branco.`;
    cardConfirmarLista(`🗑️ Apagar a nota ${_de(data)}?`, async () => {
      await setDayMeta(id, { dayNote: null });
      return `✅ Apaguei a nota ${_de(data)}.`;
    }, null);
    return null;
  }
  if (nota.consultar) {
    const n = PNT.notaDoDia(dia);
    const dn = dia?.dayNote || {};
    if (n.temTexto) {
      const partes = [];
      if (String(dn.prideFail || '').trim()) partes.push(`<b>Orgulho e falha:</b> ${_esc(dn.prideFail)}`);
      if (String(dn.improve || '').trim()) partes.push(`<b>O que melhorar:</b> ${_esc(dn.improve)}`);
      return `✅ Sim, a nota ${_de(data)} está preenchida:<br>${partes.join('<br>')}`;
    }
    iniciarConversaNota({ tipo: 'nota_pedida', ontemId: id, texto: `Ainda não, a nota ${_de(data)} está em branco${n.temNota ? ' (só tem o sono)' : ''}. Bora preencher? Te faço umas perguntas rápidas, uma por vez.`,
      dados: { semNota: true, semSono: !n.temSono, hoje: id === _hojeId(), rotulo: PR.nomeDia(data) } });
    return null;
  }
  if (nota.abrir) {
    const n = PNT.notaDoDia(dia);
    iniciarConversaNota({ tipo: 'nota_pedida', ontemId: id, texto: `Bora preencher a nota ${_de(data)}? Te faço umas perguntas rápidas, uma por vez.`,
      dados: { semNota: !n.temTexto, semSono: !n.temSono, hoje: id === _hojeId(), rotulo: PR.nomeDia(data) } });
    return null;
  }
  const rotulo = nota.campo === 'improve' ? 'O que melhorar' : 'Orgulho e falha';
  const antes = String(dia?.dayNote?.[nota.campo] || '').trim();
  const novo = antes ? `${antes}\n${nota.conteudo}` : nota.conteudo;
  cardConfirmarLista(`📝 Nota ${_de(data)} · <b>${rotulo}</b>:<br>${antes ? `<em>${_esc(antes)}</em><br>+ ` : ''}${_esc(nota.conteudo)}`, async () => {
    const atual = await getDay(id).catch(() => null);
    await setDayMeta(id, { dayNote: { ...(atual?.dayNote || {}), [nota.campo]: novo.slice(0, 1000), registeredAt: new Date().toISOString() } });
    return `✅ Anotado na nota ${_de(data)}.`;
  }, null);
  return null;
}

// ── Excluir tarefa (só esse dia ou todas as repetições) ──
const _ehRecorrente = (tk) => !!(tk.recurrenceGroupId || (tk.recurrenceType && tk.recurrenceType !== 'today'));
async function ritualExcluir(t, { todas }) {
  const { data } = PR.diaDaFrase(t, new Date(), 'futuro');
  const id = PR.isoDia(data);
  const tasks = await getDayTasks(id).catch(() => []);
  const achados = PR.acharTarefas(tasks, t);
  if (!achados.length) return undefined;   // pode ser item de lista: o roteador segue
  const confirmar = (tk) => {
    if (_ehRecorrente(tk) && !todas) {
      addChoices(`<b>${_esc(tk.title)}</b> se repete. Apago só ${_de(data)} ou todas daqui pra frente?`, [
        { label: `Só ${PR.nomeDia(data)}`, action: () => { cardExcluir(tk, id, data, false); return null; } },
        { label: '🔁 Todas daqui pra frente', action: () => { cardExcluir(tk, id, data, true); return null; } },
      ]);
      return null;
    }
    cardExcluir(tk, id, data, todas && _ehRecorrente(tk));
    return null;
  };
  if (achados.length === 1) return confirmar(achados[0]);
  addChoices('Achei mais de uma. Qual eu apago?', achados.slice(0, 8).map(tk => ({
    label: `${tk.startTime ? tk.startTime + ' · ' : ''}${tk.title}`, action: () => confirmar(tk) })));
  return null;
}

function cardExcluir(tk, id, data, todas) {
  cardConfirmarLista(todas
    ? `🗑️ Apagar <b>${_esc(tk.title)}</b> de ${PR.nomeDia(data)} em diante (todas as repetições)?<br><small>Os dias que já passaram ficam como estão.</small>`
    : `🗑️ Apagar <b>${_esc(tk.title)}</b>${tk.startTime ? ' ' + tk.startTime : ''} ${_de(data)}?`, async () => {
    if (!todas) {
      await apagarSoEsseDia(tk, id);
      return `✅ Apaguei <strong>${_esc(tk.title)}</strong> ${_de(data)}.`;
    }
    const n = await apagarTodasRepeticoes(tk, data);
    return `✅ Apaguei <strong>${_esc(tk.title)}</strong> de ${n} dia${n === 1 ? '' : 's'} e tirei da repetição.`;
  }, null);
}

// Igual ao "só este dia" do Ritual: apaga e marca o dia pra repetição não recriar
async function apagarSoEsseDia(tk, id) {
  await deleteDayTask(id, tk.id);
  if (!_ehRecorrente(tk)) return;
  const dia = await getDay(id).catch(() => null);
  const grupos = Array.isArray(dia?.excludedRecurrenceGroups) ? dia.excludedRecurrenceGroups.slice() : [];
  const titulos = Array.isArray(dia?.excludedRecurrenceTitles) ? dia.excludedRecurrenceTitles.slice() : [];
  if (tk.recurrenceGroupId) { if (!grupos.includes(tk.recurrenceGroupId)) grupos.push(tk.recurrenceGroupId); }
  else { const k = `${(tk.title || '').trim().toLowerCase()}::${tk.categoryId || ''}`; if (!titulos.includes(k)) titulos.push(k); }
  await setDayMeta(id, { excludedRecurrenceGroups: grupos, excludedRecurrenceTitles: titulos });
}

// Igual ao "todas" do Ritual: apaga do dia em diante (1 ano) e tira dos modelos
// da semana, dos mensais e das regras de repetição do Pet
async function apagarTodasRepeticoes(tk, data) {
  const titulo = (tk.title || '').trim().toLowerCase(), cat = tk.categoryId || '', grupo = tk.recurrenceGroupId || '';
  // Conta a pagar: todas têm o mesmo título, só a descrição muda ("Luz", "Academia")
  const conta = PCT.ehContaAPagar(tk), desc = PCT.normNome(tk.desc);
  // Com grupo, outra repetição com grupo próprio não vai junto (apagar uma água
  // levava todas as Hidratações, Élton 31/10); título+categoria só pro legado sem grupo
  const bate = (x) => (grupo && (x.recurrenceGroupId === grupo || x.groupId === grupo)) ||
    (!(grupo && (x.recurrenceGroupId || x.groupId)) &&
      (x.title || '').trim().toLowerCase() === titulo && (x.categoryId || '') === cat &&
      (!conta || PCT.normNome(x.desc) === desc));
  const fim = new Date(data); fim.setDate(fim.getDate() + 365);
  const dias = await fetchDaysRange(data, fim);
  let n = 0;
  for (const d of dias) for (const x of d.tasks || []) if (!x.done && bate(x)) { try { await deleteDayTask(d.id, x.id); n++; } catch { /* segue */ } }
  // Tudo num setProfile só (modelos da semana + mensais + regras do Pet)
  const prof = await getProfile().catch(() => null);
  const patch = {};
  const tpls = { ...(prof?.weekdayTemplates || {}) };
  let mudouTpl = false;
  for (const dow of Object.keys(tpls)) {
    const arr = Array.isArray(tpls[dow]) ? tpls[dow] : [];
    const filtrado = arr.filter(x => !bate(x));
    if (filtrado.length !== arr.length) { tpls[dow] = filtrado; mudouTpl = true; }
  }
  if (mudouTpl) patch.weekdayTemplates = tpls;
  const mensais = Array.isArray(prof?.monthlyCommitments) ? prof.monthlyCommitments : [];
  if (mensais.some(bate)) patch.monthlyCommitments = mensais.filter(x => !bate(x));
  const regras = Array.isArray(prof?.recurrenceRules) ? prof.recurrenceRules : [];
  if (regras.some(bate)) patch.recurrenceRules = regras.filter(x => !bate(x));
  if (Object.keys(patch).length) await setProfile(patch);
  return Math.max(n, 1);
}

// ── Marcar / desmarcar feito em outro dia ──
async function ritualFeito(t, acao, data) {
  if (PR.isoDia(data) > _hojeId()) return 'Esse dia ainda não chegou 😉 Dá pra marcar como feito de hoje pra trás.';
  const id = PR.isoDia(data);
  const tasks = await getDayTasks(id).catch(() => []);
  const achados = PR.acharTarefas(tasks, t, tk => !tk.cancelled && !!tk.done === (acao === 'desmarcar'));
  if (!achados.length) {
    const ja = PR.acharTarefas(tasks, t, tk => !tk.cancelled);
    if (ja.length) return `<strong>${_esc(ja[0].title)}</strong> ${_de(data)} já está ${acao === 'marcar' ? 'feita ✅' : 'sem o feito'}.`;
    return undefined;
  }
  const confirmar = (tk) => {
    cardConfirmarLista(`${acao === 'marcar' ? '✅ Marcar' : '↩️ Desmarcar'} <b>${_esc(tk.title)}</b> ${_de(data)}${acao === 'marcar' ? ' como feita' : ''}?`, async () => {
      await updateDayTask(id, tk.id, { done: acao === 'marcar' });
      return acao === 'marcar' ? `✅ Marquei <strong>${_esc(tk.title)}</strong> ${_de(data)}.` : `↩️ Desmarquei <strong>${_esc(tk.title)}</strong> ${_de(data)}.`;
    }, null);
    return null;
  };
  if (achados.length === 1) return confirmar(achados[0]);
  addChoices('Achei mais de uma. Qual?', achados.slice(0, 8).map(tk => ({
    label: `${tk.startTime ? tk.startTime + ' · ' : ''}${tk.title}`, action: () => confirmar(tk) })));
  return null;
}

// ── "O que tenho sexta?", "o que eu fiz ontem", "compromissos da semana" ──
const _linhaTarefa = (tk) => `${tk.cancelled ? '🚫' : tk.done ? '✅' : '⬜'} ${tk.startTime ? `<b>${tk.startTime.slice(0, 5)}</b> ` : ''}${tk.cancelled ? `<s>${_esc(tk.title)}</s>` : _esc(tk.title)}`;
const _ordemHora = (a, b) => String(a.startTime || '99').localeCompare(String(b.startTime || '99'));
async function ritualConsulta(t, { semana, proxima }) {
  const ts = PR.semAcento(t);
  const soCompromisso = /\bcompromissos?\b/.test(ts);
  if (semana) {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const ini = new Date(hoje);
    ini.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7) + (proxima ? 7 : 0));
    const fim = new Date(ini); fim.setDate(ini.getDate() + 6);
    const dias = (await fetchDaysRange(ini, fim)).sort((a, b) => a.id.localeCompare(b.id));
    const blocos = [];
    for (const d of dias) {
      const tks = (d.tasks || []).filter(tk => !soCompromisso || tk.kind === 'commitment').sort(_ordemHora);
      if (!tks.length) continue;
      const feitas = tks.filter(tk => tk.done).length;
      const mostrar = soCompromisso ? tks : tks.filter(tk => tk.kind === 'commitment' || tk.startTime);
      blocos.push(`<b>${PR.nomeDia(_dataDoId(d.id))}</b>${soCompromisso ? '' : ` · ${feitas}/${tks.length} feitas`}${mostrar.length ? '<br>' + mostrar.slice(0, 6).map(_linhaTarefa).join('<br>') : ''}`);
    }
    const titulo = `📅 <strong>${soCompromisso ? 'Compromissos' : 'Tua agenda'} ${proxima ? 'da semana que vem' : 'da semana'}</strong>`;
    return blocos.length ? `${titulo}<br><br>${blocos.join('<br><br>')}` : `${titulo}<br>Nada marcado ainda.`;
  }
  const passado = /\b(fiz|fez|foi|fizeram)\b/.test(ts);
  const { data } = PR.diaDaFrase(t, new Date(), passado ? 'passado' : 'futuro');
  const id = PR.isoDia(data);
  return listaDoDia(data, { soCompromisso, id });
}

// A lista de um dia igual ao Ritual: por turno (na ordem dos turnos), dentro
// dele por horário e depois pela ordem da pessoa; descrição embaixo do nome.
// O título diz de que dia é (Élton, 27/10: "tem que dizer que é de hoje").
const _DIAS_SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
async function listaDoDia(data, { soCompromisso = false, id = PR.isoDia(data) } = {}) {
  const [todas, shifts] = await Promise.all([getDayTasks(id).catch(() => []), getShifts().catch(() => [])]);
  const tks = todas.filter(tk => !soCompromisso || tk.kind === 'commitment');
  const nome = PR.nomeDia(data);
  const quando = `de ${nome} (${_DIAS_SEM[data.getDay()]}, ${String(data.getDate()).padStart(2, '0')}/${String(data.getMonth() + 1).padStart(2, '0')})`;
  const titulo = soCompromisso ? 'Compromissos' : 'Atividades';
  if (!tks.length) return `📋 Nada ${soCompromisso ? 'de compromisso ' : ''}marcado no Ritual ${quando}.`;
  const hm = (s) => { const m = String(s || '').match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
  const ordem = (a, b) => {
    const ta = hm(a.startTime), tb = hm(b.startTime);
    if (ta !== null && tb !== null) return ta - tb;
    if (ta !== null) return -1;
    if (tb !== null) return 1;
    return (a.order || 0) - (b.order || 0);
  };
  // Caixinha de verdade: tocar marca/desmarca no Ritual (Élton, 31/10: "eu toco e não marca")
  ligarCaixinhasDoDia();
  const caixa = (tk) => {
    if (tk.cancelled) return '🚫';
    _tarefasDaLista.set(`${id}|${tk.id}`, tk);
    return `<button type="button" class="pet-dia-check" data-dia="${id}" data-tk="${_esc(tk.id)}" aria-label="Marcar ${_esc(tk.title)}">${tk.done ? '✅' : '⬜'}</button>`;
  };
  const linha = (tk) => `${caixa(tk)} ${tk.startTime ? `<b>${tk.startTime.slice(0, 5)}</b> ` : ''}${tk.cancelled ? `<s>${_esc(tk.title)}</s>` : _esc(tk.title)}` +
    (tk.desc ? `<br><small style="opacity:.75;margin-left:22px">${_esc(tk.desc)}</small>` : '');
  // Sem turno (ou turno que não existe mais) vai pro primeiro, como no Ritual
  const porTurno = new Map(shifts.map(s => [s.id, []]));
  for (const tk of tks) (porTurno.get(tk.shiftId) || porTurno.get(shifts[0]?.id) || (porTurno.set('_', []).get('_'))).push(tk);
  const blocos = [];
  for (const s of [...shifts, { id: '_' }]) {
    const l = (porTurno.get(s.id) || []).sort(ordem);
    if (!l.length) continue;
    blocos.push((s.name && shifts.length > 1 ? `<b>${_esc(s.icon || '')} ${_esc(s.name)}</b><br>` : '') + l.map(linha).join('<br>'));
  }
  const feitas = tks.filter(tk => tk.done).length;
  return `<span class="pet-dia-lista" data-dia="${id}">📋 <strong>${titulo} ${quando}</strong> · <span class="pet-dia-feitas">${feitas}</span>/${tks.length} feitas<br><br>${blocos.join('<br><br>')}</span>`;
}

// Toque na caixinha da lista do dia: grava done (com a pergunta do treino/leitura,
// como no Ritual) e atualiza o ✅ e a contagem na própria mensagem.
const _tarefasDaLista = new Map();   // "dia|id" → tarefa
let _caixinhasLigadas = false;
function ligarCaixinhasDoDia() {
  if (_caixinhasLigadas) return;
  const box = document.getElementById('pet-messages');
  if (!box) return;
  _caixinhasLigadas = true;
  box.addEventListener('click', async (e) => {
    const btn = e.target.closest('.pet-dia-check');
    if (!btn || btn.disabled) return;
    const tk = _tarefasDaLista.get(`${btn.dataset.dia}|${btn.dataset.tk}`);
    if (!tk) return;
    btn.disabled = true;
    const marcar = !tk.done;
    try {
      let registro = {};
      if (marcar) {
        const cat = (await getCategories().catch(() => [])).find(c => c.id === tk.categoryId);
        if (TRN.tipoRegistro(cat)) registro = await TRN.perguntarAoConcluir(cat, tk, null, btn.dataset.dia);
      }
      await updateDayTask(btn.dataset.dia, tk.id, { done: marcar, ...(registro.patch || {}) });
      tk.done = marcar;
      if (registro.patch) Object.assign(tk, registro.patch);
      btn.textContent = marcar ? '✅' : '⬜';
      const lista = btn.closest('.pet-dia-lista'), cont = lista?.querySelector('.pet-dia-feitas');
      if (cont) cont.textContent = Math.max(0, Number(cont.textContent) + (marcar ? 1 : -1));
      if (registro.msg) addMessage(registro.msg, 'bot');
    } catch (err) {
      console.warn('[pet-lista-dia]', err);
      addMessage('Não consegui marcar agora 😕 Tenta de novo daqui a pouco.', 'bot');
    }
    btn.disabled = false;
  });
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.12: CONTAS A PAGAR EM LOTE
// ═══════════════════════════════════════════════════════════════
// Cada item vira compromisso da atividade "Contas a pagar" (descrição = nome
// da conta), todo mês no mesmo dia e com lembrete. O que já está agendado
// (regra, mensal ou tarefa do próximo dia) é pulado. Outra conta no mesmo dia
// com outro nome ("Faculdade" x "FIAP") vem desmarcada no card pra pessoa decidir.
async function tentarContasLote(text) {
  const itens = PCT.lerLoteDeContas(text);
  if (!itens) return undefined;
  const prof = await getProfile().catch(() => null);
  const regras = (Array.isArray(prof?.recurrenceRules) ? prof.recurrenceRules : []).filter(r => r.freq === 'monthly');
  const mensais = Array.isArray(prof?.monthlyCommitments) ? prof.monthlyCommitments : [];
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const anchor = dayId(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
  const linhas = [];
  for (const it of itens) {
    const data = nextOccurrence({ freq: 'monthly', interval: 1, dayOfMonth: it.dia, anchor }, hoje);
    const tasks = await getDayTasks(dayId(data)).catch(() => []);
    const doDia = [...regras.filter(r => r.dayOfMonth === it.dia), ...mensais.filter(m => m.dayOfMonth === it.dia), ...(tasks || [])];
    const jaTem = [...regras, ...mensais, ...(tasks || [])].some(x => PCT.mesmaConta(it.nome, x));
    const outras = [...new Set(doDia.filter(x => PCT.ehContaAPagar(x) && x.desc && !PCT.mesmaConta(it.nome, x)).map(x => x.desc.trim()))];
    linhas.push({ ...it, data, jaTem, outras });
  }
  const novas = linhas.filter(l => !l.jaTem);
  if (!novas.length) return `Todas essas contas já estão agendadas ✅ (${linhas.map(l => _esc(l.nome)).join(', ')}).`;
  cardContasLote(linhas);
  return null;
}

// "Remova a conta a pagar da academia", "tira o boleto da luz": acha a conta
// pelo nome (descrição) nas regras mensais e apaga a regra + os próximos meses.
// Sem isso a regra recriava a conta todo mês, mesmo apagando na tela.
async function tentarExcluirConta(text) {
  if (!PCT.ehApagarConta(text)) return undefined;
  const prof = await getProfile().catch(() => null);
  const regras = (Array.isArray(prof?.recurrenceRules) ? prof.recurrenceRules : []).filter(r => r.freq === 'monthly');
  const mensais = Array.isArray(prof?.monthlyCommitments) ? prof.monthlyCommitments : [];
  const achadas = PCT.contasCitadas([...regras, ...mensais], text);
  if (!achadas.length) {
    // Falou "conta a pagar" com todas as letras: não cai no apagar de atividade
    if (!/\bcontas?\s+a\s+pagar\b|\bboletos?\b|\bfaturas?\b/i.test(text)) return undefined;
    const todas = [...new Set([...regras, ...mensais].filter(PCT.ehContaAPagar).map(c => String(c.desc || '').trim()).filter(Boolean))];
    return todas.length
      ? `Não achei essa nas tuas contas a pagar 🤔 As que estão cadastradas: ${todas.map(_esc).join(', ')}. Qual eu apago?`
      : 'Tu ainda não tem nenhuma conta a pagar cadastrada.';
  }
  const porNome = new Map();   // nome normalizado -> { nome, dias }
  for (const c of achadas) {
    const k = PCT.normNome(c.desc);
    if (!porNome.has(k)) porNome.set(k, { nome: c.desc.trim(), dias: new Set() });
    if (c.dayOfMonth) porNome.get(k).dias.add(String(c.dayOfMonth).padStart(2, '0'));
  }
  const nomes = [...porNome.values()];
  const rot = (n) => `<b>${_esc(n.nome)}</b>${n.dias.size ? ` (todo dia ${[...n.dias].join(', ')})` : ''}`;
  cardConfirmarLista(`🗑️ Apagar ${nomes.length === 1 ? 'a conta a pagar' : 'as contas a pagar'} ${nomes.map(rot).join(', ')}?<br><small>Para de repetir e some dos próximos meses. Os meses que já passaram ficam.</small>`, async () => {
    const n = await apagarContas(new Set(porNome.keys()), new Set(achadas.map(c => c.groupId).filter(Boolean)));
    return `✅ Apaguei ${nomes.map(x => `<strong>${_esc(x.nome)}</strong>`).join(', ')} das contas a pagar${n ? ` (${n} dia${n === 1 ? '' : 's'} na agenda)` : ''}. Não volta mais.`;
  }, null);
  return null;
}

async function apagarContas(nomes, grupos) {
  const bate = (x) => (grupos.has(x.recurrenceGroupId) || grupos.has(x.groupId)) ||
    (PCT.ehContaAPagar(x) && nomes.has(PCT.normNome(x.desc)));
  const prof = await getProfile().catch(() => null);
  const patch = {};
  const regras = Array.isArray(prof?.recurrenceRules) ? prof.recurrenceRules : [];
  if (regras.some(bate)) patch.recurrenceRules = regras.filter(x => !bate(x));
  const mensais = Array.isArray(prof?.monthlyCommitments) ? prof.monthlyCommitments : [];
  if (mensais.some(bate)) patch.monthlyCommitments = mensais.filter(x => !bate(x));
  if (Object.keys(patch).length) await setProfile(patch);
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const fim = new Date(hoje); fim.setDate(fim.getDate() + 400);
  const dias = await fetchDaysRange(hoje, fim).catch(() => []);
  let n = 0;
  for (const d of dias) for (const x of d.tasks || []) if (!x.done && bate(x)) { try { await deleteDayTask(d.id, x.id); n++; } catch { /* segue */ } }
  return n;
}

function cardContasLote(linhas) {
  const box = document.getElementById('pet-messages');
  if (!box) return;
  const dd = (n) => String(n).padStart(2, '0');
  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot';
  div.innerHTML = `<span class="pet-preview-card">
      <span class="pet-preview-title">💸 Criar <strong>Contas a pagar</strong> (compromisso), todo mês no mesmo dia e com lembrete?</span>
      <span class="pet-contas-lista">${linhas.map((l, i) => l.jaTem
        ? `<span class="pet-conta pet-conta-ja">✔️ ${_esc(l.nome)} · dia ${dd(l.dia)} <em>já agendada</em></span>`
        : `<label class="pet-conta"><input type="checkbox" data-i="${i}" ${l.outras.length ? '' : 'checked'}> ${_esc(l.nome)} · dia ${dd(l.dia)}${l.outras.length ? ` <em>dia ${dd(l.dia)} já tem: ${l.outras.map(_esc).join(', ')}. É a mesma?</em>` : ''}</label>`).join('')}</span>
      <button class="pet-reg-btn" data-ok>✅ Criar</button>
      <button class="pet-choice-btn" data-nao>Cancelar</button>
    </span>`;
  const ok = div.querySelector('[data-ok]'), nao = div.querySelector('[data-nao]');
  ok.addEventListener('click', async () => {
    const marcadas = [...div.querySelectorAll('input[data-i]:checked')].map(c => linhas[Number(c.dataset.i)]);
    if (!marcadas.length) { addMessage('Marca pelo menos uma conta 🙂', 'bot'); return; }
    ok.disabled = nao.disabled = true; ok.textContent = 'Criando…';
    div.querySelectorAll('input[data-i]').forEach(c => { c.disabled = true; });
    const feitas = [];
    try {
      for (const l of marcadas) {
        const grpId = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        const cat = await executeRegistro(PCT.TITULO_CONTA, false, l.data, '', l.nome, true, grpId);
        await salvarRegra({
          groupId: grpId, title: PCT.TITULO_CONTA, desc: l.nome, kind: 'commitment', startTime: '',
          categoryId: cat?.id || null, icon: cat?.icon || '', reminderEnabled: true,
          freq: 'monthly', interval: 1, dayOfMonth: l.dia, anchor: dayId(l.data),
        });
        feitas.push(l);
      }
      ok.textContent = '✅ Feito'; ok.classList.add('pet-reg-done'); nao.remove();
      addMessage(`✅ Criei ${feitas.length === 1 ? '1 conta' : `${feitas.length} contas`} a pagar. ${feitas.length === 1 ? "Repete" : "Repetem"} todo mês no mesmo dia, com lembrete:<br>${feitas.map(l => `• ${_esc(l.nome)} · dia ${dd(l.dia)}`).join('<br>')}`, 'bot');
    } catch (err) {
      console.error('[pet-contas]', err);
      ok.textContent = '✅ Feito em parte'; nao.remove();
      addMessage(`Criei ${feitas.length} e parei num erro 😕 ${_esc(err.message || '')}. Manda a lista de novo que eu pulo as que já foram.`, 'bot');
    }
  });
  nao.addEventListener('click', () => { ok.disabled = nao.disabled = true; nao.textContent = 'Cancelado'; ok.remove(); });
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.13: CONFIGURAR O APP CONVERSANDO
// Horário padrão de acordar/dormir, tema, abrir tela e as atividades da Home
// (listar, criar, renomear, ícone, cor, excluir). Leitores em pet-config.js.
// Tudo que grava passa por card; abrir tela e tema são na hora (dá pra voltar).
// ═══════════════════════════════════════════════════════════════
// Depois de mudar perfil/atividades: a tela aberta redesenha com o dado novo
function _redesenharTela() {
  if (/^#\/(home|ritual|desempenho)\b/.test(location.hash || '')) { try { forceRender(); } catch { /* sem tela */ } }
}

const EXPLICA_TITULO_DESCRICAO =
  '📌 <b>Título</b> é a <b>atividade</b>: o que tu faz sempre (Academia, Leitura, Contas a pagar). É ele que conta no Desempenho, nos Objetivos e na sequência.<br>' +
  '📝 <b>Descrição</b> é o <b>detalhe daquela vez</b>: o que muda de um dia pro outro (treino de perna, capítulo 3, conta de luz).<br><br>' +
  'Exemplo: título <b>Academia</b>, descrição <b>treino de perna</b>. Assim a academia conta no teu objetivo e tu ainda sabe o que treinou.<br>' +
  'Pra mim, fala assim: <em>"agenda academia amanhã às 7h, descrição treino de perna"</em>. Se tu falar só "aniversário da Grazi", eu te pergunto em qual atividade ele entra e guardo o nome na descrição.';

async function tentarConfig(text) {
  if (PCF.lerDuvidaTituloDescricao(text)) return EXPLICA_TITULO_DESCRICAO;
  const t = PR.semPedido(text);
  const tela = PCF.lerAbrirTela(t);
  if (tela) {
    if (tela.rota === 'financeiro') {   // card da Caixa de Ferramentas (26/11), abre por cima
      setTimeout(() => import('./screens/tela-financeiro.js').then(m => m.abrirFinanceiroTela()).catch(() => {}), 400);
      return `Abrindo ${tela.nome} 👉`;
    }
    if (tela.rota === 'castelo') {
      setTimeout(() => import('./castelo-ui.js?v=20261230b').then(m => m.abrirMeuCastelo()).catch(() => {}), 400);
    } else if (tela.rota === 'metodo' || tela.rota === 'ferramentas') {
      setTimeout(() => import('./ferramentas-ui.js').then(m => { m.ligarFerramentas(); (tela.rota === 'metodo' ? m.abrirMetodo : m.abrirFerramentas)(); }).catch(() => {}), 400);
      return `Abrindo ${tela.nome} 👉`;
    }
    setTimeout(() => navigate(tela.rota), 400);
    return `Abrindo ${tela.nome} 👉`;
  }
  const tema = PCF.lerTema(t);
  if (tema) {
    const atual = currentTheme();
    const novo = tema === 'trocar' ? (atual === 'dark' ? 'light' : 'dark') : tema;
    if (novo === atual) return `O app já está no tema ${novo === 'dark' ? 'escuro 🌙' : 'claro ☀️'}.`;
    applyTheme(novo);
    return `Pronto, tema ${novo === 'dark' ? 'escuro 🌙' : 'claro ☀️'}. Se quiser voltar, é só pedir.`;
  }
  const hp = PCF.lerHorarioPadrao(t);
  if (hp) return configHorarioPadrao(hp);
  const atv = PCF.lerAtividadeConfig(t);
  if (atv) return configAtividade(atv);
  return undefined;
}

async function configHorarioPadrao(hp) {
  const partes = [];
  if (hp.acordar) partes.push(`⏰ Acordar: <b>${hp.acordar}</b>`);
  if (hp.dormir) partes.push(`🌙 Dormir: <b>${hp.dormir}</b>`);
  cardConfirmarLista(`Horário padrão:<br>${partes.join('<br>')}`, async () => {
    const patch = {};
    if (hp.acordar) patch.defaultWakeTime = hp.acordar;
    if (hp.dormir) patch.defaultSleepTime = hp.dormir;
    await setProfile(patch);
    _redesenharTela();
    return '✅ Horário padrão salvo. Tua meta de sono segue esse horário.';
  }, null);
  return null;
}

async function configAtividade(p) {
  const cats = await getCategories().catch(() => null);
  if (!cats) return 'Não consegui abrir tuas atividades agora 😕 Tenta de novo daqui a pouco.';
  const lista = () => cats.length ? cats.map(c => `${c.icon || '🏷️'} ${_esc(c.name)}`).join('<br>') : '(nenhuma ainda)';
  if (p.tipo === 'listar') return cats.length ? `📋 Tuas atividades (${cats.length}):<br>${lista()}` : 'Tu ainda não tem atividades cadastradas. Diz "cria a atividade Leitura" que eu crio.';
  if (p.tipo === 'criar') {
    if (!p.nome) return 'Qual o nome da atividade? Ex.: "cria a atividade Leitura".';
    const ja = PCF.acharAtividade(cats, p.nome);
    if (ja && _limpoTxt(ja.name) === _limpoTxt(p.nome)) return `Tu já tem a atividade ${ja.icon || '🏷️'} <b>${_esc(ja.name)}</b>.`;
    const icon = _emojiAtividade(p.nome);
    const color = _CATCOLORS[cats.length % _CATCOLORS.length];
    cardConfirmarLista(`➕ Criar a atividade ${icon} <b>${_esc(p.nome)}</b>?`, async () => {
      const order = cats.length ? Math.max(...cats.map(x => x.order || 0)) + 1 : 1;
      await saveCategory(null, { name: p.nome, icon, color, order, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] });
      _redesenharTela();
      return `✅ Atividade criada. Pra trocar o ícone ou a cor é só pedir.`;
    }, null);
    return null;
  }
  const c = PCF.acharAtividade(cats, p.nome);
  // Não achou: pergunta o nome certo e mostra as que existem
  if (!c) return `🤔 Não encontrei a atividade <b>${_esc(p.nome || '')}</b>. Me diz o nome exato. Tuas atividades:<br>${lista()}`;
  const nomeC = `${c.icon || '🏷️'} <b>${_esc(c.name)}</b>`;
  const salvar = (patch, msg) => async () => {
    await saveCategory(c.id, { ...c, ...patch });   // ...c: guarda o lembrete e o resto do extra
    _redesenharTela();
    return { msg, desfazer: () => saveCategory(c.id, { ...c }) };
  };
  if (p.tipo === 'renomear') {
    if (!p.novo) return 'Pra qual nome? Ex.: "renomeia a atividade Academia pra Musculação".';
    cardConfirmarLista(`✏️ Renomear ${nomeC} pra <b>${_esc(p.novo)}</b>?`, salvar({ name: p.novo }, '✅ Nome trocado. As tarefas que já estão no Ritual continuam com o nome antigo.'), null);
    return null;
  }
  if (p.tipo === 'icone') {
    if (!p.icone) return `Qual emoji tu quer pra ${nomeC}? Manda junto, ex.: "troca o ícone da atividade ${_esc(c.name)} pra 🏋️".`;
    cardConfirmarLista(`🎨 Trocar o ícone de ${nomeC} pra ${p.icone}?`, salvar({ icon: p.icone }, '✅ Ícone trocado.'), null);
    return null;
  }
  if (p.tipo === 'cor') {
    if (!p.cor) return `Qual cor? Tenho: ${Object.keys(PCF.CORES).join(', ')}.`;
    cardConfirmarLista(`🎨 Trocar a cor de ${nomeC} pra <span style="display:inline-block;width:.9em;height:.9em;border-radius:50%;background:${p.cor};vertical-align:middle"></span> <b>${_esc(p.corNome)}</b>?`, salvar({ color: p.cor }, '✅ Cor trocada.'), null);
    return null;
  }
  if (p.tipo === 'excluir') {
    cardConfirmarLista(`🗑️ Excluir a atividade ${nomeC}?<br><small>Ela sai da tua biblioteca. As tarefas marcadas em dias do Ritual continuam lá.</small>`, async () => {
      await deleteCategory(c.id);
      _redesenharTela();
      return '✅ Atividade excluída.';
    }, null);
    return null;
  }
  return undefined;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.14: DESEMPENHO, REFLEXÃO DA SEMANA E OBJETIVOS PELO PET
// Consultas com as mesmas contas da tela Desempenho; reflexão e objetivos
// gravam com card. Leitores em pet-desempenho.js.
// ═══════════════════════════════════════════════════════════════
const _pctBarra = (p) => '🟩'.repeat(Math.round(p / 20)) + '⬜'.repeat(5 - Math.round(p / 20));
const _segundaDe = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.16: AJUDA PRA LEMBRAR DE REGISTRAR / TER CONSTÂNCIA
// A pessoa esquece de marcar o que fez ou de abrir o app. O Pet orienta e
// já oferece o que resolve: lembrete diário pra conferir o dia, sininho nas
// atividades de hoje e o passo a passo de instalar/avisos.
// ═══════════════════════════════════════════════════════════════
const TITULO_CONFERIR = 'Conferir o dia no Falcon';

function ajudaLembrar() {
  addChoices(
    'Normal isso! Constância vem de sistema, não de memória 💪 Três coisas que ajudam:<br><br>' +
    '⏰ <b>Um horário fixo pra conferir o dia.</b> Eu crio um lembrete todo dia, tipo às 21h, pra tu abrir o app e marcar o que fez.<br><br>' +
    '🔔 <b>Lembrete nas atividades com horário.</b> O celular avisa na hora de fazer e tu já marca ali mesmo.<br><br>' +
    '🗣️ <b>Fala comigo na hora que fizer:</b> <em>"fiz a academia"</em>. Se esquecer, no dia seguinte eu te pergunto o que ficou em branco.<br><br>' +
    '📲 Deixa o Falcon na tela inicial, perto do app que tu mais abre. Ver o ícone já lembra.<br><br>Quer que eu já faça alguma?',
    [
      { label: '⏰ Lembrete diário pra conferir', action: () => { escolherHoraConferir(); return null; } },
      { label: '🔔 Lembrete nas atividades de hoje', action: () => lembreteNasDeHoje() },
      { label: '📲 Instalar e ativar avisos', action: () => cmdNotificacoesAjuda() },
    ]);
  return null;
}

function escolherHoraConferir() {
  addChoices('Que horas é melhor pra tu conferir o dia?', ['08:00', '12:00', '18:00', '21:00', '22:00'].map(h => ({
    label: h, action: () => { criarConferirDiario(h); return null; },
  })));
}

// Compromisso diário com lembrete, igual ao "Repetir: todo dia" da tela:
// entra hoje e no resto da semana, e no modelo dos 7 dias da semana.
async function criarConferirDiario(hora) {
  const tmpl0 = await getWeekdayTemplate(new Date().getDay()).catch(() => []);
  if ((tmpl0 || []).some(x => _limpoTxt(x.title) === _limpoTxt(TITULO_CONFERIR))) {
    addMessage(`Tu já tem o <b>${TITULO_CONFERIR}</b> todo dia ✅ Pra mudar a hora: <em>"editar horário do compromisso conferir para 21h"</em>.`, 'bot');
    return;
  }
  cardConfirmarLista(`⏰ Criar <strong>${TITULO_CONFERIR}</strong> todo dia às <strong>${hora}</strong>, com lembrete?`, async () => {
    const shifts = await getShifts().catch(() => []);
    const grpId = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const base = {
      activityId: null, title: TITULO_CONFERIR, desc: 'Abrir o app e marcar o que fiz hoje', kind: 'commitment',
      startTime: hora, shiftId: pickShift(shifts, hora), categoryId: null, icon: '✅',
      done: false, reminderEnabled: true, recurrenceType: 'daily', recurrenceGroupId: grpId,
    };
    // Hoje e os próximos dias até domingo (as semanas seguintes vêm do modelo)
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const restantes = hoje.getDay() === 0 ? 0 : 7 - hoje.getDay();
    for (let i = 0; i <= restantes; i++) {
      const d = new Date(hoje); d.setDate(hoje.getDate() + i);
      const id = dayId(d);
      const tasks = await getDayTasks(id).catch(() => []);
      if (tasks.some(x => _limpoTxt(x.title) === _limpoTxt(TITULO_CONFERIR))) continue;
      await addDayTask(id, { ...base, order: tasks.length });
    }
    const { recurrenceType, done, ...modelo } = base;
    for (let dow = 0; dow < 7; dow++) {
      const lista = (await getWeekdayTemplate(dow).catch(() => [])) || [];
      if (lista.some(x => x.recurrenceGroupId === grpId)) continue;
      await setWeekdayTemplate(dow, [...lista, { ...modelo, recurrenceType: 'daily', order: lista.length }]);
    }
    _redesenharTela();
    return `Pronto! Todo dia às ${hora} eu te lembro de conferir o dia ⏰ Quando abrir, é só me falar o que fez.`;
  }, null);
}

// Liga o sininho nas atividades de HOJE que têm horário e ainda não foram feitas
async function lembreteNasDeHoje() {
  const id = dayId(new Date());
  const tasks = (await getDayTasks(id).catch(() => [])).filter(x => !x.done && !x.cancelled && x.startTime);
  const sem = tasks.filter(x => !x.reminderEnabled).sort((a, b) => a.startTime.localeCompare(b.startTime));
  if (!tasks.length) return 'Hoje tu não tem atividade com horário pendente. Quando agendar uma, fala <em>"com lembrete"</em> que eu ligo o aviso 🔔';
  if (!sem.length) return 'Tuas atividades de hoje com horário já estão com lembrete 🔔';
  cardConfirmarLista(`🔔 Ligar o lembrete em ${sem.length} atividade(s) de hoje?<br><small>${sem.map(x => `${_esc(x.startTime.slice(0, 5))} · ${_esc(x.title)}`).join('<br>')}</small>`, async () => {
    for (const x of sem) await updateDayTask(id, x.id, { reminderEnabled: true });
    _redesenharTela();
    return 'Lembretes ligados 🔔 O celular avisa na hora de cada uma.';
  }, null);
  return null;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.17: DESAFIOS PELO PET
// Ver, ranking, entrar (na lista ou com código), sair, check-in e criar.
// A leitura do pedido fica em pet-desafios.js; a gravação usa as MESMAS
// funções da aba Desafios (desafios.js), sempre depois do card.
// Privacidade igual à tela: ranking com nomes só pra quem está dentro;
// desafio oficial de fora mostra só o placar sem nomes.
// ⚠️ Quando a tela de Desafios mudar, atualizar isto junto (e o Worker).
// ═══════════════════════════════════════════════════════════════
const _diaDesafio = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const _medalha = (i) => (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}º`);
const _unDesafio = (d) => (d.unidade ? ' ' + _esc(d.unidade) : '');

function _redesenharDesafios() {
  if (/^#\/(desafios|chat|desempenho)\b/.test(location.hash || '')) { try { forceRender(); } catch { /* sem tela */ } }
}

async function _carregarDesafios() {
  const [D, M, A] = await Promise.all([import('./desafios.js'), import('./desafios-moldes.js'), import('./autenticacao.js')]);
  const [desafios, parts, checks] = await Promise.all([D.fetchDesafios(), D.fetchParticipantes(), D.fetchCheckins()]);
  const uid = A.auth.currentUser?.uid;
  const email = A.auth.currentUser?.email || '';
  // sou = estou no desafio (aluno ou mentor); aluno = faço os exercícios.
  // parts só tem os alunos: o mentor fica em D.souMentor (Élton, 03/11)
  const aluno = (d) => parts.some(x => x.desafio_id === d.id && x.user_id === uid);
  const mentor = (d) => D.souMentor(d.id, uid);
  const sou = (d) => aluno(d) || mentor(d);
  return { D, M, uid, email, desafios, parts, checks, sou, aluno, mentor };
}

// Mesmo nome que a tela usa ao entrar (aparece no ranking dos participantes)
async function _meuNomeDesafio(email) {
  const p = await getProfile().catch(() => null);
  return (p?.preferredName || p?.fullName || (email || '').split('@')[0] || 'Falcão').trim();
}

// Rodadas do mesmo desafio têm o mesmo nome: entre iguais, fica a mais nova
function _rodadaMaisNova(lista) {
  const chave = (d) => `${PDF.norm(d.titulo)}|${d.tipo || ''}`;
  const quando = (d) => String(d.data_inicio || d.created_at || '') + String(d.rodada || 0).padStart(4, '0');
  const melhor = new Map();
  for (const d of lista) { const k = chave(d); if (!melhor.has(k) || quando(d) > quando(melhor.get(k))) melhor.set(k, d); }
  return lista.filter(d => melhor.get(chave(d)) === d);
}

const _soMentor = '🧭 Tu é o mentor desse desafio: só acompanha, não manda prova. Fala <em>"como estão os participantes?"</em> que eu te mostro como cada um está.';

// Mentor (Élton, 03/11): como cada aluno está no desafio (hoje + até ontem)
async function desafioAlunos(d, c) {
  const hoje = _diaDesafio();
  const alunos = c.parts.filter(x => x.desafio_id === d.id);
  const checks = c.checks.filter(x => x.desafio_id === d.id);
  const tit = `🧭 <b>${_esc(d.titulo)}</b>`;
  if (!alunos.length) return `${tit}<br>Ninguém entrou ainda.${d.codigo ? ` Código do convite: <b>${_esc(d.codigo)}</b>.` : ''}`;
  if (c.M.aindaNaoComecou(d)) return `${tit}<br>${alunos.length === 1 ? '1 participante' : `${alunos.length} participantes`} no desafio. 📅 ${c.M.textoComeca(d)}.`;
  const rel = c.M.relatorioDoDesafio(d, alunos, checks, [], hoje);
  const meta = d.max_por_dia || d.meta_diaria;
  const linha = (g) => {
    const cs = checks.filter(x => x.user_id === g.user_id && x.dia === hoje);
    const soma = cs.reduce((n, x) => n + (x.quantidade || 0), 0);
    const st = cs.some(x => x.doente) ? '🤒 doente hoje' : !cs.length ? '⏳ ainda não mandou hoje'
      : d.tipo === 'largar' ? (soma > 0 ? '✅ dia limpo hoje' : '😔 hoje não conseguiu')
      : meta && soma < meta ? `🔸 hoje ${soma} de ${meta}` : '✅ fez hoje';
    const ate = g.total ? ` · ${g.cumpridos} de ${g.total} dias até ontem${g.faltas.length ? `, faltou ${g.faltas.length}` : ' 🔥'}` : '';
    return `• <b>${_esc(g.nome)}</b>: ${st}${ate}${g.sumiu ? ' · 👻 sumiu 3 dias' : ''}`;
  };
  return `${tit}<br>${rel.gente.map(linha).join('<br>')}`;
}

async function tentarDesafios(text) {
  const p = PDF.lerDesafio(PR.semPedido(text));
  if (!p) return undefined;
  if (p.acao === 'corrida_ajuda') return desafioCorridaAjuda(p.abrir);
  p.texto = text;
  let c;
  try { c = await _carregarDesafios(); }
  catch (e) { console.warn('[pet-desafios]', e); return 'Não consegui abrir os desafios agora 😕 Tenta de novo daqui a pouco.'; }
  const meus = c.desafios.filter(c.sou), fora = c.desafios.filter(d => !c.sou(d));
  const citou = !!(p.nome || p.molde);

  // Conversa do grupo (sala do desafio): mandar, ler, abrir
  if (/^grupo_/.test(p.acao)) {
    const grupos = meus.filter(d => d.modalidade !== 'individual');
    const fazer = (d) => p.acao === 'grupo_enviar' ? desafioGrupoEnviar(d, p, c)
      : p.acao === 'grupo_abrir' ? desafioGrupoAbrir(d, c) : desafioGrupoLer(d, c);
    if (!grupos.length) return 'Tu não está em nenhum desafio em grupo agora. Desafio só teu não tem conversa.';
    let achados = PDF.acharDesafio(grupos, p.pedido || text);
    if (!achados.length && grupos.length === 1) achados = grupos;
    if (!achados.length && citou) return 'Não achei esse grupo entre os teus desafios 🤔 Fala <em>"meus desafios"</em> que eu te mostro.';
    if (achados.length === 1) return fazer(achados[0]);
    addChoices('Qual grupo?', (achados.length ? achados : grupos).slice(0, 6).map(d => ({
      label: `${c.M.emojiDoTipo(d.tipo)} ${d.titulo}`, action: () => fazer(d),
    })));
    return null;
  }

  // Escolhe o desafio citado na lista; se não citou e só tem um, é ele
  const escolher = (lista, fazer, vazio, naoAchei) => {
    if (!lista.length) return vazio;
    lista = _rodadaMaisNova(lista);   // rodadas antigas aparecem no relatório da nova
    let achados = PDF.acharDesafio(lista, text);
    if (!achados.length && !citou && lista.length === 1) achados = lista;
    if (!achados.length && citou) return naoAchei;
    if (achados.length === 1) return fazer(achados[0]);
    const opcoes = achados.length ? achados : lista;
    addChoices('Qual desafio?', opcoes.slice(0, 6).map(d => ({
      label: `${c.M.emojiDoTipo(d.tipo)} ${d.titulo}`, action: () => fazer(d),
    })));
    return null;
  };

  switch (p.acao) {
    case 'criar': return desafioCriar(p, c);
    case 'proposta': return desafioProposta(p, c);
    case 'print': {
      const P = await import('./desafios-prova.js');
      const pend = c.desafios.find(d => P.corridaPendente(d.id));
      if (!pend) return 'Não tem corrida no meio hoje. Pra começar: <em>"corri no desafio"</em>.';
      const x = P.corridaPendente(pend.id);
      return _botaoProva(pend, { quantidade: x.quantidade || 1, exercicio: x.exercicio || null }, `${P.proximoPassoCorrida(pend.id).dica} (<b>${_esc(pend.titulo)}</b>)`, c);
    }
    case 'regras':
      return escolher(citou ? c.desafios : (meus.length ? meus : c.desafios), (d) => desafioRegras(d, c),
        `📜 <b>Regras do Falcon (valem pra todo desafio)</b><br>${c.M.REGRAS_FIXAS.map(x => `• ${_esc(x)}`).join('<br>')}`, 'Não achei esse desafio 🤔 Fala <em>"quais desafios tem?"</em> que eu te mostro.');
    case 'codigo': return desafioCodigo(p.codigo, c);
    case 'sugerir_prenda': return desafioSugerirPrenda(p.sugestao);
    case 'mural': {
      (await import('./desafios-prendas.js')).abrirMural();
      return '🎭 Abri o <b>Mural das Prendas</b>: quem não concluiu o desafio paga ali, e cada vídeo fica 7 dias.';
    }
    case 'prenda': {
      const comPrenda = meus.filter(d => d.prenda);
      // Sem citar o desafio: só os que a pessoa deve (e ainda não pagou)
      if (!citou && comPrenda.length) {
        const pagas = await c.D.fetchPrendas();
        const devo = comPrenda.filter(d => !pagas.some(x => x.desafio_id === d.id && x.user_id === c.uid)
          && c.M.devePrendaNoGrupo(d, c.uid, c.parts.filter(x => x.desafio_id === d.id), c.checks.filter(x => x.desafio_id === d.id)));
        if (!devo.length) return 'Tu não deve prenda em nenhum desafio agora 🦅 No fim de cada desafio, paga só quem mais falhou (empate = todos os empatados).';
        if (devo.length === 1) return desafioPrenda(devo[0], c);
        addChoices('Tu deve prenda em mais de um. Qual vai pagar agora?', devo.slice(0, 6).map(d => ({ label: `${c.M.emojiDoTipo(d.tipo)} ${d.titulo}`, action: () => desafioPrenda(d, c) })));
        return null;
      }
      return escolher(comPrenda, (d) => desafioPrenda(d, c),
        'Tu não está em nenhum desafio com prenda agora 🦅',
        'Não achei esse desafio com prenda entre os teus 🤔 Fala <em>"meus desafios"</em> que eu te mostro.');
    }
    case 'convidar':
      return escolher(meus.filter(d => d.modalidade === 'amigos' && d.codigo), (d) => desafioConvidar(d, p, c),
        'Convite é pra desafio com amigos, e tu não está em nenhum agora. Fala <em>"cria um desafio de leitura com os amigos"</em> que eu monto.',
        'Não achei esse desafio com amigos entre os teus 🤔 Fala <em>"meus desafios"</em> que eu te mostro.');
    case 'entrar': {
      const jaEstou = citou ? PDF.acharDesafio(meus, text) : [];
      if (jaEstou.length === 1 && !PDF.acharDesafio(fora, text).length) return `Tu já está no desafio <b>${_esc(jaEstou[0].titulo)}</b> 🦅`;
      return escolher(fora.filter(d => d.modalidade === 'oficial'), (d) => desafioEntrar(d, c),
        'Não tem desafio aberto pra entrar agora. Se um amigo te convidou, me fala o código: <em>"entra com o código ABC123"</em>.',
        'Não achei esse desafio aberto 🤔 Se foi um amigo que criou, pede o código e me fala: <em>"entra com o código ABC123"</em>.');
    }
    case 'alunos': {
      const meusM = c.desafios.filter(c.mentor);
      // Quem não é mentor: "como estão os participantes?" = ranking do desafio
      if (!meusM.length && meus.length) return escolher(meus, (d) => desafioRanking(d, c), '', 'Não achei esse desafio entre os teus 🤔');
      return escolher(meusM, (d) => desafioAlunos(d, c),
        'Tu não é mentor de nenhum desafio agora. Pra ser, cria um desafio com amigos e escolhe <b>🧭 Só acompanhar (mentor)</b>, ou me fala <em>"cria um desafio de leitura com amigos, eu só acompanho"</em>.',
        'Não achei esse desafio entre os que tu é mentor 🤔');
    }
    case 'doente':
      if (meus.length && meus.every(c.mentor)) return _soMentor;
      return escolher(meus.filter(d => !c.M.encerrado(d) && c.aluno(d)), (d) => desafioDoente(d, c),
        'Tu não está em nenhum desafio rolando agora. Melhoras! 🦅', 'Não achei esse desafio entre os teus 🤔 Fala <em>"meus desafios"</em> que eu te mostro.');
    case 'sair':
      return escolher(meus, (d) => desafioSair(d, c, p),
        'Tu não está em nenhum desafio agora.', 'Não achei esse desafio entre os teus 🤔 Fala <em>"meus desafios"</em> que eu te mostro.');
    case 'relatorio': {
      // Sem citar: os encerrados primeiro (é pra isso que o relatório existe)
      const enc = meus.filter(d => c.M.encerrado(d));
      return escolher(citou || !enc.length ? meus : enc, (d) => desafioRelatorio(d, c),
        'Tu ainda não está em nenhum desafio, então não tem relatório pra mostrar.',
        'Não achei esse desafio entre os teus 🤔 Fala <em>"meus desafios"</em> que eu te mostro.');
    }
    case 'nova_rodada':
      return escolher(meus.filter(d => c.M.encerrado(d) && d.modalidade === 'amigos' && d.author_id === c.uid), (d) => desafioNovaRodada(d, p, c),
        'Nova rodada é pra desafio com amigos que já acabou e que tu criou, e não achei nenhum assim agora 🤔',
        'Não achei esse desafio entre os encerrados que tu criou 🤔 Fala <em>"meus desafios"</em> que eu te mostro.');
    case 'checkin': {
      const acabou = citou ? _rodadaMaisNova(PDF.acharDesafio(meus, text)) : [];
      if (acabou.length === 1 && c.M.encerrado(acabou[0])) return `🏁 O desafio <b>${_esc(acabou[0].titulo)}</b> acabou em ${c.M.dataCurta(c.M.fimDoDesafio(acabou[0]))}, não entra mais prova. Fala <em>"relatório do desafio"</em> que eu te mostro como foi.`;
      if (meus.length && meus.every(d => c.M.encerrado(d))) return '🏁 Teus desafios já acabaram, não entra mais prova. Fala <em>"relatório do desafio"</em> que eu te mostro como foi.';
    }
      if (meus.length && meus.filter(d => !c.M.encerrado(d)).every(c.mentor)) return _soMentor;
      return escolher(meus.filter(d => !c.M.encerrado(d) && c.aluno(d)), (d) => desafioCheckin(d, p, c),
        'Tu ainda não está em nenhum desafio. Fala <em>"quais desafios tem?"</em> que eu te mostro os abertos.',
        'Não achei esse desafio entre os teus 🤔 Fala <em>"meus desafios"</em> que eu te mostro.');
    case 'ranking': {
      const todos = [...meus, ...fora];
      return escolher(citou ? todos : meus, (d) => desafioRanking(d, c),
        'Tu ainda não está em nenhum desafio, então não tem ranking pra mostrar.',
        'Não achei esse desafio 🤔 Fala <em>"quais desafios tem?"</em> que eu te mostro.');
    }
    default: {
      if (citou) {
        const achados = PDF.acharDesafio(c.desafios, text);
        if (achados.length === 1) return desafioDetalhe(achados[0], c);
        if (achados.length > 1) return escolher(achados, (d) => desafioDetalhe(d, c), null, null);
      }
      return desafiosVisao(meus, fora, c);
    }
  }
}

// ── Sala do grupo (conversa do desafio) ──
// Abre a sala na Comunidade: na tela do chat avisa direto; fora dela deixa
// o pedido guardado e a Comunidade abre a sala ao montar.
function _abrirSalaDesafio(d) {
  const detalhe = { id: d.id, titulo: d.titulo, tipo: d.tipo };
  if (document.getElementById('chat-corpo')) {
    window.dispatchEvent(new CustomEvent('falcon:sala-desafio', { detail: detalhe }));
    return;
  }
  try { sessionStorage.setItem('falcon_sala_pendente', JSON.stringify(detalhe)); } catch { /* sem storage */ }
  location.hash = '#/desafios';
}
function _botaoAbrirGrupo(d) {
  return { label: '💬 Abrir o grupo', action: () => { _abrirSalaDesafio(d); return null; } };
}
function desafioGrupoAbrir(d, c) {
  _abrirSalaDesafio(d);
  return `Abrindo o grupo do <b>${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}</b> 💬`;
}
// As últimas mensagens do grupo, com quem falou e a hora (prova vem com 🎥)
async function desafioGrupoLer(d, c) {
  const C = await import('./chat.js');
  let msgs;
  try { msgs = await C.fetchSalaDesafio(d.id); }
  catch (e) { console.warn('[pet-grupo]', e); return 'Não consegui ler o grupo agora 😕 Tenta de novo daqui a pouco.'; }
  const nome = `${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}`;
  const ult = msgs.slice(-8);
  if (!ult.length) { addChoices(`💬 Ninguém falou nada no grupo do <b>${nome}</b> ainda.`, [_botaoAbrirGrupo(d)]); return null; }
  const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  // Depoimento com "📄 Conteúdo": o Pet mostra o resumo do que foi dito
  let resumos = new Map();
  if (ult.some(m => m.checkin_id)) {
    try { resumos = new Map((await (await import('./desafios.js')).fetchCheckins()).filter(k => k.conteudo?.resumo).map(k => [k.id, k.conteudo.resumo])); }
    catch { /* sem resumo */ }
  }
  const linhas = ult.map(m => {
    const quem = m.autor_id === c.uid ? 'Você' : _esc(m.autor_nome || 'Falcão');
    const txt = m.texto || (m.imagem_path ? '📷 Foto' : m.arquivo_path ? '🎧 Áudio/arquivo' : '');
    const corte = txt.length > 90 ? txt.slice(0, 88) + '…' : txt;
    const res = resumos.get(m.checkin_id);
    return `<b>${quem}</b> <small>${hora(m.created_at)}</small>: ${m.prova_video && !/🎥|🎙️|🏃/.test(txt) ? '🎥 ' : ''}${_esc(corte)}${res ? `<br>📄 <em>${_esc(res.length > 160 ? res.slice(0, 158) + '…' : res)}</em>` : ''}`;
  });
  addChoices(`💬 <b>Grupo · ${nome}</b><br>${linhas.join('<br>')}`, [_botaoAbrirGrupo(d)]);
  return null;
}
// Manda uma mensagem no grupo, sempre com card antes
function desafioGrupoEnviar(d, p, c) {
  const nome = `${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}`;
  if (!p.mensagem) return `O que eu mando no grupo do <b>${nome}</b>? Fala assim: <em>"manda no grupo do desafio: bora, galera"</em>.`;
  const msg = p.mensagem.slice(0, 2000);
  cardConfirmarLista(`💬 Mandar no grupo do <strong>${nome}</strong>?<br>“${_esc(msg)}”`, async () => {
    const C = await import('./chat.js');
    await C.enviarNoDesafio(d.id, msg, await C.meuNomeDeChat());
    return 'Mandei no grupo 🦅';
  }, null);
  return null;
}

// Convidar: pessoas do Falcon pelo nome (privado do app) ou WhatsApp
async function desafioConvidar(d, p, c) {
  const S = await import('./desafios-sala.js');
  const nome = `${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}`;
  // Convite só até o 1º dia do desafio (Élton, 18/10)
  if (c.M.convitesFechados(d)) return `🔒 O <b>${nome}</b> já começou, então os convites fecharam. Quem quiser entra na próxima rodada 🦅`;
  const parts = c.parts.filter(x => x.desafio_id === d.id);
  const botoes = [
    { label: '💬 Mandar no WhatsApp', action: () => { S.convidarNoWhatsApp(d); return null; } },
    { label: '📨 Escolher pessoas do Falcon', action: () => { S.abrirConvidar(d, parts, c.uid); return null; } },
  ];
  if (p.whatsapp && !p.pessoas?.length) { S.convidarNoWhatsApp(d); return `Abrindo o WhatsApp com o convite do <b>${nome}</b> 💬 (código <b>${_esc(d.codigo)}</b>).`; }
  if (!p.pessoas?.length) { addChoices(`📨 Convidar pro <b>${nome}</b> · código <b>${_esc(d.codigo)}</b>`, botoes); return null; }
  const C = await import('./chat.js');
  let membros = [];
  try { membros = await C.fetchMembros(); } catch { /* sem lista */ }
  const dentro = new Set(parts.map(x => x.user_id));
  const sem = (x) => PDF.norm(x || '');
  const achados = [], faltou = [], jaEsta = [];
  for (const pessoa of p.pessoas) {
    const q = sem(pessoa);
    const m = membros.filter(x => x.user_id !== c.uid && (sem(x.nome) === q || sem(x.nome).split(' ')[0] === q || sem(x.nome).startsWith(q + ' ')));
    if (m.length !== 1) { faltou.push(pessoa); continue; }
    if (dentro.has(m[0].user_id)) jaEsta.push(m[0].nome); else achados.push(m[0]);
  }
  const avisos = [
    jaEsta.length ? `${jaEsta.map(_esc).join(', ')} já está no desafio.` : '',
    faltou.length ? `Não achei no app: ${faltou.map(_esc).join(', ')}.` : '',
  ].filter(Boolean).join(' ');
  if (!achados.length) { addChoices(`${avisos || 'Não achei essas pessoas no app.'}<br>Dá pra convidar pelo WhatsApp ou escolher na lista:`, botoes); return null; }
  cardConfirmarLista(`📨 Convidar pro <strong>${nome}</strong>: ${achados.map(x => `<b>${_esc(x.nome)}</b>`).join(', ')}?<br><small>Vai no privado do app, com o código ${_esc(d.codigo)}.${avisos ? ' ' + avisos : ''}</small>`, async () => {
    const n = await S.convidarNoApp(d, achados.map(x => x.user_id));
    return `📨 Convite mandado pra ${n} ${n === 1 ? 'pessoa' : 'pessoas'} 🦅`;
  }, null);
  return null;
}

// Regras: as do desafio (exercícios), as do dono e as fixas do Falcon
function desafioRegras(d, c) {
  const ex = Array.isArray(d.exercicios) && d.exercicios.length ? d.exercicios : null;
  const linhas = [];
  if (c.M.textoProva(d)) linhas.push(`Prova: <b>${c.M.textoProva(d)}</b>`);
  if (ex) {
    linhas.push(`Até <b>${d.max_por_dia || d.meta_diaria || 1} por dia</b>, da lista: ${ex.map(_esc).join(', ')}`);
    if (d.nao_repetir !== false) linhas.push('Não pode repetir o exercício de ontem');
  }
  const dono = c.M.regrasDoDono(d);
  return `📜 <b>Regras · ${_esc(d.titulo)}</b>` +
    (linhas.length ? `<br>${linhas.map(x => `• ${x}`).join('<br>')}` : '') +
    (dono.length ? `<br><br><b>Do dono do desafio</b><br>${dono.map(x => `• ${_esc(x)}`).join('<br>')}` : '') +
    `<br><br><b>Do Falcon (valem sempre)</b><br>${c.M.regrasFixasDo(d).map(x => `• ${_esc(x)}`).join('<br>')}`;
}

// Corrida: passo a passo + botões (Strava por enquanto; o corredor do Falcon vem com o app de loja)
async function desafioCorridaAjuda(abrir) {
  const P = await import('./desafios-prova.js');
  if (abrir) { P.abrirStrava(); return 'Abrindo o Strava 🏃 Nos últimos minutos, volta aqui pra gravar o vídeo correndo.'; }
  addChoices(`🏃 <b>Como registrar a corrida</b><br>${P.PASSOS_CORRIDA.map((x, i) => `${i + 1}. ${x}`).join('<br>')}`, [
    { label: '🏃 Correr com o Falcon', action: () => { P.abrirStrava(); return null; } },
    { label: '📋 Abrir o passo a passo', action: () => { P.passoAPassoCorrida(); return null; } },
  ]);
  return null;
}

// Meus desafios (progresso de hoje e posição) + os oficiais abertos
function desafiosVisao(meus, fora, c) {
  const hoje = _diaDesafio();
  const linhas = meus.map(d => {
    const ck = c.checks.filter(x => x.desafio_id === d.id);
    const rk = PDF.ranking(d, c.parts.filter(x => x.desafio_id === d.id), ck);
    const eu = rk.findIndex(r => r.user_id === c.uid);
    const somei = PDF.somaHoje(ck, c.uid, hoje);
    const hojeTxt = d.meta_diaria ? `hoje ${somei}/${d.meta_diaria}${_unDesafio(d)}${somei >= d.meta_diaria ? ' ✅' : ''}`
      : (somei > 0 ? 'hoje ✅' : 'hoje ainda não');
    const dias = `${rk[eu]?.done || 0}${d.dias_total ? '/' + d.dias_total : ''} dias`;
    const pos = d.modalidade !== 'individual' && rk.length > 1 ? ` · ${_medalha(eu)} de ${rk.length}` : '';
    if (c.M.encerrado(d)) return `${c.M.emojiDoTipo(d.tipo)} <b>${_esc(d.titulo)}</b><br><small>🏁 encerrado · ${dias}${pos} · <em>"relatório do desafio ${_esc(d.titulo)}"</em></small>`;
    const relH = c.M.relatorioDoDesafio(d, c.parts.filter(x => x.desafio_id === d.id), ck, [], hoje);
    const euH = relH.gente.find(g => g.user_id === c.uid);
    const aviso = euH?.falhas ? `<br><small>⚠️ ${c.M.textoFalhas(euH)}. Continua fazendo${d.prenda ? ': no fim, quem mais falhou paga a prenda' : ''}.</small>` : '';
    return `${c.M.emojiDoTipo(d.tipo)} <b>${_esc(d.titulo)}</b><br><small>${hojeTxt} · ${dias}${pos}</small>${aviso}`;
  });
  const abertos = fora.filter(d => d.modalidade === 'oficial');
  let out = meus.length ? `🏆 <b>Teus desafios</b><br>${linhas.join('<br>')}` : 'Tu ainda não está em nenhum desafio.';
  if (abertos.length) out += `<br><br>🙋 <b>Abertos pra entrar</b><br>${abertos.slice(0, 6).map(d => `${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}`).join('<br>')}<br><small>Pra entrar: <em>"entra no desafio ${_esc(abertos[0].titulo)}"</em></small>`;
  else if (!meus.length) out += '<br>Cria um com os amigos: <em>"cria um desafio de água de 21 dias com amigos"</em>.';
  if (meus.length) out += '<br><br><small>Pra marcar: <em>"bebi 500 ml no desafio da água"</em> · <em>"marca o desafio de meditação"</em></small>';
  return out;
}

// Um desafio só: se estou dentro, meu progresso; se não, o que é e como entrar
function desafioDetalhe(d, c) {
  if (!c.sou(d)) {
    const meta = d.meta_diaria ? `Meta: <b>${d.meta_diaria}${_unDesafio(d)}</b> por dia` : 'Marcar feito uma vez por dia';
    addChoices(`${c.M.emojiDoTipo(d.tipo)} <b>${_esc(d.titulo)}</b><br><small>${_esc(d.descricao || '')}</small><br>${meta}${d.dias_total ? ` · ${d.dias_total} dias` : ''}${d.data_inicio ? ` · ${c.M.textoComeca(d)}` : ''}${d.prenda ? `<br>🎭 Quem mais falhar paga: ${_esc(d.prenda)}` : ''}<br>Tu ainda não está nele. Quer entrar?`,
      [{ label: '🙋 Entrar', action: () => desafioEntrar(d, c) }, { label: 'Agora não', action: () => 'Beleza 👍' }]);
    return null;
  }
  if (c.M.encerrado(d)) return desafioRelatorio(d, c);
  const hoje = _diaDesafio();
  const ck = c.checks.filter(x => x.desafio_id === d.id);
  const rk = PDF.ranking(d, c.parts.filter(x => x.desafio_id === d.id), ck);
  const eu = rk.findIndex(r => r.user_id === c.uid);
  const somei = PDF.somaHoje(ck, c.uid, hoje);
  const feitos = rk[eu]?.done || 0;
  let out = `${c.M.emojiDoTipo(d.tipo)} <b>${_esc(d.titulo)}</b><br>`;
  if (d.meta_diaria) {
    const falta = Math.max(0, d.meta_diaria - somei);
    out += `Hoje: <b>${somei}/${d.meta_diaria}${_unDesafio(d)}</b>${falta ? ` (faltam ${falta}${_unDesafio(d)})` : ' ✅ meta batida!'}`;
  } else out += somei > 0 ? 'Hoje: feito ✅' : 'Hoje: ainda não marcou';
  out += `<br>Dias cumpridos: <b>${feitos}${d.dias_total ? ' de ' + d.dias_total : ''}</b>`;
  if (d.modalidade !== 'individual' && rk.length > 1) out += `<br>Posição: ${_medalha(eu)} de ${rk.length}`;
  if (d.prenda) out += `<br>🎭 Quem mais falhar paga: ${_esc(d.prenda)}`;
  return out;
}

async function desafioRanking(d, c) {
  if (!c.sou(d)) {
    if (d.modalidade !== 'oficial') return 'Esse ranking só quem está no desafio vê.';
    const placar = (await c.D.fetchPlacar().catch(() => ({})))[d.id];
    return `${c.M.emojiDoTipo(d.tipo)} <b>${_esc(d.titulo)}</b><br>${placar ? `🙋 ${placar.total} participando · ${placar.pct}% em dia` : 'Ainda sem placar.'}<br><small>O ranking com nomes só aparece pra quem entra: <em>"entra no desafio ${_esc(d.titulo)}"</em>.</small>`;
  }
  const ck = c.checks.filter(x => x.desafio_id === d.id);
  const rk = PDF.ranking(d, c.parts.filter(x => x.desafio_id === d.id), ck);
  const eu = rk.findIndex(r => r.user_id === c.uid);
  if (d.modalidade === 'individual') return `${c.M.emojiDoTipo(d.tipo)} <b>${_esc(d.titulo)}</b> é só teu, sem ranking. Tu cumpriu <b>${rk[eu]?.done || 0}${d.dias_total ? ' de ' + d.dias_total : ''}</b> dias 💪`;
  const top = rk.slice(0, 8).map((r, i) => `${_medalha(i)} ${_esc(r.nome)}${r.user_id === c.uid ? ' <b>(tu)</b>' : ''} · ${r.done} ${r.done === 1 ? 'dia' : 'dias'}`);
  if (eu >= 8) top.push(`…<br>${eu + 1}º <b>tu</b> · ${rk[eu].done} dias`);
  return `🏅 <b>Ranking · ${_esc(d.titulo)}</b><br>${top.join('<br>')}`;
}

// ── Desafio encerrado: relatório e nova rodada (Élton, 15/10) ──
async function desafioRelatorio(d, c) {
  const [S, prendas, saidas] = await Promise.all([import('./desafios-sala.js'), c.D.fetchPrendas().catch(() => []), c.D.fetchSaidas().catch(() => [])]);
  const rel = c.M.relatorioDoDesafio(d, c.parts.filter(x => x.desafio_id === d.id), c.checks.filter(x => x.desafio_id === d.id), prendas, undefined, saidas);
  const resumo = S.resumoDoRelatorio(d, rel);
  const fim = c.M.encerrado(d);
  const dica = fim && d.modalidade === 'amigos' && d.author_id === c.uid
    ? '<br><small>Quer outra rodada com o mesmo grupo? Fala <em>"nova rodada desse desafio"</em>.</small>' : '';
  return `📊 <b>Relatório · ${_esc(d.titulo)}</b>${c.M.rodadaDe(d) > 1 ? ` (rodada ${c.M.rodadaDe(d)})` : ''}<br>`
    + `<small>${S.periodoDoRelatorio(rel)}${fim ? '' : ' · ainda rolando, conta até ontem'}</small>`
    + (resumo ? `<br>${resumo}` : '')
    + `<br>${rel.gente.map(g => S.linhaDoRelatorio(d, g, c.uid)).join('<br>')}${dica}`;
}

async function desafioNovaRodada(d, p, c) {
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const dow = new Date(hoje + 'T12:00:00').getDay();
  const ini = p.quando === 'hoje' ? hoje : p.quando === 'segunda' ? c.M.somarDias(hoje, ((8 - dow) % 7) || 7) : c.M.somarDias(hoje, 1);
  const dados = c.M.dadosDaNovaRodada(d, ini);
  const outros = c.parts.filter(x => x.desafio_id === d.id && x.user_id !== c.uid);
  const n = c.M.rodadaDe(d) + 1;
  cardConfirmarLista(`🔁 Começar a <b>rodada ${n}</b> do <strong>${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}</strong> com as mesmas regras?`
    + `<br><small>Começa ${c.M.dataCurta(ini)}${dados.dataFim ? ` · termina ${c.M.dataCurta(dados.dataFim)}` : ''}.`
    + `${outros.length ? ` Convite no privado pra: ${outros.map(x => _esc(x.nome || 'Falcão')).join(', ')}.` : ''}</small>`, async () => {
    const id = await c.D.createDesafio(dados);
    try { await c.D.joinDesafio(id, await _meuNomeDesafio(c.email)); } catch { /* segue */ }
    let foram = 0;
    if (outros.length) {
      const S = await import('./desafios-sala.js');
      try { foram = await S.convidarNoApp({ id, titulo: dados.titulo, codigo: dados.codigo, rodada: n, data_inicio: ini }, outros.map(x => x.user_id)); } catch { /* segue com o código */ }
    }
    _redesenharDesafios();
    return `🔁 Rodada ${n} criada 🦅${foram ? ` Mandei o convite pra ${foram} ${foram === 1 ? 'pessoa' : 'pessoas'} no privado.` : ''} Código: <b>${_esc(dados.codigo)}</b>.`;
  }, null);
  return null;
}

async function desafioEntrar(d, c) {
  const meta = d.meta_diaria ? `<br><small>Meta: ${d.meta_diaria}${_unDesafio(d)} por dia${d.dias_total ? ` · ${d.dias_total} dias` : ''}</small>` : (d.dias_total ? `<br><small>${d.dias_total} dias</small>` : '');
  const prenda = d.prenda ? `<br><small>🎭 Quem mais falhar paga: ${_esc(d.prenda)}.<br>📢 ${_esc(c.M.AVISO_MURAL)} Entrando, tu topa.</small>` : '';
  cardConfirmarLista(`🙋 Entrar no desafio <strong>${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}</strong>?${meta}${prenda}`, async () => {
    await c.D.joinDesafio(d.id, await _meuNomeDesafio(c.email));
    _redesenharDesafios();
    return `Tu entrou no desafio 🦅 Quando fizer, me fala: <em>"${d.tipo === 'agua' ? 'bebi 500 ml no desafio da água' : `marca o desafio ${_esc(d.titulo)}`}"</em>.`;
  }, null);
  return null;
}

// Sugestão de prenda: o app confere as regras (e a IA) e, se passar, entra
// na lista pra todo mundo. Sem texto = abre as sugestões.
async function desafioSugerirPrenda(sugestao) {
  const S = await import('./prendas-sugestoes.js');
  if (!sugestao) { S.abrirSugestoes(); return '💡 Abri as <b>sugestões de prenda</b>: dá pra mandar a tua e curtir as da galera.'; }
  cardConfirmarLista(`💡 Sugerir a prenda <strong>"${_esc(sugestao)}"</strong> pra todo mundo?<br><small>O app confere as regras: leve, dentro da lei, sem nudez e sem envolver estranhos.</small>`, async () => {
    const r = await S.sugerirPrenda(sugestao);
    return r.ok ? '✅ Aprovada! Tua prenda já está na lista pra todo mundo usar 🦅' : `❌ ${_esc(r.motivo)}`;
  }, null);
  return null;
}

// Prenda: já pagou, não deve, ou botão pra gravar (a câmera precisa do toque)
async function desafioPrenda(d, c) {
  const PP = await import('./desafios-prendas.js');
  const paga = PP.minhaPrenda(await c.D.fetchPrendas(), d.id, c.uid);
  if (paga) return `✅ Tu já pagou a prenda do <b>${_esc(d.titulo)}</b>.${new Date(paga.expira_em) > new Date() ? ` Ela fica no Mural das Prendas até ${new Date(paga.expira_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}.` : ''}`;
  const motivo = c.M.devePrendaNoGrupo(d, c.uid, c.parts.filter(x => x.desafio_id === d.id), c.checks.filter(x => x.desafio_id === d.id));
  if (!motivo) return `Tu não deve prenda no <b>${_esc(d.titulo)}</b> 🦅 No fim, ela vale só pra quem mais falhou (empate = todos os empatados): <b>${_esc(d.prenda)}</b>.`;
  convState = null;
  addChoices(`🎭 No <b>${_esc(d.titulo)}</b>, ${_esc(motivo)}. A prenda é: <b>${_esc(d.prenda)}</b>.<br><small>📢 Grava ao vivo e ela vai pro Mural das Prendas: todo mundo vê por 7 dias, sem download.</small>`, [
    { label: '🎥 Gravar a prenda', action: async () => {
      const ok = await PP.gravarPrenda(d);
      _redesenharDesafios();
      return ok ? 'Prenda paga 🎭 Tá no mural por 7 dias. Bora no próximo 🦅' : null;
    } },
  ]);
  return null;
}

async function desafioCodigo(codigo, c) {
  // Já começou: só passa quem já está dentro (o banco confere)
  if (!(await c.D.conviteAberto(codigo))) {
    try { await c.D.entrarPorCodigo(codigo, await _meuNomeDesafio(c.email)); return 'Tu já está nesse desafio 🦅 Fala <em>"meus desafios"</em> pra ver como tá.'; }
    catch { return c.D.MSG_CONVITE_FECHADO; }
  }
  const prev = await c.D.fetchPrevia(codigo).catch(() => null);
  const prenda = prev?.prenda ? `<br><small>🎭 Quem mais falhar paga: ${_esc(prev.prenda)}.<br>📢 ${_esc(c.M.AVISO_MURAL)} Entrando, tu topa.</small>` : '';
  cardConfirmarLista(`🔑 Entrar no desafio ${prev?.titulo ? `<strong>${_esc(prev.titulo)}</strong>` : `do código <strong>${_esc(codigo)}</strong>`}?${prenda}`, async () => {
    await c.D.entrarPorCodigo(codigo, await _meuNomeDesafio(c.email));
    _redesenharDesafios();
    return 'Tu entrou no desafio 🦅 Fala <em>"meus desafios"</em> pra ver como tá.';
  }, null);
  return null;
}

// Fiquei doente (Élton, 18/10): grava um vídeo contando o que tem, como está e
// quando volta. O dia fica justificado: nem falha, nem feito, não quebra a sequência.
function desafioDoente(d, c) {
  const nome = `<strong>${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}</strong>`;
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  if (c.M.aindaNaoComecou(d)) return `O ${nome} ainda não começou (${c.M.textoComeca(d)}). Melhoras! 🦅`;
  if (c.M.doenteNoDia(c.checks.filter(x => x.desafio_id === d.id), c.uid, hoje)) return `Hoje já está justificado no ${nome}. Melhoras! Amanhã, se estiver melhor, volta a gravar 🦅`;
  if (c.checks.some(x => x.desafio_id === d.id && x.user_id === c.uid && x.dia === hoje)) return `Hoje tu já mandou prova no ${nome}, então o dia já contou. Descansa e melhoras! 🦅`;
  convState = null;
  addChoices(`🤒 Melhoras! Pra justificar o dia no ${nome}, grava um vídeo contando:<br>• ${c.M.ROTEIRO_DOENTE.map(_esc).join('<br>• ')}<br><small>O dia não conta como falha nem como feito, e tu não perde a sequência.</small>`, [
    { label: '🤒 Gravar o vídeo', action: async () => {
      const P = await import('./desafios-prova.js');
      const ok = await P.registrarComProva(d, { doente: true });
      _redesenharDesafios();
      return ok ? 'Dia justificado ✅ Melhoras! Quando estiver melhor, volta a gravar 🦅' : null;
    } },
  ]);
  return null;
}

// Sair só com motivo (Élton, 15/10): perde o grupo até o fim e volta na próxima
// rodada. Doente/machucado tem o dia justificado (desafioDoente); imprevisto não.
function desafioSair(d, c, p = {}) {
  const grupo = d.modalidade !== 'individual';
  const regra = grupo ? `Quem sai perde o acesso ao grupo até o desafio acabar e só volta na próxima rodada. O motivo aparece pro grupo e no relatório.${d.prenda ? ' Saindo com motivo, tu não paga a prenda.' : ''}` : 'O motivo fica no teu relatório.';
  const intro = p.justificar ? 'Dia justificado só vale pra quem ficou doente (com vídeo). Imprevisto ou viagem: quem não vai cumprir sai do desafio.<br>' : '';
  const nome = `<strong>${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}</strong>`;
  if (!p.motivo) {
    import('./desafios-sala.js').then(S => S.pedirMotivoSaida(d)).then(async (motivo) => {
      if (!motivo) return;
      try { await c.D.leaveDesafio(d.id, motivo); _redesenharDesafios(); showCenterToast('🚪 Tu saiu do desafio'); }
      catch (e) { showCenterToast(e.message || 'Erro ao sair'); }
    });
    return `${intro}Pra sair do ${nome} tu precisa dizer o motivo. Abri aqui pra tu escrever.`;
  }
  cardConfirmarLista(`${intro}🚪 Sair do desafio ${nome}?<br>Motivo: <b>${_esc(p.motivo)}</b><br><small>${regra}</small>`, async () => {
    await c.D.leaveDesafio(d.id, p.motivo);
    _redesenharDesafios();
    return 'Pronto, tu saiu do desafio. Bora na próxima rodada 🦅';
  }, null);
  return null;
}

// Soma no desafio: quantidade dita (convertida pra unidade dele), "bati a meta"
// (o que falta) ou, sem meta, marcar feito hoje
function desafioCheckin(d, p, c) {
  const hoje = _diaDesafio();
  const somei = PDF.somaHoje(c.checks.filter(x => x.desafio_id === d.id), c.uid, hoje);
  const nome = `${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}`;
  const meta = d.meta_diaria;
  if (c.M.aindaNaoComecou(d)) return `Calma! O <b>${nome}</b> ${c.M.textoComeca(d)}. Até lá, aquece 🦅`;
  if (c.M.ehLargar(d)) return desafioCheckinLargar(d, p, c);
  if (c.M.passouDoLimite(d) && !somei) return `O <b>${nome}</b> só aceita a prova do dia até as ${c.M.horaLimite(d)}. Amanhã tem de novo 🦅`;
  if (Array.isArray(d.exercicios) && d.exercicios.length) {
    const joined = c.parts.find(x => x.desafio_id === d.id && x.user_id === c.uid)?.joined_at;
    const perdeu = c.M.semanaSemCorrida(d, c.checks.filter(x => x.desafio_id === d.id && x.user_id === c.uid), joined, hoje);
    if (perdeu) return `❌ Tu perdeu o <b>${nome}</b>: ${c.M.textoSemanaPerdida(perdeu)}.${d.prenda ? ` A prenda combinada é: ${_esc(d.prenda)}.` : ''} Bora no próximo 🦅`;
    return desafioCheckinExercicio(d, p, c);
  }
  // Corrida: print do Strava (ou painel da esteira) + vídeo ao vivo; a pessoa grava pelo botão
  if (d.prova === 'strava') {
    if (somei > 0) return `A corrida de hoje já está registrada no <b>${nome}</b> ✅`;
    const q = PDF.naUnidade(p.qtd, d.unidade) || meta || 1;
    return _botaoProva(d, { quantidade: q }, `🏃 Pra contar no <b>${nome}</b>, a corrida vai com o <b>print do Strava</b> (na esteira, a <b>foto do painel</b> antes e depois) e um <b>vídeo ao vivo</b> correndo nos últimos minutos.`, c);
  }
  if (!meta) {
    if (somei > 0) return `<b>${nome}</b> já está marcado hoje ✅`;
    if (d.prova === 'video') return _botaoProva(d, { quantidade: 1 }, `🎥 <b>${nome}</b> pede vídeo ao vivo${c.M.horaLimite(d) ? ' mostrando a hora no celular' : ''}. Grava agora que eu marco hoje.`, c);
    if (d.prova === 'depoimento') return _botaoProva(d, { quantidade: 1 }, `🎙️ <b>${nome}</b> pede um depoimento em vídeo. Grava agora que eu marco hoje.`, c);
    cardConfirmarLista(`✅ Marcar <strong>${nome}</strong> como feito hoje?`, async () => {
      await c.D.addCheckin(d.id, 1);
      _redesenharDesafios();
      return 'Marcado no desafio ✅ 🦅';
    }, null);
    return null;
  }
  const falta = Math.max(0, meta - somei);
  if (!falta) return `Tu já bateu a meta de hoje no <b>${nome}</b> ✅ (${somei}/${meta}${_unDesafio(d)})`;
  // Depoimento de reflexão: sem número, o vídeo fecha o dia (Leitura segue com páginas) (Élton, 15/10)
  if (d.prova === 'depoimento' && d.unidade !== 'páginas') return _botaoProva(d, { quantidade: falta }, `🎙️ <b>${nome}</b> pede um depoimento em vídeo. Grava agora que eu marco hoje.`, c);
  let q = p.metaToda ? falta : PDF.naUnidade(p.qtd, d.unidade);
  // "fiz o desafio" num desafio de 1 por vez (exercícios, reflexão): soma 1
  const opcoes = Array.isArray(d.prova_opcoes) ? d.prova_opcoes : [];
  if (!q && !p.qtd && opcoes.length === 1 && opcoes[0] === 1) q = 1;
  if (!q) {
    convState = { type: 'desafio_qtd', id: d.id };
    const chips = opcoes.filter(o => o < falta).slice(0, 3).map(o => ({ label: `+${o}${d.unidade ? ' ' + d.unidade : ''}`, action: () => _cardSomar(d, o, somei, c) }));
    chips.push({ label: `🎯 Bati a meta (+${falta})`, action: () => _cardSomar(d, falta, somei, c) });
    addChoices(`Quanto tu fez no <b>${nome}</b>? Hoje está em ${somei}/${meta}${_unDesafio(d)}.`, chips);
    return null;
  }
  return _cardSomar(d, q, somei, c);
}

// Largar um vício: todo dia um depoimento, conseguindo ou não (é ele que conta o dia)
function desafioCheckinLargar(d, p, c) {
  const hoje = _diaDesafio();
  const nome = `${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}`;
  const meusHoje = c.checks.filter(x => x.desafio_id === d.id && x.user_id === c.uid && x.dia === hoje);
  if (meusHoje.length) return `O depoimento de hoje no <b>${nome}</b> já foi enviado ✅ Amanhã tem outro.`;
  const roteiro = (falhou) => c.M.roteiroDepoimento(d, { falhou }).map(x => `• ${_esc(x)}`).join('<br>');
  const gravar = (falhou) => _botaoProva(d, { quantidade: falhou ? 0 : 1, falhou },
    (falhou ? `💪 Tudo bem, faz parte do processo. Grava o depoimento de hoje no <b>${nome}</b>: é ele que conta o dia.`
      : `🔥 Mais um dia limpo! Grava o depoimento de hoje no <b>${nome}</b>.`) + `<br><small>Fala sobre:<br>${roteiro(falhou)}</small>`, c);
  if (p.falhou) return gravar(true);
  if (p.consegui) return gravar(false);
  addChoices(`Como foi hoje no <b>${nome}</b>? Nos dois casos tu grava um depoimento, e é ele que conta o dia.`, [
    { label: '✅ Hoje consegui', action: () => gravar(false) },
    { label: '😔 Hoje não consegui', action: () => gravar(true) },
  ]);
  return null;
}

// Exercício da lista: confere as regras do dia (limite, feito hoje, ontem)
function desafioCheckinExercicio(d, p, c) {
  const hoje = _diaDesafio();
  const meus = c.checks.filter(x => x.desafio_id === d.id && x.user_id === c.uid);
  const lista = c.M.exerciciosDeHoje(d, meus, hoje, c.M.diaAnterior(hoje));
  const nome = `${c.M.emojiDoTipo(d.tipo)} ${_esc(d.titulo)}`;
  const lim = d.max_por_dia || d.meta_diaria || 1;
  const livres = lista.filter(x => x.ok);
  if (lista.some(x => x.nome === 'Corrida' && x.feito)) return `Hoje tu fechou o <b>${nome}</b> com a corrida 🏃✅ Amanhã tem mais.`;
  if (!livres.length) return `Tu já fez os ${lim} de hoje no <b>${nome}</b> ✅ Amanhã são outros 🦅`;
  const dito = PDF.exercicioCitado(d.exercicios, p.texto || '');
  const fazer = (ex) => {
    const extra = { quantidade: 1, exercicio: ex };
    if (ex === 'Corrida' || d.prova === 'video' || d.prova === 'strava') {
      return _botaoProva(d, extra, ex === 'Corrida'
        ? '🏃 A corrida vai com o <b>print do Strava</b> e um <b>vídeo ao vivo</b> correndo nos últimos minutos.'
        : `🎥 Grava <b>${_esc(c.M.rotuloSerie(lista.find(x => x.nome === ex)) || ex)}</b> ao vivo que eu marco no <b>${nome}</b>.`, c);
    }
    cardConfirmarLista(`✅ Marcar <strong>${_esc(ex)}</strong> no desafio <strong>${nome}</strong>?`, async () => {
      await c.D.addCheckin(d.id, 1, { exercicio: ex });
      _redesenharDesafios();
      return 'Marcado ✅ 🦅';
    }, null);
    return null;
  };
  if (dito) {
    const st = lista.find(x => x.nome === dito);
    if (st && !st.ok) {
      const motivo = st.feito ? 'já foi feito hoje' : st.motivo === 'feito ontem' ? 'foi feito ontem e não pode repetir hoje' : 'passa do limite de hoje';
      return `<b>${_esc(dito)}</b> ${motivo}. Hoje dá pra fazer: ${livres.map(x => `<b>${_esc(x.nome)}</b>`).join(', ') || 'nenhum'}.`;
    }
    return fazer(dito);
  }
  if (!livres.length) return `Hoje não sobrou exercício liberado no <b>${nome}</b>.`;
  addChoices(`Qual exercício tu fez no <b>${nome}</b>? (${feitos}/${lim} hoje)`, livres.map(x => ({ label: `${x.nome === 'Corrida' ? '🏃' : '🏋️'} ${c.M.rotuloSerie(x)}`, action: () => fazer(x.nome) })));
  return null;
}

// Proposta de mudança nas regras (desafios-propostas.sql): o Pet mostra o que
// muda e responde por quem pediu. Só passa se todo mundo do grupo aceitar.
async function desafioProposta(p, c) {
  const abertas = [];
  for (const d of c.desafios.filter(x => c.sou(x) && x.modalidade === 'amigos')) {
    const props = await c.D.fetchPropostas(d.id);
    props.filter(x => x.status === 'aberta' && new Date(x.expira_em) > new Date() && x.autor_id !== c.uid
                   && !x.votos.some(v => v.user_id === c.uid))
      .forEach(x => abertas.push({ d, x }));
  }
  if (!abertas.length) return 'Não tem proposta de mudança esperando tua resposta 👍';
  const votar = async ({ d, x }, aceito) => {
    try { await c.D.votarProposta(x.id, aceito); }
    catch (e) { return `Não deu: ${_esc(e.message || 'erro')}`; }
    _redesenharDesafios();
    return aceito ? `✅ Respondi que tu aceita a mudança no <b>${_esc(d.titulo)}</b>. Ela só vale quando todo mundo aceitar.`
      : `❌ Respondi que tu não aceita. A proposta caiu e as regras do <b>${_esc(d.titulo)}</b> continuam as mesmas.`;
  };
  const mostrar = (item) => {
    const txt = `📝 Proposta de mudança no <b>${_esc(item.d.titulo)}</b>:<br>${(item.x.resumo || []).map(_esc).join('<br>')}`;
    if (p.aceito === true) return votar(item, true);
    addChoices(p.aceito === false ? `${txt}<br><br>Basta um "não" pra proposta cair. Confirma?` : txt, [
      ...(p.aceito === false ? [] : [{ label: '✅ Aceito', action: () => votar(item, true) }]),
      { label: '❌ Não aceito', action: () => votar(item, false) },
    ]);
    return null;
  };
  if (abertas.length === 1) return mostrar(abertas[0]);
  addChoices('Tem mais de uma proposta esperando. Qual?', abertas.slice(0, 6).map(a => ({
    label: `${c.M.emojiDoTipo(a.d.tipo)} ${a.d.titulo}`, action: () => mostrar(a),
  })));
  return null;
}

// Corrida no meio (mesma chave do desafios-prova.js): devolve o próximo passo
// { rotulo } ou null. Rua: vídeo → print. Esteira: painel antes → vídeo → painel depois.
function _pendCorrida(id) {
  try {
    const p = JSON.parse(localStorage.getItem('falcon_corrida_pendente') || 'null');
    if (!p || p.desafioId !== id || p.dia !== _diaDesafio()) return null;
    if (p.local === 'esteira') return { rotulo: p.videoPath ? '📸 Foto do painel no fim' : '🎥 Gravar o final da corrida' };
    return { rotulo: '📷 Enviar o print' };
  } catch { return null; }
}

// Prova em vídeo não dá pra mandar falando: o Pet mostra o botão que abre o gravador
function _botaoProva(d, extra, texto, c) {
  convState = null;
  const corrida = d.prova === 'strava' || extra.exercicio === 'Corrida';
  const pendente = corrida && _pendCorrida(d.id);
  const ops = [{ label: pendente ? pendente.rotulo : corrida ? '🏃 Registrar a corrida' : d.prova === 'depoimento' ? '🎙️ Gravar o depoimento' : '🎥 Gravar a prova agora', action: async () => {
    const P = await import('./desafios-prova.js');
    const ok = await P.registrarComProva(d, extra);
    _redesenharDesafios();
    if (ok) return extra.falhou ? 'Depoimento enviado, dia contado 💪 Amanhã é um novo dia.' : d.prova === 'depoimento' ? 'Depoimento enviado e registrado no desafio ✅ 🦅' : 'Prova enviada e registrada no desafio ✅ 🦅';
    const passo = P.proximoPassoCorrida(d.id);
    return passo ? `${passo.dica} Quando for a hora, me fala <em>"continua a corrida"</em> (ou toca em <b>${passo.rotulo}</b> no desafio).` : null;
  } }];
  if (corrida) ops.push({ label: '📋 Passo a passo', action: async () => { (await import('./desafios-prova.js')).passoAPassoCorrida(); return null; } });
  addChoices(texto, ops);
  return null;
}

function _cardSomar(d, q, somei, c) {
  convState = null;
  const meta = d.meta_diaria, fica = somei + q;
  if (d.prova === 'video' || d.prova === 'depoimento') {
    return _botaoProva(d, { quantidade: q }, `${d.prova === 'depoimento' ? '🎙️ Esse desafio pede um <b>depoimento em vídeo</b>' : '🎥 Esse desafio pede <b>vídeo ao vivo</b>'}. Grava agora que eu somo <b>${q}${_unDesafio(d)}</b> no <b>${_esc(d.titulo)}</b> (hoje fica ${fica}/${meta}${_unDesafio(d)}).`, c);
  }
  cardConfirmarLista(`${c.M.emojiDoTipo(d.tipo)} Somar <strong>${q}${_unDesafio(d)}</strong> no desafio <strong>${_esc(d.titulo)}</strong>?<br><small>Hoje fica ${fica}/${meta}${_unDesafio(d)}${fica >= meta ? ' 🎯' : ''}</small>`, async () => {
    await c.D.addCheckin(d.id, q);
    _redesenharDesafios();
    return fica >= meta ? 'Meta de hoje batida! 🦅🔥' : `Somado ✅ Faltam ${meta - fica}${_unDesafio(d)} pra meta de hoje.`;
  }, null);
  return null;
}

// Cria a partir do molde (água, leitura...) ou com o nome dito. Oficial só na tela (admin).
function desafioCriar(p, c) {
  const molde = p.molde ? c.M.MOLDE_BY_ID[p.molde] : null;
  if (!molde && !p.nome) {
    addChoices('Desafio de quê?', c.M.MOLDES.map(m => ({ label: `${m.emoji} ${m.nome}`, action: () => desafioCriar({ ...p, molde: m.id }, c) })));
    return null;
  }
  if (molde?.id === 'livre') return '✏️ Qual vai ser o objetivo? Me fala assim: <em>"cria um desafio de dormir às 22h com amigos"</em> ou <em>"cria um desafio sem açúcar de 30 dias"</em>.';
  if (!p.modalidade) {
    addChoices('Vai ser só teu ou com amigos?', [
      { label: '🧍 Sozinho', action: () => desafioCriar({ ...p, modalidade: 'individual' }, c) },
      { label: '👥 Com amigos', action: () => desafioCriar({ ...p, modalidade: 'amigos' }, c) },
    ]);
    return null;
  }
  // Constância de exercício: a lista dita (ou a do molde), o limite por dia e sem repetir o de ontem
  const ehEx = molde?.id === 'exercicio';
  const exercicios = ehEx ? (p.exercicios?.length ? p.exercicios : molde.exercicios) : null;
  const maxPorDia = ehEx ? (p.maxPorDia || Math.min(molde.maxPorDia || 2, Math.max(1, Math.floor(exercicios.length / 2)))) : null;
  const series = ehEx && p.series > 1 ? Math.min(5, p.series) : null;   // 3 séries = 3 vídeos de cada
  if (ehEx) {
    const aviso = c.M.avisoExercicios(exercicios, maxPorDia, true);
    if (aviso) return `⚠️ ${aviso} Me fala de novo com mais exercícios ou menos por dia. Ex.: <em>"cria um desafio de exercício com flexão, abdominal, agachamento e prancha, 2 por dia"</em>.`;
  }
  const metaDita = molde && !ehEx ? PDF.naUnidade(p.qtd, molde.unidade) : null;
  const meta = ehEx ? maxPorDia : molde ? (metaDita || molde.meta) : null;
  const unidade = molde ? molde.unidade : null;
  const dias = p.dias || molde?.dias || null;
  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  let titulo = molde ? molde.titulo : cap(p.nome);
  if (molde?.id === 'largar' && p.vicio) titulo = cap(p.vicio);
  // Acordar às Xh: o check-in vale até meia hora depois
  let horaLimite = molde?.horaLimite || null;
  if (molde?.id === 'acordar' && p.hora) {
    const [hh, mm] = p.hora.split(':').map(Number);
    titulo = `Acordar às ${hh}h${mm ? String(mm).padStart(2, '0') : ''}`;
    const fim = hh * 60 + mm + 30;
    horaLimite = `${String(Math.floor(fim / 60)).padStart(2, '0')}:${String(fim % 60).padStart(2, '0')}`;
  }
  if (molde && metaDita && metaDita !== molde.meta) {
    titulo = molde.id === 'agua' ? `Beber ${String(meta / 1000).replace('.', ',')}L de água` : `${molde.nome}: ${meta} ${unidade} por dia`;
  }
  const descricao = molde ? molde.desc.replace(/\b2L\b/, `${String(meta / 1000).replace('.', ',')}L`).replace(/às 5h/, titulo.replace(/^Acordar /, '')) : `${titulo} todo dia.`;
  const amigos = p.modalidade === 'amigos';
  const prova = molde?.prova || 'video';   // objetivo do seu jeito: vídeo ao vivo, igual à tela
  const resumo = `🏆 Criar o desafio <strong>${molde?.emoji || '🏆'} ${_esc(titulo)}</strong>?<br><small>` +
    (ehEx ? `Exercícios: ${exercicios.map(_esc).join(', ')} · até ${maxPorDia} por dia${series ? `, ${series} séries de cada (um vídeo por série)` : ''}, sem repetir o de ontem · ` :
      molde?.id === 'largar' ? 'Depoimento todo dia, conseguindo ou não (sem depoimento, perde o dia) · ' :
      `${meta ? `Meta: ${meta} ${_esc(unidade)} por dia · ` : 'Marcar feito 1x por dia · '}`) +
    (horaLimite ? `⏰ prova do dia até ${horaLimite} · ` : '') +
    `${c.M.textoProva({ prova })} · ${dias ? `${dias} dias · ` : ''}${amigos ? '👥 com amigos (te dou o código pra convidar)' : '🧍 só teu'}`
    + `${amigos && p.mentor ? ' · 🧭 tu só acompanha (mentor): não faz os exercícios nem entra no ranking' : ''}</small>`;
  cardConfirmarLista(resumo, async () => {
    const codigo = amigos ? c.M.gerarCodigo() : null;
    const id = await c.D.createDesafio({
      titulo, descricao, dias, meta, unidade, opcoes: molde?.opcoes || [], tipo: molde?.id || 'livre',
      modalidade: p.modalidade, codigo, prenda: null, dataInicio: null, dataFim: null,
      prova, horaLimite, ...(ehEx ? { exercicios, maxPorDia, ...(series ? { series } : {}), naoRepetir: true, opcoes: [] } : {}),
    });
    // Quem cria entra no próprio desafio, igual à tela (como aluno ou só como mentor)
    const nomeEu = await _meuNomeDesafio(c.email);
    let mentorOk = false;
    if (amigos && p.mentor) { try { await c.D.joinDesafio(id, nomeEu, true); mentorOk = true; } catch { /* banco sem o mentor: entra como aluno */ } }
    if (!mentorOk) { try { await c.D.joinDesafio(id, nomeEu); } catch { /* segue */ } }
    _redesenharDesafios();
    if (mentorOk) return `Desafio criado 🏆 Tu é o <b>mentor</b>: só acompanha. Código do convite: <b>${_esc(codigo)}</b><br>Pra ver como cada um está, me fala <em>"como estão os participantes?"</em>.`;
    return amigos
      ? `Desafio criado 🏆 Código do convite: <b>${_esc(codigo)}</b><br>Manda pros amigos. Eles entram pela aba Desafios em <b>🔑 Entrar com código</b> ou me falando <em>"entra com o código ${_esc(codigo)}"</em>.<br><small>Pra combinar a prenda e escrever tuas regras, edita o desafio na tela ✏️</small>`
      : 'Desafio criado 🏆 Já te coloquei nele. Quando fizer, é só me falar.';
  }, null);
  return null;
}

// Caderno de estudo do Pet (FIAP Fase 6): as frases que ele não entendeu viram
// uma prova com a resposta certa; cada revisão fecha uma versão com o placar
// (sql/pet-caderno.sql). Aqui o admin vê a evolução, sem as frases.
async function driveDoPet(acao) {
  const DR = await import('./drive-provas.js');
  if (acao === 'desconectar') {
    return (await DR.desconectarDrive())
      ? 'Desconectei teu Drive. Os vídeos que já estão lá continuam lá; os novos não vão mais sozinhos ☁️'
      : 'Não deu pra desconectar agora, tenta de novo daqui a pouco.';
  }
  const on = await DR.driveConectado({ fresco: true });
  if (acao === 'status') {
    return on
      ? '☁️ Teu Drive está conectado: cada vídeo de prova vai sozinho pra pasta "Falcon · Provas dos desafios".'
      : 'Teu Drive não está conectado. Quer que os vídeos das provas vão sozinhos pra lá? Fala "conecta meu Drive".';
  }
  if (on) { DR.sincronizarDrive(); return '☁️ Teu Drive já está conectado: os vídeos das provas vão sozinhos pra pasta "Falcon · Provas dos desafios".'; }
  setTimeout(() => DR.conectarDrive(), 1200);
  return 'Vou abrir o Google pra tu permitir uma vez só. O Falcon cria a pasta "Falcon · Provas dos desafios" no teu Drive e só mexe nela ☁️';
}
async function guardarVideosProvas() {
  if (await (await import('./drive-provas.js')).driveConectado()) return driveDoPet('conectar');
  const uid = (await import('./autenticacao.js')).auth.currentUser?.uid;
  const D = await import('./desafios.js');
  const G = await import('./provas-guardar.js');
  const checks = await D.fetchCheckins();
  if (!G.videosParaGuardar(checks, uid).length) {
    const meus = checks.filter(c => c.user_id === uid && c.video_path && c.video_expira_em && new Date(c.video_expira_em) > new Date());
    return meus.length
      ? 'Teus vídeos ainda têm mais de 3 dias. Se quiser guardar agora, abre o grupo e toca em <b>⬇️ Salvar vídeo</b> na prova 🦅'
      : 'Tu não tem vídeo de prova no ar agora 🦅';
  }
  await G.avisoGuardarVideos(null, checks, uid, { forcar: true });
  return 'Abri pra tu guardar os vídeos no Drive 📦';
}
function dicasGolpe(text) {
  if (/\brifa\b/i.test(text)) {
    return '🛡️ Na rifa: paga só pelo código Pix que aparece na tela da rifa e confere se o nome de quem recebe é o do dono. '
      + 'Se tu é o dono, só marca ✅ pago depois de ver o dinheiro na tua conta, porque comprovante pode ser falso. O Falcon nunca pede Pix por mensagem.';
  }
  if (/\b(?:convite|desafio)\b/i.test(text)) {
    return '🛡️ Entrar num desafio é de graça. Desconfia se alguém pedir dinheiro, Pix, código do WhatsApp ou mandar link que não seja estilo-falcon.web.app.';
  }
  return '🛡️ Pra não cair em golpe: antes de fazer Pix, passar código ou abrir link de alguém que tu não conhece, confirma quem é por uma ligação ou pessoalmente. '
    + 'O Falcon nunca pede dinheiro, senha nem código. No privado, quando alguém novo pede isso, aparece uma faixa de ⚠️ Cuidado no topo da conversa.';
}
async function cadernoDoPet() {
  const { supabase } = await import('./config-supabase.js');
  const { data, error } = await supabase.rpc('pet_caderno_evolucao');
  if (error) return 'O caderno de estudo do Pet ainda não foi criado no banco 📓';
  if (!data?.length) return 'O caderno de estudo do Pet é só pro administrador, ou ainda não teve nenhuma prova 📓';
  const linhas = data.slice(0, 8).map((v, i) => {
    const pct = v.provadas ? Math.round((v.certas / v.provadas) * 100) : 0;
    const ant = data[i + 1];
    const pctAnt = ant?.provadas ? Math.round((ant.certas / ant.provadas) * 100) : null;
    const seta = pctAnt == null ? '' : pct > pctAnt ? ' 📈' : pct < pctAnt ? ' 📉' : ' ➖';
    const dia = new Date(v.criada_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `<b>v${v.versao}</b> · ${dia} · ${v.certas}/${v.provadas} certas (${pct}%)${seta}${v.nota ? `<br><small>${_esc(v.nota)}</small>` : ''}`;
  });
  return `📓 <b>Caderno de estudo do Pet</b><br><small>${data[0].frases} frases no caderno. Cada versão é uma prova com as frases que eu não tinha entendido.</small><br>${linhas.join('<br>')}`;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.15: IDEAL (OS 6 PILARES) PELO PET
// A leitura do pedido fica em pet-ideal.js; o Ideal é lido e gravado pelo
// ideal-ui.js (mesmo estado da tela "Organizando meu ideal").
// ═══════════════════════════════════════════════════════════════
async function tentarIdeal(text) {
  const p = PI.lerIdeal(PR.semPedido(text));
  if (!p) return undefined;
  const IU = await import('./ideal-ui.js');
  let lista;
  try { lista = await IU.idealItens(); }
  catch (e) { console.warn('[pet-ideal]', e); return 'Não consegui abrir teu Ideal agora 😕 Tenta de novo daqui a pouco.'; }
  const nomePilar = (k) => IU.PILARES.find(x => x.k === k)?.nome || '';
  const daArea = p.pilar ? lista.filter(x => x.k === p.pilar) : lista;

  if (p.acao === 'ver') {
    const { de } = await IU.idealStatus().catch(() => ({ de: () => null }));
    const pilares = IU.PILARES.filter(x => !p.pilar || x.k === p.pilar);
    const blocos = pilares.map(pl => {
      const sel = lista.filter(x => x.k === pl.k && x.sel);
      if (!sel.length) return p.pilar ? `${pl.ic} <b>${_esc(pl.nome)}</b><br><em>nada marcado ainda</em>` : '';
      return `${pl.ic} <b>${_esc(pl.nome)}</b><br>` + sel.map(x => {
        const s = de(x.txt);
        return `• ${_esc(x.txt)}${s === 'foco' ? ' 🔥' : s === 'ativ' ? ' 📋' : ''}`;
      }).join('<br>');
    }).filter(Boolean);
    if (!blocos.length) return '🧭 Teu Ideal ainda está vazio. Marca o que importa pra ti: <em>"marca ler e meditar no meu ideal"</em>.';
    return '🧭 <b>Teu Ideal</b><br>' + blocos.join('<br><br>') + '<br><br><small>🔥 = em constância · 📋 = nas Atividades</small>';
  }

  if (!p.itens.length) return 'Qual item do Ideal? Ex.: <em>"marca ler no meu ideal"</em>.';

  if (p.acao === 'marcar') {
    const marcar = [], novos = [], ja = [], semArea = [];
    for (const dito of p.itens) {
      const achados = PI.acharItemIdeal(daArea, dito);
      if (achados.length) {
        const x = achados[0];
        (x.sel ? ja : marcar).push(x);
      } else if (p.pilar) novos.push({ k: p.pilar, txt: dito.charAt(0).toUpperCase() + dito.slice(1) });
      else semArea.push(dito);
    }
    const linhas = [
      ...marcar.map(x => `☑️ ${_esc(x.txt)} <small>(${_esc(x.pilar.nome)})</small>`),
      ...novos.map(x => `⭐ ${_esc(x.txt)} <small>(${_esc(nomePilar(x.k))}, item teu)</small>`),
    ];
    const gravar = (extras = []) => cardConfirmarLista(`🧭 Marcar no teu Ideal?<br>${[...linhas, ...extras.map(x => `⭐ ${_esc(x.txt)} <small>(${_esc(nomePilar(x.k))}, item teu)</small>`)].join('<br>')}`,
      async () => { await IU.idealGravar({ marcar, novos: [...novos, ...extras] }); return 'Marcado no teu Ideal 🧭 Pra levar pra Home: <em>"coloca X do ideal nas atividades"</em>.'; }, null);
    if (ja.length) addMessage(`${ja.map(x => `<b>${_esc(x.txt)}</b>`).join(', ')} já ${ja.length > 1 ? 'estão marcados' : 'está marcado'} ✅`, 'bot');
    // Item novo sem área dita: pergunta em qual pilar entra
    if (semArea.length) {
      const txt = semArea[0].charAt(0).toUpperCase() + semArea[0].slice(1);
      addChoices(`<b>${_esc(txt)}</b> não está nas sugestões. Em qual área da vida ele entra?`,
        IU.PILARES.map(pl => ({ label: `${pl.ic} ${pl.nome}`, action: () => { gravar([{ k: pl.k, txt }]); return null; } })));
      return null;
    }
    if (!linhas.length) return null;
    gravar();
    return null;
  }

  // desmarcar / atividade / constância: um item que já está no Ideal
  const dito = p.itens[0];
  let achados = PI.acharItemIdeal(daArea, dito);
  if (p.acao === 'desmarcar') achados = achados.filter(x => x.sel);
  else if (achados.some(x => x.sel)) achados = achados.filter(x => x.sel);
  if (!achados.length) {
    if (p.acao === 'desmarcar') return `<b>${_esc(dito)}</b> não está marcado no teu Ideal.`;
    if (p.acao === 'constancia') achados = [{ txt: dito.charAt(0).toUpperCase() + dito.slice(1) }];
  }
  const seguir = (x) => {
    if (p.acao === 'desmarcar') {
      cardConfirmarLista(`🧭 Desmarcar <strong>${_esc(x.txt)}</strong> do teu Ideal <small>(${_esc(x.pilar.nome)})</small>?`,
        async () => { await IU.idealGravar({ desmarcar: [x] }); return null; }, null);
      return null;
    }
    if (p.acao === 'constancia') {
      if (!p.vezes) {
        convState = { type: 'ideal_vezes', txt: x.txt };
        return `🔥 Quantas vezes tu quer fazer <b>${_esc(x.txt)}</b>? Ex.: <em>3 vezes por semana</em> ou <em>20 vezes por mês</em>.`;
      }
      return desempenhoObjetivo({ tipo: 'criar', nome: x.txt, vezes: p.vezes, periodo: p.periodo === 'mês' ? 'mes' : 'semana', vezesDia: 1 });
    }
    return idealParaAtividade(x);
  };
  if (achados.length === 0) {
    // "transforma X do ideal em atividade" com X fora do Ideal: cria igual
    return idealParaAtividade({ txt: dito.charAt(0).toUpperCase() + dito.slice(1), pilar: p.pilar ? IU.PILARES.find(x => x.k === p.pilar) : null, k: p.pilar, id: null });
  }
  if (achados.length > 1 && _limpoTxt(achados[0].txt) !== _limpoTxt(dito)) {
    addChoices('Qual deles?', achados.slice(0, 6).map(x => ({ label: x.txt, action: () => seguir(x) })));
    return null;
  }
  return seguir(achados[0]);
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.18: AGENDA ONLINE E RIFAS (LADO DO DONO) PELO PET
// A leitura do pedido fica em pet-negocio.js; grava pelas mesmas funções da
// tela (agenda.js e rifas.js), sempre depois do card.
// ═══════════════════════════════════════════════════════════════
async function tentarNegocio(text) {
  const t = PR.semPedido(text);
  const a = PNG.lerAtendimento(t);
  if (a) { const r = await negocioAtendimento(a); if (r !== undefined) return r; }
  const r = PNG.lerRifa(t);
  if (r) return negocioRifa(r);
  return undefined;
}

const _horaAg = (a) => String(a.hora || '').slice(0, 5);
const _diaAg = (a) => { const [y, m, d] = String(a.data).split('-').map(Number); return PR.nomeDia(new Date(y, m - 1, d)); };
const _linhaAg = (a) => `<b>${_esc(_diaAg(a))} · ${_esc(_horaAg(a))}</b> ${_esc(a.cliente_nome || 'Cliente')}${a.servico ? ` · ${_esc(a.servico)}` : ''}`;

async function negocioAtendimento(p) {
  const AG = await import('./agenda.js');
  let ags;
  try { ags = (p.acao === 'ver' || p.acao === 'cancelar') ? await AG.getAgendamentos() : await AG.getAgendamentosTodos(); }
  catch (e) { console.warn('[pet-negocio]', e); return p.semPalavraChave ? undefined : 'Não consegui abrir tua Agenda Online agora 😕 Tenta de novo daqui a pouco.'; }
  const hoje = PNG.isoLocal(new Date());

  if (p.acao === 'ver') {
    let lista = ags;
    if (p.palavras.length) { const c = PNG.acharAtendimentos(lista, { ...p, dia: null, hora: null }); if (c.length) lista = c; }
    if (p.dia.dito) lista = lista.filter(x => x.data === PNG.isoLocal(p.dia.data));
    else if (p.semana) { const fim = new Date(); fim.setDate(fim.getDate() + 7); lista = lista.filter(x => x.data <= PNG.isoLocal(fim)); }
    const quando = p.dia.dito ? ` pra ${_esc(PR.nomeDia(p.dia.data))}` : p.semana ? ' nos próximos 7 dias' : '';
    if (!lista.length) return `📅 Nenhum atendimento marcado${quando}.`;
    const mostrar = lista.slice(0, 15);
    return `📅 <b>Teus atendimentos${quando}</b><br>${mostrar.map(_linhaAg).join('<br>')}${lista.length > 15 ? `<br><small>…e mais ${lista.length - 15}. A lista toda fica na Agenda Online.</small>` : ''}`;
  }

  // cancelar: só os que ainda vão acontecer; finalizar/faltou: os confirmados até hoje
  let base = p.acao === 'cancelar' ? ags : ags.filter(x => x.status === 'confirmado' && x.data <= hoje);
  let achados = PNG.acharAtendimentos(base, p);
  if (p.semPalavraChave && !achados.length) return undefined;   // "a reunião faltou": não é atendimento
  // Sem dia dito em finalizar/faltou: o de hoje primeiro, senão o mais recente
  if (p.acao !== 'cancelar' && !p.dia.dito && achados.length > 1) {
    const deHoje = achados.filter(x => x.data === hoje);
    achados = deHoje.length ? deHoje : achados.slice(0, 1);
  }
  const verbo = { cancelar: 'cancelar', finalizar: 'finalizar', faltou: 'marcar falta em' }[p.acao];
  if (!achados.length) {
    const quem = p.palavras.length ? ` de ${_esc(p.palavras.join(' '))}` : '';
    return p.acao === 'cancelar'
      ? `Não achei atendimento${quem} marcado daqui pra frente. Pra ver todos: <em>"meus próximos atendimentos"</em>.`
      : `Não achei atendimento${quem} até hoje pra ${verbo}. Pra ver todos: <em>"meus próximos atendimentos"</em>.`;
  }
  const fazer = (ag) => {
    const titulo = p.acao === 'cancelar' ? `🚫 Cancelar o atendimento?` : p.acao === 'finalizar' ? '✅ Finalizar o atendimento?' : '🚫 Marcar que faltou?';
    cardConfirmarLista(`${titulo}<br>${_linhaAg(ag)}`, async () => {
      if (p.acao === 'cancelar') {
        await AG.cancelarAgendamento(ag.id);
        await AG.sincronizarCompromissos().catch(() => {});
        _redesenharTela();
        const zap = numeroZap(ag.cliente_contato);
        return `Atendimento cancelado 🚫${zap ? ` <a href="https://wa.me/${zap}" target="_blank" rel="noopener">💬 Avisar ${_esc(ag.cliente_nome || 'o cliente')} no WhatsApp</a>` : ''}`;
      }
      await AG.atualizarStatusAgendamento(ag.id, p.acao === 'finalizar' ? 'finalizado' : 'faltou');
      return p.acao === 'finalizar' ? '✅ Atendimento finalizado. Fica no histórico do cliente.' : '🚫 Falta marcada no histórico do cliente.';
    }, null);
    return null;
  };
  if (achados.length > 1) {
    addChoices(`Qual atendimento tu quer ${verbo}?`, achados.slice(0, 8).map(ag => ({ label: `${_diaAg(ag)} ${_horaAg(ag)} · ${ag.cliente_nome || 'Cliente'}`, action: () => fazer(ag) })));
    return null;
  }
  return fazer(achados[0]);
}

const _reais = (v) => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

async function negocioRifa(p) {
  const RF = await import('./rifas.js');
  let rifas;
  try { rifas = await RF.getMinhasRifas(); }
  catch (e) { console.warn('[pet-negocio]', e); return 'Não consegui abrir tuas rifas agora 😕 Tenta de novo daqui a pouco.'; }
  if (!rifas.length) return '🎟️ Tu ainda não tem rifa. Dá pra criar no card <b>Ferramentas</b>, em <b>Rifa Solidária</b>.';
  const opcoes = PNG.acharRifa(rifas, p.palavras);
  const seguir = async (rifa) => {
    let parts;
    try { parts = await RF.getParticipantes(rifa.id); }
    catch (e) { console.warn('[pet-negocio]', e); addMessage('Não consegui ler os números dessa rifa agora 😕', 'bot'); return null; }
    const msg = await rifaAcao(RF, rifa, parts, p);
    if (msg) addMessage(msg, 'bot');
    return null;
  };
  if (opcoes.length > 1) {
    addChoices('Qual rifa?', opcoes.slice(0, 6).map(r => ({ label: r.titulo, action: () => { seguir(r); return null; } })));
    return null;
  }
  const rifa = opcoes[0];
  let parts;
  try { parts = await RF.getParticipantes(rifa.id); }
  catch (e) { console.warn('[pet-negocio]', e); return 'Não consegui ler os números dessa rifa agora 😕'; }
  return rifaAcao(RF, rifa, parts, p);
}

async function rifaAcao(RF, rifa, parts, p) {
  const nome = `<b>${_esc(rifa.titulo)}</b>`;
  const valor = Number(rifa.valor_numero) || 0;
  const pagos = parts.filter(x => x.pago), naoPagos = parts.filter(x => !x.pago);
  const quem = (x) => `<b>${x.numero}</b> ${_esc(x.nome || 'sem nome')}${x.pago ? ' ✅' : ''}`;
  // Prazo de 24h pra pagar: quanto falta e quem já perdeu o número
  const falta = (x) => {
    const fim = RF.prazoPagar(x, rifa); if (!fim) return '';
    const min = Math.round((fim.getTime() - Date.now()) / 60000);
    return min <= 0 ? ' <small>(prazo acabou)</small>' : ` <small>(faltam ${min < 60 ? `${min} min` : `${Math.floor(min / 60)}h`})</small>`;
  };
  const exp = ['ver', 'quem', 'expirados'].includes(p.acao) ? await RF.getExpirados(rifa.id) : [];
  const prazoH = RF.prazoDaRifa(rifa) || RF.PRAZO_PAGAR_H;

  if (p.acao === 'ver') {
    const linhas = [
      `🎟️ ${nome}`,
      `Números pegos: <b>${parts.length}</b> de ${rifa.total_numeros || '?'}`,
      `Pagos: <b>${pagos.length}</b>${naoPagos.length ? ` · faltam pagar: <b>${naoPagos.length}</b>` : ''}`,
    ];
    if (valor) {
      linhas.push(`Arrecadado: <b>${_reais(pagos.length * valor)}</b>${naoPagos.length ? ` · a receber: ${_reais(naoPagos.length * valor)}` : ''}`);
      if (rifa.valor_meta) linhas.push(`Meta: ${_reais(rifa.valor_meta)} (${Math.round((pagos.length * valor / rifa.valor_meta) * 100)}%)`);
    }
    if (exp.length) linhas.push(`⌛ Perderam o número por não pagar em ${prazoH}h: <b>${exp.length}</b>`);
    return linhas.join('<br>');
  }
  if (p.acao === 'pendentes') {
    if (!naoPagos.length) return `🎟️ Em ${nome} todo mundo já pagou ✅`;
    return `🎟️ <b>Falta pagar</b> em ${nome}:<br>${naoPagos.slice(0, 30).map(x => quem(x) + falta(x)).join('<br>')}${naoPagos.length > 30 ? `<br><small>…e mais ${naoPagos.length - 30}.</small>` : ''}`;
  }
  if (p.acao === 'expirados') {
    if (!exp.length) return `🎟️ Em ${nome} ninguém perdeu o número por falta de pagamento.`;
    return `⌛ <b>Perderam o número</b> em ${nome} (não pagaram em ${prazoH}h):<br>${exp.slice(0, 30).map(quem).join('<br>')}<br><small>Se a pessoa aparecer pra pagar, ela escolhe o número de novo no link. O aviso pronto pro WhatsApp está na tela da rifa.</small>`;
  }
  const alvo = PNG.acharParticipantes(parts, p);
  if (p.acao === 'quem') {
    if (!p.numeros.length) return 'Qual número? Ex.: <em>"quem pegou o número 15?"</em>';
    const livres = p.numeros.filter(n => !alvo.some(x => Number(x.numero) === n));
    const perdeu = (n) => exp.find(e => Number(e.numero) === n);
    return [...alvo.map(x => quem(x) + falta(x)), ...livres.map(n => perdeu(n)
      ? `<b>${n}</b> <em>livre</em> <small>(era de ${_esc(perdeu(n).nome || 'alguém')}, que não pagou em ${prazoH}h)</small>`
      : `<b>${n}</b> <em>livre</em>`)].join('<br>');
  }
  if (!alvo.length) {
    if (p.numeros.length) return `Ninguém pegou o número ${p.numeros.join(', ')} em ${nome}.`;
    return `Não achei esse nome em ${nome}. Me diz o número: <em>"o 15 pagou"</em>.`;
  }
  if (p.acao === 'liberar') {
    cardConfirmarLista(`🎟️ Liberar em ${nome}?<br>${alvo.map(quem).join('<br>')}<br><small>O número volta a ficar livre pra outra pessoa pegar.</small>`, async () => {
      for (const x of alvo) await RF.removerParticipante(x.id);
      return `Liberado ✅ ${alvo.length > 1 ? 'Os números voltaram' : 'O número voltou'} a ficar livre.`;
    }, null);
    return null;
  }
  const pago = p.acao === 'pago';
  const mudar = alvo.filter(x => !!x.pago !== pago);
  if (!mudar.length) return `${alvo.map(quem).join('<br>')}<br>${pago ? 'Já está marcado como pago ✅' : 'Já está como não pago.'}`;
  cardConfirmarLista(`🎟️ ${pago ? 'Marcar como pago' : 'Tirar o pago'} em ${nome}?<br>${mudar.map(quem).join('<br>')}`, async () => {
    for (const x of mudar) await RF.marcarPago(x.id, pago);
    return pago ? `Marcado como pago ✅${valor ? ` Arrecadado agora: <b>${_reais((pagos.length + mudar.length) * valor)}</b>.` : ''}` : 'Pronto, voltou pra não pago.';
  }, null);
  return null;
}

// 📋 Só nas Atividades: cria a atividade na Home com o ícone e a cor do pilar
async function idealParaAtividade(x) {
  const cats = await getCategories().catch(() => []);
  if (cats.some(c => _limpoTxt(c.name) === _limpoTxt(x.txt))) return `<b>${_esc(x.txt)}</b> já está nas tuas Atividades 📋`;
  const icone = x.pilar?.ic || '⭐', cor = x.pilar?.cor || '#a78bfa';
  cardConfirmarLista(`📋 Criar a atividade <strong>${icone} ${_esc(x.txt)}</strong> na Home?<br><small>Sem meta de constância. Pra acompanhar: <em>"acompanhar ${_esc(x.txt)} do ideal 3 vezes por semana"</em>.</small>`,
    async () => {
      const order = (cats.length ? Math.max(...cats.map(c => c.order || 0)) : 0) + 1;
      await saveCategory(null, { name: x.txt, icon: icone, color: cor, order, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] });
      // marca no Ideal também, como na tela
      const IU = await import('./ideal-ui.js');
      if (x.id && !x.sel) await IU.idealGravar({ marcar: [x] });
      else if (!x.id && x.k) await IU.idealGravar({ novos: [{ k: x.k, txt: x.txt }] });
      document.dispatchEvent(new CustomEvent('falcon:cats-changed'));
      _redesenharTela();
      return '📋 Adicionado às Atividades da Home';
    }, null);
  return null;
}

// "Como tá meu treino?", "faz quanto tempo que não treino perna?": constância
// de cada músculo, pelo que foi registrado ao marcar a atividade física (26/10)
const RE_TREINO = /\b(como (?:t[aá]|est[aá]|anda|vai|t[aá] indo|est[aá] indo)\s+(?:o\s+)?(?:meu|minha|o)\s+(?:treino|muscula[çc][ãa]o|academia)|que m[uú]sculos? (?:falta|t[oô] devendo|n[aã]o treinei)|(?:faz )?quant[oa]s? (?:tempo|semanas?|dias) (?:que )?(?:eu )?n[aã]o treino|mentor d[eo] treino|dicas? (?:de|do|pro|para o) (?:meu )?treino|o que (?:eu )?(?:posso|devo|preciso) melhorar no (?:meu )?treino|carga (?:t[aá] |est[aá] )?parada|(?:que|qual|quais) treinos? (?:eu )?(?:faltei|perdi|faltou))/i;
async function tentarTreino(text) {
  if (!RE_TREINO.test(text)) return undefined;
  try {
    // 🧠 O mentor (ficha x feito, carga parada) vem antes da constância de cada músculo
    const [mentor, c] = await Promise.all([import('./mentor-treino-ui.js').then(m => m.textoMentor()), TRN.constanciaPorMusculo()]);
    return mentor + (c.registros ? '<br><br>' + TRN.textoTreino(c) : '');
  }
  catch (e) { console.warn('[pet-treino]', e); return 'Não consegui ver teu treino agora. Tenta de novo daqui a pouco.'; }
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.23: FICHA DE TREINO (Élton, 29/12) — quem interpreta é o pet-ficha.js
// ═══════════════════════════════════════════════════════════════
const _diaCap = (d) => FT.DIAS[d][0].toUpperCase() + FT.DIAS[d].slice(1);
const _naFicha = (ds) => ds.map(d => FT.DIAS[d]).join(ds.length > 2 ? ', ' : ' e ');
const _corpoFicha = (dia) => TRN.linhasTreino(dia).map(l => `<b>${_esc(l.m)}</b>${l.itens.length ? '<br>' + l.itens.map(i => '• ' + _esc(i)).join('<br>') : ''}`).join('<br>');
async function abrirFicha() {
  (await import('./preparo-fisico-ui.js')).pedirAba('atividade');
  if (location.hash === '#/preparo') window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#/preparo';
  return null;
}
const _btFicha = (label = '📋 Abrir a ficha') => ({ label, action: abrirFicha });
// Sem treino anotado hoje: mostra o que a ficha diz pra hoje
async function fichaDeHoje() {
  const dia = FT.treinoDoDia(await getProfile().catch(() => null), new Date().getDay());
  return FT.temTreino(dia) ? `📋 <b>Na tua ficha de hoje</b><br>${_corpoFicha(dia)}<br><br>` : '';
}
let _esperaDiaFicha = null;   // { p, em }: o Pet perguntou o dia, vale a próxima fala
async function tentarFicha(text) {
  const esp = _esperaDiaFicha; _esperaDiaFicha = null;
  let p = PFT.lerPedidoFicha(text);
  if (!p && esp && Date.now() - esp.em < 10 * 60e3) {
    const dias = PFT.soDias(text);
    if (dias.length) p = { ...esp.p, dias };
  }
  return p ? fazerFicha(p) : undefined;
}
function _perguntarDiaFicha(p, texto, quais = FT.ORDEM) {
  _esperaDiaFicha = { p, em: Date.now() };
  addChoices(texto, quais.map(d => ({ label: _diaCap(d), action: () => { _esperaDiaFicha = null; return fazerFicha({ ...p, dias: [d] }); } })));
  return null;
}
async function fazerFicha(p) {
  let perfil;
  try { perfil = await getProfile(); }
  catch (e) { console.warn('[pet-ficha]', e); return 'Não consegui ver a tua ficha agora. Tenta de novo daqui a pouco.'; }
  const ficha = FT.getFicha(perfil), cheios = FT.ORDEM.filter(d => FT.temTreino(ficha[d])), hoje = new Date().getDay();
  if (p.acao === 'abrir') { addChoices('📋 A ficha fica em Preparo Físico › 🏃 Atividade física › Musculação. Se quiser, me fala que eu ponho: <em>"põe supino 4x10 com 40 kg na ficha de segunda"</em>.', [_btFicha()]); return null; }
  if (p.acao === 'ver') {
    if (!cheios.length) { addChoices('Tu ainda não montou a ficha de treino. Monta na tela, ou me fala: <em>"põe supino 4x10 com 40 kg na ficha de segunda"</em>.', [_btFicha('📋 Montar a ficha')]); return null; }
    const dias = p.dias.length ? p.dias : cheios;
    const bloco = (d) => `📋 <b>${_diaCap(d)}${d === hoje ? ' (hoje)' : ''}</b><br>${FT.temTreino(ficha[d]) ? _corpoFicha(ficha[d]) : 'Sem treino na ficha.'}`;
    addChoices(dias.map(bloco).join('<br><br>'), [_btFicha()]);
    return null;
  }
  // Tudo que grava passa por aqui: card, desfazer e a tela aberta relê
  const gravar = (resumo, dias, feito) => {
    cardConfirmarLista(resumo, async () => {
      const antes = await FT.salvarDias(dias);
      document.dispatchEvent(new CustomEvent('falcon:ficha-mudou'));
      return { msg: feito, desfazer: async () => { await FT.salvarDias(antes); document.dispatchEvent(new CustomEvent('falcon:ficha-mudou')); } };
    }, null);
    return null;
  };
  if (p.acao === 'copiar') {
    if (p.de == null) return 'Me diz de qual dia pra qual: <em>"copia a ficha de segunda pra quinta"</em>.';
    if (!FT.temTreino(ficha[p.de])) return `${_diaCap(p.de)} não tem treino na ficha pra copiar.`;
    if (!p.dias.length) return _perguntarDiaFicha(p, `Copiar ${FT.DIAS[p.de]} pra qual dia?`, FT.ORDEM.filter(d => d !== p.de));
    const troca = p.dias.filter(d => FT.temTreino(ficha[d]));
    return gravar(`📋 Copiar o treino de <strong>${FT.DIAS[p.de]}</strong> pra <strong>${_naFicha(p.dias)}</strong>?<br>${_corpoFicha(ficha[p.de])}${troca.length ? `<br><small>O treino que já está em ${_naFicha(troca)} vai ser trocado.</small>` : ''}`,
      Object.fromEntries(p.dias.map(d => [d, ficha[p.de]])), `📋 Copiado pra ${_naFicha(p.dias)}.`);
  }
  if (p.acao === 'limpar') {
    if (!cheios.length) return 'A tua ficha já está vazia.';
    if (!p.dias.length) return _perguntarDiaFicha(p, 'Limpar a ficha de qual dia?', cheios);
    const dias = p.dias.filter(d => FT.temTreino(ficha[d]));
    if (!dias.length) return `${_diaCap(p.dias[0])} já está sem treino na ficha.`;
    return gravar(`🗑️ Limpar a ficha de <strong>${_naFicha(dias)}</strong>?<br>${dias.map(d => _corpoFicha(ficha[d])).join('<br>')}<br><small>O que já foi registrado no Ritual continua.</small>`,
      Object.fromEntries(dias.map(d => [d, {}])), `Pronto, ${_naFicha(dias)} ${dias.length > 1 ? 'ficaram' : 'ficou'} sem treino na ficha.`);
  }
  if (p.acao === 'tirar') {
    const nomes = p.treino.exercicios.map(x => x.nome), mus = nomes.length ? [] : p.treino.musculos;
    const tem = (d) => ficha[d].exercicios.some(x => nomes.includes(x.nome)) || ficha[d].musculos.some(k => mus.includes(k));
    const oque = nomes.length ? nomes.map(n => TRN.fmtExercicio({ nome: n })).join(', ') : mus.map(TRN.nomeMusculo).join(', ');
    const onde = (p.dias.length ? p.dias : cheios).filter(tem);
    if (!onde.length) return `Não achei <b>${_esc(oque)}</b> ${p.dias.length ? `na ficha de ${_naFicha(p.dias)}` : 'na tua ficha'}.`;
    if (!p.dias.length && onde.length > 1) return _perguntarDiaFicha(p, `<b>${_esc(oque)}</b> está em mais de um dia. Tirar de qual?`, onde);
    const novo = {};
    for (const d of onde) {
      const exercicios = ficha[d].exercicios.filter(x => !nomes.includes(x.nome) && !mus.includes(x.m));
      // Músculo que ficou sem nenhum exercício por causa disso sai junto
      const vazios = p.treino.exercicios.map(x => x.m).filter(k => !exercicios.some(x => x.m === k));
      novo[d] = { exercicios, musculos: ficha[d].musculos.filter(k => !mus.includes(k) && !vazios.includes(k)) };
    }
    return gravar(`🗑️ Tirar <strong>${_esc(oque)}</strong> da ficha de <strong>${_naFicha(onde)}</strong>?`, novo, `Tirei da ficha de ${_naFicha(onde)}.`);
  }
  // pôr (ou mudar séries e carga do que já está)
  if (!p.dias.length) return _perguntarDiaFicha(p, 'Em qual dia da ficha eu ponho?');
  const novo = {};
  for (const d of p.dias) novo[d] = { musculos: [...new Set([...ficha[d].musculos, ...p.treino.musculos])], exercicios: TRN.juntarExercicios(ficha[d].exercicios, p.treino.exercicios) };
  return gravar(`📋 Pôr na ficha de <strong>${_naFicha(p.dias)}</strong>?<br>${_corpoFicha({ musculos: p.treino.musculos, exercicios: p.treino.exercicios, series: {} })}`, novo,
    `✅ Na ficha de ${_naFicha(p.dias)}:<br>${_corpoFicha(novo[p.dias[0]])}`);
}

// "Fiz peito e tríceps, 4 séries de 12": registra na atividade física de hoje
// (modalidade, músculos, séries) e marca feita, com card (Élton, 26/10 e 03/11).
// Só entra quando a frase traz músculo ou série; "fiz a academia" segue o
// caminho de marcar a atividade e abre o pop-up do treino.
// Exercício que ficou sem o número de séries (vale 10 min): { m, nome, em }
let _faltaSeries = null, _filaSeries = [];
let _treinoPendente = null;   // card de treino ainda sem Confirmar (pra corrigir)
const _parteNaoSei = new Set();  // exercícios do peito em que a pessoa disse "não sei" a parte
async function tentarSeriesQueFaltaram(text) {
  const f = _faltaSeries;
  if (!f || Date.now() - f.em > 10 * 60e3) { _faltaSeries = null; return undefined; }
  const N = { uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
  const m = semAcento(String(text)).trim().replace(/[.!]+$/, '').match(/^(?:(?:foram|fiz|eram|sao|foi)\s+)?(\d{1,2}|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)(?:\s+series?)?$/);
  if (!m) { if (!/^\d/.test(String(text).trim())) _faltaSeries = null; return undefined; }
  _faltaSeries = null;
  const s = /^\d+$/.test(m[1]) ? Number(m[1]) : N[m[1]];
  if (!s || s > 20) return undefined;
  return tentarTreinoFalado(null, { modalidades: ['musculacao'], musculos: [f.m], series: {}, exercicios: [{ m: f.m, nome: f.nome, s }] });
}

// "Corrija tríceps testa", "na verdade foi rosca martelo", "tira o crossover":
// com o card de treino ainda aberto, a frase mexe nele (Élton, 04/11)
const RE_TREINO_CORRIGE = /\b(corrig\w*|correcao|na verdade|eu disse|falei|era|nao (?:era|foi|e)|foi so|errado|errei|troca\w*)\b/;
const RE_TREINO_TIRA = /\b(tira|tirar|tire|remove|remova|remover|apaga|apague|apagar|exclui|exclua|excluir)\b/;
function _treinoAberto() {
  const p = _treinoPendente;
  return !!(p && Date.now() - p.em < 20 * 60 * 1000 && p.div?.isConnected && p.div.querySelector('[data-ok]:not(:disabled)'));
}
async function tentarCorrigirTreino(text) {
  if (!_treinoAberto()) return undefined;
  const t = semAcento(String(text || '')).toLowerCase();
  if (_pedacosOrdem(text)) return undefined;   // "a ordem foi…" não é correção do card
  const tira = RE_TREINO_TIRA.test(t);
  const r = TRN.lerTreinoFalado(text, { livre: true });
  if (!r?.exercicios?.length) {
    // Só a variação ("esse exercício é de pé, e não deitado"): vale pro exercício do card
    // (o único, ou o último falado)
    const v = TRN.lerVariacao(text), pend = _treinoPendente;
    // Fala curta com cara de exercício que não reconheci: com o card aberto não
    // vai pra lista do Mercado (Élton, 03/12); pede o nome de outro jeito
    const curta = t.split(/\s+/).length <= 8 && !/\b(lembra\w*|lembrete|compra\w*|lista|mercado|agenda\w*)\b/.test(t);
    if (curta && !tira && !Object.keys(v).length && (TRN.musculosDoTexto(t).length || /\b(extensao|rosca|supino|remada|puxada|elevacao|desenvolvimento|agachamento|crucifixo|flexao|triceps|biceps)\b/.test(t)))
      return `Não reconheci esse exercício 🤔 Me fala de outro jeito (ex.: <em>"tríceps francês 3x10 20 kg"</em>) que eu somo no card de cima.`;
    if (tira || !Object.keys(v).length || t.split(/\s+/).length > 14) return undefined;
    // "Extensão de tríceps de pé" (Élton, 03/12): fala curta com o músculo/exercício também é correção
    const falaExercicio = curta && (TRN.musculosDoTexto(t).length || /\b(extensao|rosca|supino|remada|puxada|elevacao|desenvolvimento|agachamento|crucifixo|flexao)\b/.test(t));
    if (!falaExercicio && !RE_TREINO_CORRIGE.test(t) && !/\b(exercicio|foi|e|eh|fiz|faco|era)\b/.test(t)) return undefined;
    // Posição nova: vale pro exercício do card que está em outra posição ("deitado" → de pé); senão o último
    const _posDe = (x) => { const n = semAcento(TRN.fmtExercicio({ nome: x.nome })).toLowerCase(); return /deitad/.test(n) ? 'deitado' : /sentad/.test(n) ? 'sentado' : /(em|de) pe\b/.test(n) ? 'empe' : null; };
    const outraPos = v.pos ? pend.exercicios.filter(x => !x.pos && _posDe(x) && _posDe(x) !== v.pos) : [];
    const alvo = outraPos.length === 1 ? outraPos[0] : pend.exercicios[pend.exercicios.length - 1];
    if (!alvo) return undefined;
    return tentarTreinoFalado(text, null, null, { r: { modalidades: pend.modalidades || [], musculos: pend.musculos || [], series: {},
      exercicios: [{ m: alvo.m, nome: alvo.nome, ...(alvo.parte ? { parte: alvo.parte } : {}), ...v, s: alvo.s, r: alvo.r, kg: alvo.kg }].map(x => Object.fromEntries(Object.entries(x).filter(([, y]) => y != null))) }, corrige: true });
  }
  // Só o nome do exercício, sem número ("tríceps testa com barra na polia"):
  // com o card aberto, é a pessoa corrigindo qual exercício foi (Élton, 04/11)
  const outroPedido = /\b(lembra\w*|lembrete|adiciona\w*|cria|criar|agenda\w*|marca|compra\w*|lista|bebi|dormi|acordei|desafio|prova)\b/.test(t);
  const soNome = !outroPedido && r.exercicios.every(x => x.s == null && x.r == null && x.kg == null) && t.split(/\s+/).length <= 12;
  const corrige = RE_TREINO_CORRIGE.test(t) || soNome;
  if (!tira && !corrige) return undefined;
  return tentarTreinoFalado(text, null, null, { r, tira, corrige });
}

async function tentarTreinoFalado(text, pronto = null, dado = null, corr = null) {
  const r = corr?.r || pronto || dado || TRN.lerTreinoFalado(text);
  if (!r || (!r.musculos.length && !Object.keys(r.series).length && !r.exercicios?.length)) return undefined;
  const hojeId = dayId(new Date());
  const [tks, cats] = await Promise.all([getDayTasks(hojeId).catch(() => []), getCategories().catch(() => [])]);
  const catDe = (tk) => cats.find(c => c.id === tk.categoryId);
  const fis = tks.filter(tk => !tk.cancelled && TRN.tipoRegistro(catDe(tk)) === 'fisica')
    .sort((a, b) => (a.done - b.done) || String(a.startTime || '99').localeCompare(String(b.startTime || '99')));
  if (!fis.length) return 'Não achei atividade física no teu Ritual de hoje 🤔 Cria uma (ex.: <em>"Academia"</em>) e me fala de novo que eu registro o treino nela.';
  // Com exercício (Élton, 03/11): soma no treino do dia, um exercício por vez.
  // Prefere a atividade física que já tem treino começado.
  if (r.exercicios?.length) {
    // Correção (Élton, 03/11): com um card ainda aberto, o que a pessoa fala
    // corrige só o que mudou nele ("na rosca inclinada foi 3x10") e o card
    // antigo some; o resto (carga, outros exercícios) continua igual.
    const pend = _treinoPendente;
    const aberto = _treinoAberto();
    let corrigiu = [], tirados = [];
    const fecharAntigo = () => {
      const ok = pend.div.querySelector('[data-ok]'), nao = pend.div.querySelector('[data-nao]');
      ok?.remove(); if (nao) { nao.disabled = true; nao.textContent = 'Corrigido abaixo ↓'; }
    };
    if (aberto && !pronto && corr?.tira) {
      // "tira o crossover": sai do card, o resto fica
      const ditos = r.exercicios.map(x => x.nome);
      tirados = pend.exercicios.filter(x => ditos.includes(x.nome)).map(x => x.nome);
      if (!tirados.length) return `Não achei ${ditos.map(n => _esc(n)).join(', ')} nesse card 🤔`;
      r.exercicios = pend.exercicios.filter(x => !ditos.includes(x.nome));
      r.supostos = (pend.supostos || []).filter(n => !ditos.includes(n));
      r.modalidades = pend.modalidades || r.modalidades;
      r.musculos = [...new Set(r.exercicios.map(x => x.m))];
      fecharAntigo();
      if (!r.exercicios.length) { _treinoPendente = null; return `Tirei ${tirados.map(n => _esc(n)).join(', ')}. Não sobrou nada pra somar.`; }
    } else if (aberto && !pronto) {
      corrigiu = r.exercicios.map(x => x.nome);
      let base = pend.exercicios;
      if (corr?.corrige) {
        // "corrige, foi rosca martelo": com um só exercício daquele músculo no card, troca o nome
        for (const n of r.exercicios) {
          if (base.some(x => x.nome === n.nome)) continue;
          const doMus = base.filter(x => x.m === n.m && !corrigiu.includes(x.nome));
          if (doMus.length === 1) base = base.map(x => x === doMus[0] ? { ...x, nome: n.nome } : x);
        }
        // O que ficou sem número nenhum e não foi dito de novo entrou por engano
        base = base.filter(x => corrigiu.includes(x.nome) || x.s != null || x.r != null || x.kg != null || x.corpo);
      }
      pend.exercicios = base;
      r.supostos = [...(pend.supostos || []).filter(n => !r.exercicios.some(x => x.nome === n && x.s)), ...(r.supostos || [])];
      // "o crossover foi parte superior": só troca a parte do que já estava no card
      for (const n of r.exercicios) {
        const mesmos = pend.exercicios.filter(x => x.nome === n.nome);
        if (n.parte && mesmos.length === 1 && n.s == null && n.r == null && n.kg == null) mesmos[0].parte = n.parte;
      }
      r.exercicios = TRN.juntarExercicios(pend.exercicios, r.exercicios.filter(n => !(n.parte && n.s == null && n.r == null && n.kg == null && pend.exercicios.filter(x => x.nome === n.nome).length === 1)));
      r.modalidades = [...new Set([...(pend.modalidades || []), ...r.modalidades])];
      r.musculos = [...new Set([...(pend.musculos || []), ...r.musculos])];
      fecharAntigo();
    }
    _treinoPendente = null;
    const tk = (aberto && fis.find(x => x.id === pend.tkId)) || fis.find(x => x.treino?.exercicios?.length) || fis.find(x => x.done) || fis[0];
    const ant = tk.treino || {};
    // Peso do corpo (Élton, 03/11): barra fixa etc. usam o peso do Preparo Físico
    const pesoKg = (await getProfile().catch(() => null))?.pesoKg || null;
    r.exercicios = TRN.comPesoCorpo(r.exercicios, pesoKg);
    const semPeso = !pesoKg && r.exercicios.some(x => x.corpo && !x.kg)
      ? '<br><small>Ainda não sei o teu peso: me fala (ex.: <em>"meu peso é 80 kg"</em>) que eu uso nos exercícios com o peso do corpo.</small>' : '';
    const reg = TRN.patchTreino({ pesoKg,
      modalidades: [...new Set([...(ant.modalidades || (ant.modalidade ? [ant.modalidade] : [])), ...r.modalidades])],
      musculos: [...new Set([...(ant.musculos || []), ...r.musculos])],
      series: ant.series || {},
      exercicios: TRN.juntarExercicios(ant.exercicios || [], r.exercicios),
    });
    const sup = r.supostos?.length ? `<br><small>Usei ${r.exercicios.find(x => x.nome === r.supostos[0]).s} séries em ${r.supostos.map(n => _esc(TRN.fmtExercicio({ nome: n }))).join(', ')}, como nos outros. Se foi diferente, me fala (ex.: <em>"${_esc(TRN.fmtExercicio({ nome: r.supostos[0] }).toLowerCase())} 4 séries"</em>).</small>` : '';
    const linha = (x) => corrigiu.includes(x.nome) ? `• <b>${_esc(TRN.fmtExercicio(x))}</b> ✏️` : '• ' + _esc(TRN.fmtExercicio(x));
    const dica = corrigiu.length || tirados.length ? '' : '<br><small>Algo errado? Me fala só o que corrigir (ex.: <em>"a rosca foi 3x10"</em>).</small>';
    const div = cardConfirmarLista(`💪 ${tirados.length ? `Tirei ${tirados.map(n => _esc(n)).join(', ')}. ` : corrigiu.length ? 'Corrigi. ' : ''}Somar no treino de hoje (<strong>${_esc(tk.title)}</strong>)?<br>${TRN.porMusculo(r.exercicios).map(([m, xs]) => `<b>${_esc(TRN.nomeMusculo(m))}</b><br>${xs.map(linha).join('<br>')}`).join('<br>')}${sup}${semPeso}${dica}`,
      async () => {
        _treinoPendente = null;
        await updateDayTask(hojeId, tk.id, { done: true, ...reg.patch });
        // O microfone às vezes come o número de séries ("fiz séries de sete"): pergunta
        // Fila: os que vieram sem séries agora, ou o resto da fila (respondendo uma pergunta)
        const fila = pronto ? (_filaSeries || []) : r.exercicios.filter(x => !x.s && (x.r || x.kg || x.corpo));
        const sem = fila[0];
        _filaSeries = fila.slice(1);
        _faltaSeries = sem ? { m: sem.m, nome: sem.nome, em: Date.now() } : null;
        const fim = sem ? `<br>Quantas séries de <b>${_esc(TRN.fmtExercicio({ nome: sem.nome }))}</b>? Me fala só o número.` : '<br>Terminou o próximo? É só me falar.';
        return `✅ Anotado. Treino de hoje até agora:<br><small>${_esc(reg.patch.desc)}</small>${fim}`;
      }, null);
    if (!pronto) _treinoPendente = { div, tkId: tk.id, em: Date.now(), exercicios: r.exercicios, supostos: r.supostos || [], modalidades: r.modalidades, musculos: r.musculos };
    // Parte do peito que faltou (Élton, 04/11): pergunta, um exercício por vez
    const semParte = !pronto && r.exercicios.find(x => x.m === 'peito' && !x.parte && TRN.TEM_PARTE.has(x.nome) && !_parteNaoSei.has(x.nome));
    if (semParte) {
      const nomeEx = TRN.fmtExercicio({ nome: semParte.nome });
      const escolher = (parte) => async () => {
        if (!parte) { _parteNaoSei.add(semParte.nome); return 'Beleza, fica sem a parte.'; }
        if (!_treinoAberto()) return 'Esse card já foi fechado. Me fala de novo o exercício com a parte (ex.: <em>"crossover parte inferior"</em>).';
        return tentarTreinoFalado('', null, null, { r: { modalidades: _treinoPendente.modalidades || [], musculos: [], series: {},
          exercicios: [{ m: 'peito', nome: semParte.nome, parte }] }, corrige: false });
      };
      addChoices(`Qual parte do peito no <b>${_esc(nomeEx)}</b>?`, [
        { label: 'Superior', action: escolher('superior') }, { label: 'Meio', action: escolher('meio') },
        { label: 'Inferior', action: escolher('inferior') }, { label: 'Não sei', action: escolher(null) },
      ]);
    }
    return null;
  }
  const tk = fis.find(x => x.treino?.musculos?.length) || fis[0];
  const ant = tk.treino || {};
  const plano = ant.musculos?.length ? ant.musculos : TRN.musculosDoTexto(`${tk.desc || ''} ${tk.title || ''}`);
  // Soma com o que já foi registrado hoje (Élton, 04/11: "a carga do peito foi
  // 25 kg" depois de "peito 3x10" completa o peito, não apaga o 3x10)
  const series = { ...(ant.series || {}) };
  for (const [k, v] of Object.entries(r.series)) series[k] = { ...(series[k] || {}), ...v };
  const reg = TRN.patchTreino({
    modalidades: [...new Set([...(ant.modalidades || (ant.modalidade ? [ant.modalidade] : [])), ...r.modalidades])],
    musculos: [...new Set([...(ant.musculos || []), ...r.musculos])],
    series, exercicios: ant.exercicios || [], plano,
  });
  const div = cardConfirmarLista(`💪 Registrar no treino de hoje (<strong>${_esc(tk.title)}</strong>)?<br>${_esc(reg.patch.desc)}${tk.done ? '<br><small>Ela já estava marcada: só somo o que tu falou.</small>' : ''}`,
    async () => {
      await updateDayTask(hojeId, tk.id, { done: true, ...reg.patch });
      return reg.msg || 'Treino registrado 💪';
    }, null);
  // Um músculo com séries ou carga, sem o exercício: pergunta qual foi (opcional)
  const fortes = r.musculos.filter(k => k !== 'cardio');
  const v = fortes.length === 1 ? r.series[fortes[0]] : null;
  if (v && (v.s || v.r || v.kg)) {
    const m = fortes[0];
    const top = TRN.exerciciosTop(m);
    if (top.length) addChoices(`Qual exercício de ${_esc(TRN.nomeMusculo(m).toLowerCase())} foi? <small>(se quiser, pra ficar mais certinho)</small>`, top.map(nome => ({
      label: nome.replace(/\s*\(.*\)$/, ''),
      action: async () => {
        const ok = div?.querySelector('[data-ok]:not(:disabled)');
        if (ok) { ok.remove(); const nao = div.querySelector('[data-nao]'); if (nao) { nao.disabled = true; nao.textContent = 'Trocado abaixo ↓'; } }
        return tentarTreinoFalado('', null, { modalidades: ['musculacao'], musculos: [m], series: {}, exercicios: [{ m, nome, ...v }] });
      },
    })));
  }
  return null;
}

// Acrescentar/editar exercício no treino de hoje (Élton, 18/11). Antes, "acrescenta
// tríceps testa na polia" virava desafio, "editar academia" ia pra nuvem e "falta um
// exercício na academia hoje" caía nos Desafios. Sem o nome do exercício, o Pet
// pergunta e a próxima frase (10 min) com exercício entra no treino.
let _esperaExercicio = 0;
const RE_ADD_EXERC = /\b(acrescent\w*|adicion\w*|inclu\w*|coloc\w*|bot[ae]\w*|poe|ponha|add|soma|somar|faltou|falta|faltando|esqueci|edit\w*)\b/;
async function tentarAcrescentarExercicio(text) {
  const t = semAcento(String(text || '')).toLowerCase();
  if (/\b(desafio|prova|kanban|lista|compra\w*|lembr\w*|ordem|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b|\d{1,2}\s*h\b|\d{1,2}:\d{2}/.test(t)) return undefined;
  const esperando = Date.now() - _esperaExercicio < 10 * 60e3;
  const pede = RE_ADD_EXERC.test(t) || /^\s*exercicios? (?:da|na|do|no|pra|pro) (?:academia|treino)\b/.test(t);
  if (!pede && !esperando) return undefined;
  const r = TRN.lerTreinoFalado(text, { livre: true });
  if (r?.exercicios?.length) {
    _esperaExercicio = 0;
    return tentarTreinoFalado(text, null, r);
  }
  // Sem exercício: "falta um exercício na academia", "editar academia/treino"
  const pergunta = /\?|^\s*(que|quais?|como|quanto\w*|qual)\b/.test(t);
  const semNome = /\b(falt\w*|esqueci|acrescent\w*|adicion\w*)\b.*\bexercicios?\b|\bexercicios?\b.*\b(falt\w*|esqueci)\b|\bedit\w*\s+(?:a\s+|o\s+)?(?:academia|treino|muscula\w*)\b/.test(t);
  if (!pergunta && semNome && t.split(/\s+/).length <= 12) {
    _esperaExercicio = Date.now();
    return 'Qual exercício eu acrescento no treino de hoje? 💪 Fala o nome e, se quiser, séries e carga. Ex.: <em>"tríceps testa na polia 3x10 30 kg"</em>.<br><small>Pra corrigir um que já está lá: <em>"no supino foi 4x8"</em>. Pra tirar: <em>"tira o crossover"</em>.</small>';
  }
  return undefined;
}

// Consulta do treino (Élton, 04/11): "como tá o treino de hoje?", "o que eu
// treinei ontem?", "quanto peguei no supino?". Só lê, não muda nada.
async function tentarConsultaTreino(text) {
  const q = TRN.lerConsultaTreino(text);
  if (!q) return undefined;
  const DS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const rot = (id) => { const [a, m, d] = String(id).split('-').map(Number); const dt = new Date(a, m - 1, d); return `${DS[dt.getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`; };
  const hojeId = dayId(new Date());
  const nomeDia = (id) => id === hojeId ? 'hoje' : id === dayId(new Date(Date.now() - 864e5)) ? 'ontem' : rot(id);
  try {
    if (q.exercicio && !q.ini) {
      // Histórico do exercício (90 dias), do mais novo pro mais velho
      const ini = new Date(); ini.setDate(ini.getDate() - 89);
      const dias = (await fetchDaysRange(ini, new Date())).sort((a, b) => String(b.id).localeCompare(String(a.id)));
      const vezes = [];
      for (const d of dias) for (const tk of d.tasks || []) for (const x of tk.treino?.exercicios || [])
        if (x.nome === q.exercicio.nome) vezes.push({ id: d.id, x });
      const nome = TRN.fmtExercicio({ nome: q.exercicio.nome });
      if (!vezes.length) return `Não achei <b>${_esc(nome)}</b> nos teus treinos dos últimos 90 dias.`;
      const linhas = vezes.slice(0, 8).map(v => `• ${nomeDia(v.id)}: ${_esc(TRN.fmtExercicio({ ...v.x, nome: '' }).replace(/^[\s,]+/, '').trim() || 'sem séries anotadas')}`);
      return `💪 <b>${_esc(nome)}</b>, últimas vezes:<br>${linhas.join('<br>')}${vezes.length > 8 ? `<br><small>…e mais ${vezes.length - 8} antes.</small>` : ''}`;
    }
    const dias = (await fetchDaysRange(q.ini, q.fim)).sort((a, b) => String(b.id).localeCompare(String(a.id)));
    const blocos = [];
    for (const d of dias) for (const tk of d.tasks || []) {
      const tr = tk.treino;
      if (!tr || (!tr.exercicios?.length && !tr.musculos?.length && !tr.modalidades?.length)) continue;
      const ls = q.exercicio
        ? [{ m: '', itens: (tr.exercicios || []).filter(x => x.nome === q.exercicio.nome).map(TRN.fmtExercicio) }]
        : TRN.linhasTreino(tr);
      if (q.exercicio && !ls[0].itens.length) continue;
      const mods = (tr.modalidades || []).filter(k => k !== 'musculacao').map(k => TRN.MODALIDADES.find(x => x.k === k)?.nome).filter(Boolean);
      const corpo = ls.map(l => `${l.m ? `<b>${_esc(l.m)}</b>` : ''}${l.itens.length ? (l.m ? '<br>' : '') + l.itens.map(i => '• ' + _esc(i)).join('<br>') : ''}`).join('<br>');
      blocos.push(`🏋️ <b>${_esc(tk.title)}</b> (${nomeDia(d.id)})${tk.done ? ' ✅' : ''}${mods.length ? ` + ${_esc(mods.join(', '))}` : ''}<br>${corpo}`);
    }
    const quando = q.ini && q.fim && dayId(q.ini) === dayId(q.fim) ? nomeDia(dayId(q.ini)) : 'nesse período';
    if (!blocos.length) return q.exercicio
      ? `Não achei <b>${_esc(TRN.fmtExercicio({ nome: q.exercicio.nome }))}</b> no treino de ${_esc(quando)}.`
      : quando === 'hoje' ? await fichaDeHoje() + 'Ainda não tem treino anotado hoje. Quando terminar, me fala o que fez (ex.: <em>"fiz supino 4x10 com 40 kg"</em>) que eu anoto.'
      : `Não tem treino anotado ${quando === 'ontem' ? 'ontem' : `em ${_esc(quando)}`}.`;
    const cab = quando === 'nesse período' ? `💪 <b>Teus treinos de ${rot(dayId(q.ini))} a ${rot(dayId(q.fim))}</b><br><br>` : '';
    return cab + blocos.join('<br><br>');
  } catch (e) { console.warn('[pet-consulta-treino]', e); return 'Não consegui ver teu treino agora. Tenta de novo daqui a pouco.'; }
}

// Ordem dos exercícios (Élton, 04/11): "a ordem foi supino reto, inclinado,
// crucifixo…" ou "primeiro fiz X, depois Y": reordena o treino de hoje
let _esperaOrdem = 0;   // o Pet mostrou a lista e pediu a ordem nova (vale 10 min)
function _pedacosOrdem(text) {
  const t = semAcento(String(text || '')).toLowerCase();
  const esperando = Date.now() - _esperaOrdem < 10 * 60e3;
  if (!esperando && !/\bordem\b/.test(t) && !(/\bprimeir[oa]\b/.test(t) && /\b(depois|em seguida|por ultimo|por fim)\b/.test(t))) return null;
  if (/\d+\s*x\s*\d+|\bseries?\b|\bkg\b|\bquilos?\b/.test(t)) return null;
  const sem = t.replace(/\b(a|o)?\s*ordem\s*(certa|correta)?\s*(foi|e|eh|era)?\b/g, ' ')
    .replace(/\b(eu|fiz|passei|passe|fui|no|na|o|a|os|as|de|do|da|exercicio|exercicios)\b/g, ' ');
  const ps = sem.split(/,|;|\.|\b(?:e|depois|em seguida|entao|primeiro|primeira|segundo|terceiro|por ultimo|por fim|e por fim)\b/)
    .map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x.length > 2);
  return ps.length >= 2 ? ps : null;
}
// Casa cada pedaço falado com um exercício do treino pelas palavras em comum
// ("inclinado" → Supino inclinado; "crucifixo" → Crucifixo na polia (crossover))
function _ordenarPorFala(ex, pedacos) {
  const rot = ex.map(x => semAcento(`${x.nome} ${TRN.fmtExercicio({ ...x, s: null, r: null, kg: null, corpo: null, kgCorpo: null })}`).toLowerCase());
  const usados = new Set(), nova = [];
  for (const p of pedacos) {
    const ws = p.split(' ').filter(w => w.length > 3);
    let melhor = -1, nota = 0;
    ex.forEach((x, k) => {
      if (usados.has(k)) return;
      const n = ws.filter(w => new RegExp(`\\b${w.slice(0, 6)}`).test(rot[k])).length;
      if (n > nota) { nota = n; melhor = k; }
    });
    if (melhor >= 0) { usados.add(melhor); nova.push(ex[melhor]); }
  }
  if (nova.length < 2) return null;
  ex.forEach((x, k) => { if (!usados.has(k)) nova.push(x); });
  return nova;
}
async function tentarOrdemTreino(text) {
  const t0 = semAcento(String(text || '')).toLowerCase();
  // "quero mudar a ordem dos exercícios": mostra a lista numerada e espera a ordem nova
  const pedido = /\bordem\b/.test(t0) && /\b(exercicios?|treino)\b/.test(t0) && /\b(mud\w*|troc\w*|arrum\w*|corrig\w*|alter\w*|muda|ajust\w*|organiz\w*)\b/.test(t0);
  const esperando = Date.now() - _esperaOrdem < 10 * 60e3;
  // "3, 1, 2, 4, 5" depois da lista
  const nums = esperando && /^[\d\s,.;e]+$/.test(t0.trim()) ? (t0.match(/\d+/g) || []).map(Number) : null;
  const pedacos = nums ? null : _pedacosOrdem(text);
  if (!pedacos && !nums && !pedido) return undefined;
  const hojeId = dayId(new Date());
  const tks = await getDayTasks(hojeId).catch(() => []);
  const tk = tks.find(x => x.treino?.exercicios?.length >= 2);
  const mostrarLista = () => {
    _esperaOrdem = Date.now();
    return `🔢 Hoje está assim:<br>${tk.treino.exercicios.map((x, k) => `${k + 1}. ${_esc(TRN.fmtExercicio(x))}`).join('<br>')}<br><br>Me fala a ordem certa pelos números (ex.: <em>"3, 1, 2, 4, 5"</em>) ou pelos nomes (ex.: <em>"primeiro supino reto, depois o inclinado…"</em>).`;
  };
  if (pedido && !tk) return 'Ainda não tem exercícios anotados hoje pra pôr em ordem.';
  if (pedido && !pedacos) return mostrarLista();
  if (nums && tk) {
    const ex = tk.treino.exercicios;
    const ok = nums.length >= 2 && nums.every(n => n >= 1 && n <= ex.length) && new Set(nums).size === nums.length;
    if (!ok) return `Me fala os números de 1 a ${ex.length}, sem repetir (ex.: <em>"${ex.map((_, k) => k + 1).reverse().join(', ')}"</em>).`;
    const nova = [...nums.map(n => ex[n - 1]), ...ex.filter((_, k) => !nums.includes(k + 1))];
    _esperaOrdem = 0;
    const reg = TRN.patchTreino({ ...tk.treino, exercicios: nova });
    if (tk.treino.faltou) reg.patch.treino.faltou = tk.treino.faltou;
    await updateDayTask(hojeId, tk.id, reg.patch);
    return `🔢 Pronto, pus na ordem:<br>${nova.map((x, k) => `${k + 1}. ${_esc(TRN.fmtExercicio(x))}`).join('<br>')}`;
  }
  if (!pedacos) return undefined;
  // "primeiro vou na academia, depois no mercado" não é sobre o treino: segue o roteador
  const sobreTreino = /\bordem\b/.test(semAcento(text).toLowerCase()) && /\b(exercicios?|treino)\b/.test(semAcento(text).toLowerCase());
  if (!tk) return sobreTreino ? 'Ainda não tem exercícios anotados hoje pra pôr em ordem.' : undefined;
  const nova = _ordenarPorFala(tk.treino.exercicios, pedacos);
  if (!nova && pedido) return mostrarLista();
  if (!nova) return sobreTreino ? 'Não achei esses exercícios no treino de hoje 🤔 Fala os nomes como estão no card.' : undefined;
  _esperaOrdem = 0;
  const reg = TRN.patchTreino({ ...tk.treino, exercicios: nova });
  if (tk.treino.faltou) reg.patch.treino.faltou = tk.treino.faltou;
  await updateDayTask(hojeId, tk.id, reg.patch);
  return `🔢 Pronto, pus na ordem:<br>${nova.map((x, k) => `${k + 1}. ${_esc(TRN.fmtExercicio(x))}`).join('<br>')}`;
}

async function tentarDesempenho(text) {
  const rFi = await tentarFicha(text);
  if (rFi !== undefined) return rFi;
  const rO = await tentarOrdemTreino(text);
  if (rO !== undefined) return rO;
  const rC = await tentarConsultaTreino(text);
  if (rC !== undefined) return rC;
  const rF = await tentarTreinoFalado(text);
  if (rF !== undefined) return rF;
  const rT = await tentarTreino(text);
  if (rT !== undefined) return rT;
  const t = PR.semPedido(text);
  const obj = PDS.lerObjetivo(t);
  if (obj) return desempenhoObjetivo(obj);
  const ref = PDS.lerReflexao(t);
  if (ref) return desempenhoReflexao(ref);
  const c = PDS.lerConsultaDesempenho(t);
  if (c) return desempenhoConsulta(c);
  return undefined;
}

async function desempenhoConsulta(c) {
  if (c.tipo === 'recorde') {
    const desde = new Date(); desde.setDate(desde.getDate() - 400);
    const [dias, profile] = await Promise.all([fetchDaysRange(desde, new Date()), getProfile().catch(() => null)]);
    const k = calcularConstancia(dias, profile?.streakOrigin || null);
    const bm = PDS.melhorMes(dias, _hojeId());
    const nomeMes = bm ? new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(Number(bm.chave.slice(0, 4)), Number(bm.chave.slice(5)) - 1, 1)) : '';
    return `🏆 <b>Teus recordes</b><br>• Maior sequência: <b>${k.longest} ${k.longest === 1 ? 'dia' : 'dias'}</b> seguidos<br>• Sequência atual: <b>${k.current}</b> ${k.current === 1 ? 'dia' : 'dias'}${k.current && k.current >= k.longest ? ' 🔥 (é o teu recorde!)' : ''}<br>• Constância geral: <b>${k.rate}%</b> dos dias registrados${bm ? `<br>• Melhor mês: <b>${nomeMes}</b>, com ${bm.pct}% das tarefas feitas` : ''}`;
  }
  const { ini, fim, rotulo } = c.periodo;
  const dias = await fetchDaysRange(ini, fim).catch(() => null);
  if (!dias) return 'Não consegui abrir teu desempenho agora 😕 Tenta de novo daqui a pouco.';
  const hoje = _hojeId();
  const passados = dias.filter(d => d.id <= hoje);
  if (c.tipo === 'sono') {
    const s = PDS.sonoMedio(passados, sleepDuration);
    if (!s) return `Não tenho sono registrado ${rotulo}. Preenche "Acordei" e "Dormi" no Ritual (ou me fala "dormi às 23h") que eu calculo.`;
    return `😴 Teu sono ${rotulo}: média de <b>${PDS.fmtHM(s.media)}</b> por noite (${s.dias} ${s.dias === 1 ? 'dia' : 'dias'} com registro).<br>${PDS.classeSono(s.media)}`;
  }
  if (c.tipo === 'atividade') {
    const cats = await getCategories().catch(() => []);
    const cat = PCF.acharAtividade(cats, c.nome);
    const alvo = _limpoTxt(c.nome);
    const casa = (tk) => cat ? (tk.categoryId === cat.id || _limpoTxt(tk.title) === _limpoTxt(cat.name)) : _limpoTxt(tk.title).includes(alvo);
    const tarefas = passados.flatMap(d => (d.tasks || []).filter(tk => !tk.cancelled && casa(tk)).map(tk => ({ ...tk, dia: d.id })));
    if (!tarefas.length) {
      const nomes = cats.map(x => `${x.icon || '🏷️'} ${_esc(x.name)}`).join('<br>');
      return `🤔 Não encontrei <b>${_esc(c.nome)}</b> ${rotulo}. Me diz o nome exato da atividade${nomes ? `. Tuas atividades:<br>${nomes}` : '.'}`;
    }
    const feitas = tarefas.filter(tk => tk.done);
    const diasFeitos = new Set(feitas.map(tk => tk.dia)).size;
    const pct = Math.round(feitas.length / tarefas.length * 100);
    const nome = cat ? `${cat.icon || '🏷️'} ${_esc(cat.name)}` : _esc(tarefas[0].title);
    return `📊 <b>${nome}</b> ${rotulo}:<br>• Feita <b>${feitas.length}</b> de ${tarefas.length} vezes planejadas (${pct}%) ${_pctBarra(pct)}<br>• Em <b>${diasFeitos}</b> ${diasFeitos === 1 ? 'dia' : 'dias diferentes'}`;
  }
  // Geral: % das tarefas feitas até hoje + a atividade que mais e a que menos cumpriu
  let done = 0, total = 0;
  const porAtv = new Map();
  for (const d of passados) for (const tk of d.tasks || []) {
    if (tk.cancelled) continue;
    total++; if (tk.done) done++;
    const k = tk.title || '—';
    const a = porAtv.get(k) || { done: 0, total: 0 };
    a.total++; if (tk.done) a.done++;
    porAtv.set(k, a);
  }
  if (!total) return `Não tem tarefa registrada ${rotulo} ainda. Quando tiver, te mostro o desempenho 😉`;
  const pct = Math.round(done / total * 100);
  const lista = [...porAtv].filter(([, a]) => a.total >= 3).map(([k, a]) => [k, Math.round(a.done / a.total * 100), a]);
  lista.sort((a, b) => b[1] - a[1]);
  const melhor = lista[0], pior = lista.length > 1 ? lista[lista.length - 1] : null;
  return `📊 Teu desempenho ${rotulo}: <b>${pct}%</b> ${_pctBarra(pct)}<br>${done} de ${total} tarefas feitas (até hoje).` +
    (melhor && melhor[2].done ? `<br>💪 Mais firme: <b>${_esc(melhor[0])}</b> (${melhor[2].done}/${melhor[2].total})` : '') +
    (pior && pior[1] < melhor[1] ? `<br>🎯 Pra melhorar: <b>${_esc(pior[0])}</b> (${pior[2].done}/${pior[2].total})` : '');
}

async function desempenhoReflexao(r) {
  const seg = _segundaDe(new Date());
  if (r.passada) seg.setDate(seg.getDate() - 7);
  const id = dayId(seg);
  const qual = r.passada ? 'da semana passada' : 'desta semana';
  const atual = String((await getWeekNote(id).catch(() => null))?.note || '').trim();
  if (r.consultar) return atual ? `📝 Tua reflexão ${qual}:<br>${_esc(atual).replace(/\n/g, '<br>')}` : `A reflexão ${qual} está em branco. Me fala "reflexão da semana: ..." que eu anoto.`;
  if (r.abrir) return `Bora! Me fala o que tu quer escrever, assim: <em>"reflexão da semana: essa semana eu aprendi..."</em>`;
  const novo = atual ? `${atual}\n${r.conteudo}` : r.conteudo;
  cardConfirmarLista(`📝 Reflexão ${qual}:<br>${atual ? `<em>${_esc(atual)}</em><br>+ ` : ''}${_esc(r.conteudo)}`, async () => {
    await setWeekNote(id, { note: novo.slice(0, 4000) });
    _redesenharTela();
    return `✅ Anotado na reflexão ${qual}.`;
  }, null);
  return null;
}

async function desempenhoObjetivo(o) {
  const OBJ = await import('./objetivos.js');
  const lista = await OBJ.listarObjetivos().catch(() => null);
  if (!lista) return 'Não consegui abrir teus objetivos agora 😕 Tenta de novo daqui a pouco.';
  const perNome = (p) => p === 'mes' ? 'por mês' : 'por semana';
  const alvoTxt = (x) => `${x.vezes}× ${perNome(x.periodo)}${Number(x.vezesDia) > 1 ? ` (${x.vezesDia}× no dia)` : ''}`;
  const achar = (nome) => { const n = _limpoTxt(nome); return lista.find(x => _limpoTxt(x.atividadeNome || x.nome) === n) || lista.find(x => _limpoTxt(x.atividadeNome || x.nome).includes(n) || n.includes(_limpoTxt(x.atividadeNome || x.nome))); };
  if (o.tipo === 'ver') {
    if (!lista.length) return 'Tu ainda não tem metas. Cria uma assim: <em>"cria uma meta de academia 4 vezes por semana"</em>.';
    const [prog, cons] = await Promise.all([OBJ.progressoDosObjetivos(lista), OBJ.constanciaDosObjetivos(lista).catch(() => new Map())]);
    return `🏁 <b>Tuas metas</b><br>` + lista.map(x => {
      const p = prog.get(x.id) || { feitos: 0, alvo: x.vezes, pct: 0 };
      const k = cons.get(x.id)?.texto;
      return `• <b>${_esc(x.atividadeNome || x.nome)}</b>: ${p.feitos} de ${p.alvo} ${x.periodo === 'mes' ? 'no mês' : 'na semana'} ${p.cumprido ? '✅' : _pctBarra(p.pct)}${k ? ` · ${k}` : ''}`;
    }).join('<br>');
  }
  if (o.tipo === 'apagar') {
    const x = achar(o.nome);
    if (!x) return `🤔 Não achei meta de <b>${_esc(o.nome)}</b>.${lista.length ? ` Tuas metas: ${lista.map(y => _esc(y.atividadeNome || y.nome)).join(', ')}.` : ''}`;
    cardConfirmarLista(`🗑️ Apagar a meta <b>${_esc(x.atividadeNome || x.nome)}</b> (${alvoTxt(x)})?`, async () => {
      await OBJ.removerObjetivo(x.id); _redesenharTela(); return '✅ Meta apagada.';
    }, null);
    return null;
  }
  if (!o.nome) return 'De qual atividade é a meta? Ex.: <em>"cria uma meta de academia 4 vezes por semana"</em>.';
  if (o.tipo === 'mudar' || (o.tipo === 'criar' && achar(o.nome))) {
    const x = achar(o.nome);
    if (!x) return `🤔 Não achei meta de <b>${_esc(o.nome)}</b>. Pra criar: <em>"cria uma meta de ${_esc(o.nome)} ${o.vezes} vezes ${perNome(o.periodo)}"</em>.`;
    const novo = { ...x, vezes: o.vezes, periodo: o.periodo, vezesDia: o.vezesDia };
    cardConfirmarLista(`✏️ Meta <b>${_esc(x.atividadeNome || x.nome)}</b>: ${alvoTxt(x)} → <b>${alvoTxt(novo)}</b>?`, async () => {
      await OBJ.salvarObjetivo(novo); _redesenharTela(); return '✅ Meta atualizada.';
    }, null);
    return null;
  }
  // Criar: o objetivo conta pela atividade da Home. Sem ela, cria junto.
  const cats = await getCategories().catch(() => []);
  const cat = PCF.acharAtividade(cats, o.nome);
  const nome = cat ? cat.name : o.nome.charAt(0).toUpperCase() + o.nome.slice(1);
  const novo = { nome, atividadeNome: nome, vezes: o.vezes, vezesDia: o.vezesDia, periodo: o.periodo, origem: 'ritual' };
  cardConfirmarLista(`🏁 Nova meta: <b>${_esc(nome)}</b> ${alvoTxt(novo)}${cat ? '' : `<br><small>A atividade "${_esc(nome)}" ainda não existe, eu crio ela junto.</small>`}`, async () => {
    let atividadeId = cat?.id;
    if (!atividadeId) {
      const order = cats.length ? Math.max(...cats.map(x => x.order || 0)) + 1 : 1;
      atividadeId = await saveCategory(null, { name: nome, icon: _emojiAtividade(nome), color: _CATCOLORS[cats.length % _CATCOLORS.length], order, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] });
    }
    await OBJ.salvarObjetivo({ ...novo, atividadeId });
    _redesenharTela();
    return '✅ Meta criada. A contagem vem sozinha das tarefas feitas no Ritual.';
  }, null);
  return null;
}

// ── Boas-vindas de quem chega pelo link do convite (conta nova, sem nome) ──
// Depois do tutorial, o Pet abre sozinho e pede só como quer ser chamado e o WhatsApp (o resto
// a pessoa preenche quando for usar o resto do app), grava no perfil e no fim
// entra no desafio e abre o grupo.
async function boasVindasConvite(codigo) {
  const guardados = _fila.splice(0);   // check-ins esperam: primeiro o convite
  openPetChat();
  await new Promise(r => setTimeout(r, 400));
  diz('Bora pro desafio! 🦅 Pra tu entrar no grupo, só preciso de 2 coisas.');
  perguntar('convite_nome', 'Como tu prefere ser chamado(a)?', [], { codigo, guardados }, 'Como tu prefere ser chamado(a)?');
}

function perguntarWhatsapp(d) {
  return perguntar('convite_wpp', `Prazer, ${_esc(d.nome)}! E qual é o teu WhatsApp (com DDD)?`, [], d,
    'Qual é o teu WhatsApp, com DDD?');
}
async function fecharConvite(d) {
  _conversa = null;
  diz(`Pronto, ${_esc(d.nome)}! Essas foram as informações básicas pra tu entrar no grupo. ` +
    'Pra aproveitar o app inteiro, conclui as etapas do card <b>Complete seu Falcon</b> na Home 🦅');
  _fila.push(...(d.guardados || []));
  const S = await import('./desafios-sala.js');
  setTimeout(async () => { if (await S.entrarNoConvite(d.codigo)) closeChatPanel(); }, 2500);
  return 'Te levando pro grupo… 🚀';
}

Object.assign(PASSOS, {
  async convite_nome({ texto }, d) {
    const nome = PDF.lerNome(texto);
    if (!nome) return perguntar('convite_nome', 'Me fala só como quer que te chamem, tipo <em>"Aninha"</em> 🙂', [], d, 'Como tu prefere ser chamado(a)?');
    d.nome = nome;
    await setProfile({ preferredName: nome }).catch(() => {});   // é o nome que aparece no grupo
    return perguntarWhatsapp(d);
  },
  async convite_wpp({ texto }, d) {
    const fone = PDF.lerWhatsapp(texto);
    if (!fone) {
      if (d.tentouFone) return fecharConvite(d);   // não trava a entrada no grupo
      d.tentouFone = true;
      return perguntar('convite_wpp', 'Não peguei o número 😅 Manda com DDD, tipo <em>51 99876-5432</em>.', [], d, 'Qual é o teu WhatsApp, com DDD?');
    }
    await setProfile({ phone: fone }).catch(() => {});
    return fecharConvite(d);
  },
});

if (typeof window !== 'undefined') {
  window.addEventListener('falcon:convite-boas-vindas', (e) => { if (e.detail?.codigo) boasVindasConvite(e.detail.codigo); });
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.20 — KANBAN PELO PET (Élton, 26/11 — tarefas do dia, em Ferramentas)
// ═══════════════════════════════════════════════════════════════
// "põe comprar pão no kanban da casa", "move o relatório pra fazendo",
// "terminei o trabalho da faculdade" (→ Feito), "o que tem no meu kanban?",
// "quanto tempo levei nas tarefas da faculdade essa semana?", "abre o kanban".
// Modalidades (Trabalho, Faculdade, Casa, Pessoal…) → colunas A fazer/Fazendo/Feito.
// Leitor em pet-kanban.js; banco em kanban.js; tela em kanban-ui.js. Sempre com card.
async function _kanbanDepois() {
  try { (await import('./kanban-ui.js')).recarregarKanban(); } catch {}
}
function _abrirKanbanTela(modalidade) {
  import('./kanban-ui.js').then(m => m.abrirKanban(modalidade ? { modalidade } : {})).catch(() => {});
}
// ═══════════════════════════════════════════════════════════════
// BLOCO 8.21 — FONTES DE RENDA PELO PET (Élton, 26/11)
// ═══════════════════════════════════════════════════════════════
let _rendaCache = { t: 0, f: null };
async function _rendaDepois() { _rendaCache = { t: 0, f: null }; try { (await import('./renda-ui.js')).recarregarRenda(); } catch { /* sem tela */ } }
// ═══════════════════════════════════════════════════════════════
// BLOCO 8.22 — REGISTRAR GASTO E GANHO PELO PET (Élton, 11/12)
// "gastei 47 no perfume pro negócio, reinvestimento" → abre o pop-up de registrar do
// Controle financeiro já preenchido (Pessoal/Negócio, Reinvestimento/Aporte, valor e nome).
// O pop-up é a confirmação: a pessoa confere e toca em Registrar.
// ═══════════════════════════════════════════════════════════════
// (29/12, Élton) "exclui o cofrinho Viagem": abre os Cofrinhos com a confirmação no cartão
const _RE_COFRE = /^(?:(?:pet|falcon|por favor|pode|quero|preciso)[\s,]+)*(?:exclu\w*|apag\w*|remov\w*|delet\w*|ocult\w*|escond\w*)\s+(?:(?:o|esse|este|meu)\s+){0,2}(?:cofrinho|cofre)\b\s*(?:duplicado\s*)?(?:(?:de nome|chamado)\s+)?["“”']?(.*?)["“”'.!?\s]*$/i;
// (02/01/2027, Élton) "confere os cofrinhos", "junta o cofrinho Faculdade", "muda o nome do cofrinho Viagem": abre na tela certa
const _INI_COFRE = '^(?:(?:pet|falcon|por favor|pode|quero|preciso)[\\s,]+)*';
const _RE_CONFERE = new RegExp(_INI_COFRE + '(?:confer\\w*|reconcili\\w*)\\s+(?:(?:o|os|meus?)\\s+)*(?:saldos?\\s+(?:d[eo]s?\\s+)?(?:meus?\\s+)?)?(?:cofrinhos?|cofres?)[.!?\\s]*$', 'i');
const _RE_JUNTA = new RegExp(_INI_COFRE + '(?:junt\\w*|mescl\\w*|un(?:e|ir))\\s+(?:(?:o|os|meus?)\\s+)*(?:cofrinhos?|cofres?)(?:\\s+repetidos?)?\\s*["“”\']?(.*?)["“”\'.!?\\s]*$', 'i');
const _RE_NOME_COFRE = new RegExp(_INI_COFRE + '(?:mud\\w*|troc\\w*|alter\\w*|renome\\w*)\\s+(?:o\\s+)?(?:nome\\s+d[eo]\\s+)?(?:meu\\s+)?(?:cofrinho|cofre)\\s+["“”\']?(.*?)["“”\'.!?\\s]*$', 'i');
async function _cofreNaTela(t) {
  const nome = _RE_NOME_COFRE.test(t) && /nome|renome/i.test(t) ? _RE_NOME_COFRE.exec(t)[1] : '', junta = _RE_JUNTA.exec(t);
  const pedido = _RE_CONFERE.test(t) ? { conferir: true } : junta ? { juntar: junta[1].split(/\s+(?:com|e)\s+(?:o\s+)?/i)[0] } : nome ? { nome } : null;
  if (!pedido && /^(?:.{0,20}\s)?(?:quanto|rendimento)\b.*\b(?:cofrinhos?|cofres?)\b/i.test(t) && /rend/i.test(t)) {
    if (document.getElementById('cf-ov')) return 'Na aba Cofrinhos, abre um cofrinho: o <b>📈 rendimento</b> dele aparece embaixo do saldo.';
    try { await (await import('./controle-financeiro.js')).abrirControle({ aba: 'cofres' }); } catch (e) { return `Não consegui abrir os Cofrinhos agora 😕 ${_esc(e.message || '')}`; }
    return 'Abri os teus Cofrinhos. Toca no nome de um: o <b>📈 rendimento</b> estimado e o valor líquido aparecem embaixo do saldo.';
  }
  if (!pedido) return undefined;
  const bt = pedido.conferir ? '✅ Conferir saldos' : pedido.nome ? '✏️ Mudar nome' : '🔗 Juntar com outro';
  if (document.getElementById('cf-ov')) return `Na aba Cofrinhos, toca em <b>${bt}</b>.`;
  let achou;
  try { const c = await import('./controle-financeiro.js'); achou = await c.abrirControle({ aba: 'cofres', cofre: pedido }); }
  catch (e) { return `Não consegui abrir os Cofrinhos agora 😕 ${_esc(e.message || '')}`; }
  if (pedido.conferir) return 'Abri a lista dos teus cofrinhos. Toca em <b>📷 Ler prints do Mercado Pago</b> ou põe o valor de cada um. Depois confere e toca em <b>Salvar</b>: eu anoto a diferença.';
  return achou ? `Abri o cofrinho <b>${_esc(achou)}</b>. ${pedido.nome ? 'Escreve o nome novo e toca em <b>Salvar</b>.' : 'Escolhe com qual ele se junta. Dá pra desfazer depois.'}` : `Abri os teus Cofrinhos. No cartão dele, toca em <b>${bt}</b>.`;
}
async function tentarCofrinho(text) {
  const tela = await _cofreNaTela(String(text || '').trim()); if (tela) return tela;
  const m = _RE_COFRE.exec(String(text || '').trim());
  if (!m) return undefined;
  if (document.getElementById('cf-ov')) return 'No cartão do cofrinho, toca em <b>🗑️ Excluir</b>.';
  let achou;
  try { const c = await import('./controle-financeiro.js'); achou = await c.abrirControle({ aba: 'cofres', excluir: m[1] }); }
  catch (e) { return `Não consegui abrir os Cofrinhos agora 😕 ${_esc(e.message || '')}`; }
  return achou ? `Abri o cofrinho <b>${_esc(achou)}</b>. Confere e toca em <b>Excluir</b>.`
    : `Abri os teus Cofrinhos${m[1] ? `, mas não achei um só com o nome <b>${_esc(m[1])}</b>` : ''}. No cartão dele, toca em <b>🗑️ Excluir</b>.`;
}
async function tentarFinancas(text) {
  const p = PFI.lerRegistro(PR.semPedido(text));
  if (!p) return undefined;
  try { const m = await import('./controle-financeiro.js'); await m.abrirRegistro(p); }
  catch (e) { return `Não consegui abrir o Controle financeiro agora 😕 ${_esc(e.message || '')}`; }
  const oque = p.tipo === 'ganho' ? 'ganho' : p.natureza === 'negocio' ? 'gasto do negócio' : 'gasto';
  const falta = p.tipo === 'gasto' && p.natureza === 'negocio' && !p.tipo_neg ? ' Só falta dizer se foi <b>reinvestimento</b> (dinheiro do próprio negócio) ou <b>aporte</b> (dinheiro teu).' : '';
  const cai = p.recebe_em ? ` A receber: cai na conta ${p.recebe_em.slice(8, 10)}/${p.recebe_em.slice(5, 7)}.` : '';
  return `Abri o registro do ${oque}${p.valor ? ` de <b>R$ ${p.valor.toFixed(2).replace('.', ',')}</b>` : ''}${p.descricao ? ` (<b>${_esc(p.descricao)}</b>)` : ''} com o que tu falou.${falta}${cai} Confere e toca em <b>Registrar</b> ✅`;
}

function _abrirRendaTela() { import('./renda-ui.js').then(m => m.abrirFontesRenda()).catch(() => {}); }

async function tentarRenda(text) {
  const p = PRD.lerRenda(PR.semPedido(text));
  if (!p) return undefined;
  const R = await import('./renda.js');
  let fontes;
  // "adiciona X na Y" sem a palavra cliente passa por aqui muitas vezes (listas): usa a cópia de 1 min
  try { fontes = p.fraco && _rendaCache.f && Date.now() - _rendaCache.t < 60000 ? _rendaCache.f : await R.lerFontes(); _rendaCache = { t: Date.now(), f: fontes }; }
  catch (e) { return p.fraco ? undefined : `Não consegui abrir teus Negócios agora 😕 ${_esc(e.message || '')}`; }
  // Achar card pelo nome: no modo fraco, só nome igual ou que começa igual
  const achar = (nome, tipo = null) => {
    if (!nome) return null;
    if (!p.fraco) return R.acharFonte(fontes, nome, tipo);
    const a = R.norm(nome), l = tipo ? fontes.filter(f => f.tipo === tipo) : fontes;
    return l.find(f => R.norm(f.nome) === a) || l.find(f => R.norm(f.nome).startsWith(a) && a.length >= 4) || null;
  };
  const arvore = (pai = null, nivel = 0) => R.filhas(fontes, pai).map(f =>
    `${'&nbsp;&nbsp;&nbsp;&nbsp;'.repeat(nivel)}${_esc(f.icone)} <b>${_esc(f.nome)}</b> <small>(${R.tipoDe(f.tipo).nome})</small>` + (f.tipo === 'grupo' ? '<br>' + arvore(f.id, nivel + 1) : '')).join('<br>');
  const abrir = [{ label: '💼 Abrir Negócios', action: () => { _abrirRendaTela(); return null; } }];

  if (p.acao === 'abrir') { _abrirRendaTela(); return 'Abrindo teus Negócios 💼'; }
  // (11/12) Estilo do negócio e 📦 Estoque da Loja
  if (p.acao === 'estilo') {
    const f = achar(p.alvo), e = R.ESTILOS.find(x => x.k === p.estilo);
    if (!f) return `Não achei o negócio <b>${_esc(p.alvo)}</b>. Os teus:<br>${arvore()}`;
    cardConfirmarLista(`🏷️ Deixar <b>${_esc(f.nome)}</b> com o estilo <b>${e.icone} ${e.nome}</b>?${e.k === 'loja' ? '<br><small>Ele ganha o 📦 Estoque por dentro.</small>' : ''}`, async () => {
      await R.mudarFonte(f.id, { estilo: e.k });
      return `Pronto: <b>${_esc(f.nome)}</b> agora é ${e.icone} ${e.nome}.`;
    }, _rendaDepois);
    return null;
  }
  if (p.acao === 'venda') {
    const lojas = fontes.filter(x => R.estiloDe(x)?.k === 'loja');
    if (!lojas.length) return undefined;   // sem loja, "vendi…" não é com os Negócios
    const prods = (await Promise.all(lojas.map(l => R.lerProdutos(l.id).then(ps => ps.map(x => ({ ...x, loja: l }))).catch(() => [])))).flat();
    const a = R.norm(p.produto || '');
    const prod = prods.find(x => R.norm(x.nome) === a) || prods.find(x => a && (R.norm(x.nome).includes(a) || a.includes(R.norm(x.nome))))
      || prods.find(x => a.split(' ').some(w => w.length >= 4 && R.norm(x.nome).includes(w)));
    const loja = prod?.loja || (lojas.length === 1 ? lojas[0] : null);
    if (!loja) return `De qual loja? ${lojas.map(x => `<b>${_esc(x.nome)}</b>`).join(', ')}.`;
    const UI = await import('./renda-ui.js');
    UI.abrirVendas(loja.id, { produto_id: prod?.id, qtd: p.qtd, valor: p.valor, cliente_nome: p.cliente || '' });
    return `Abri a <b>🧾 Nova venda</b> de ${_esc(loja.icone)} <b>${_esc(loja.nome)}</b>${prod ? ` com <b>${_esc(prod.nome)}</b>` : ''}. Confere e toca em <b>Registrar venda</b> ✅`;
  }
  if (p.acao === 'estoque' || p.acao === 'estoque_add') {
    const lojas = fontes.filter(x => R.estiloDe(x)?.k === 'loja');
    const f = p.alvo ? achar(p.alvo) : lojas.length === 1 ? lojas[0] : null;
    if (!f) return lojas.length ? `De qual negócio? As tuas lojas: ${lojas.map(x => `<b>${_esc(x.nome)}</b>`).join(', ')}.` : 'Nenhum negócio teu está com o estilo <b>🛍️ Loja</b> ainda. Fala, por exemplo, <em>"o estilo da Venda de Perfumes é loja"</em>.';
    const UI = await import('./renda-ui.js');
    if (p.acao === 'estoque') { UI.abrirEstoque(f.id); return `Abrindo o <b>📦 Estoque</b> de ${_esc(f.icone)} <b>${_esc(f.nome)}</b>`; }
    const qtd = p.qtd != null ? Number(p.qtd) : 1;
    cardConfirmarLista(`📦 Pôr no estoque de <b>${_esc(f.nome)}</b>: <b>${_esc(p.nome)}</b>, ${qtd} ${qtd === 1 ? 'unidade' : 'unidades'}${p.custo ? `, custo <b>${R.reais(Number(p.custo))}</b>` : ''}${p.preco ? `, venda <b>${R.reais(Number(p.preco))}</b>` : ''}?`, async () => {
      await R.salvarProduto({ fonte_id: f.id, nome: p.nome, custo: p.custo, preco: p.preco, qtd });
      return `<b>${_esc(p.nome)}</b> no estoque. 📦`;
    }, _rendaDepois, async () => addChoices('Quer ver?', [{ label: '📦 Abrir o estoque', action: () => { UI.abrirEstoque(f.id); return null; } }]));
    return null;
  }
  if (p.acao === 'campanhas') {
    const A = await import('./anuncios.js');
    if (!p.alvo) { A.abrirAnuncios(); return 'Abrindo <b>📣 Todas as campanhas</b>'; }
    const f = achar(p.alvo);
    if (!f) return `Não achei um negócio chamado <b>${_esc(p.alvo)}</b>. Os teus: ${fontes.map(x => `<b>${_esc(x.nome)}</b>`).join(', ')}.`;
    A.abrirCampanhasDoNegocio(f); return `Abrindo as <b>📣 Campanhas</b> de ${_esc(f.icone)} <b>${_esc(f.nome)}</b>`;
  }
  if (p.acao === 'listar') return `💼 Teus negócios:<br>${arvore()}<br><small>Pra abrir: "abre os negócios".</small>`;

  if (p.acao === 'ver_clientes') {
    const f = achar(p.alvo, 'clientes');
    if (!f) return `Não achei um card de clientes chamado <b>${_esc(p.alvo)}</b>. Os teus: ${fontes.filter(x => x.tipo === 'clientes').map(x => `<b>${_esc(x.nome)}</b>`).join(', ') || 'nenhum ainda'}.`;
    const cl = await R.lerClientes(f.id);
    if (R.estiloDe(f)?.k === 'loja') (await import('./renda-ui.js')).abrirClientesLoja(f.id);   // (11/12) Loja: abre o card 👥 Clientes
    if (!cl.length) return `${_esc(f.icone)} <b>${_esc(f.nome)}</b> ainda não tem clientes.`;
    return `${_esc(f.icone)} Clientes de <b>${_esc(f.nome)}</b>:<br>` + cl.map(c => `• <b>${_esc(c.nome)}</b>${c.fase ? ` · ${_esc(c.fase)}` : ''}${c.contato ? ` · 📱 ${_esc(c.contato)}` : ''}${c.proximo_em ? ` · próximo pagamento ${R.dataBR(c.proximo_em)}${c.proximo_valor != null ? ' (' + R.reais(c.proximo_valor) + ')' : ''}` : ''}`).join('<br>');
  }

  if (p.acao === 'criar') {
    if (!p.nome) return 'Qual o nome do card? Ex.: <em>"cria a fonte de renda Altas Vendas"</em>.';
    let pai = null;
    if (p.dentro) {
      pai = achar(p.dentro);
      if (!pai) return `Não achei <b>${_esc(p.dentro)}</b> nos teus Negócios. Os teus:<br>${arvore()}`;
      if (pai.tipo !== 'grupo') return `<b>${_esc(pai.nome)}</b> é um card de ${R.tipoDe(pai.tipo).nome.toLowerCase()}, não abre outros cards dentro. Dá pra mudar isso tocando no ⋯ dele, se estiver vazio.`;
    }
    const ja = fontes.find(f => (f.pai_id || null) === (pai?.id || null) && R.norm(f.nome) === R.norm(p.nome));
    if (ja) return `Já tens o card <b>${_esc(ja.nome)}</b> aí. 👍`;
    const tipo = p.tipo || (/mentoria/i.test(p.nome) ? 'mentoria' : 'clientes');
    cardConfirmarLista(`💸 Criar o card <b>${_esc(p.nome)}</b>${pai ? ` dentro de <b>${_esc(pai.nome)}</b>` : ' nos Negócios'}, do tipo <b>${R.tipoDe(tipo).icone} ${R.tipoDe(tipo).nome}</b>?<br><small>${R.tipoDe(tipo).dica}. Pra outro tipo, fala "...de clientes", "...com divisões" ou "...de mentoria".</small>`, async () => {
      await R.criarFonte({ nome: p.nome, icone: R.tipoDe(tipo).icone === '📂' ? '💼' : R.tipoDe(tipo).icone, tipo, pai_id: pai?.id || null }, fontes);
      return `Card <b>${_esc(p.nome)}</b> criado. 💸`;
    }, _rendaDepois, async () => addChoices('Quer ver?', abrir));
    return null;
  }

  if (p.acao === 'mover') {
    const f = R.acharFonte(fontes, p.nome);
    if (!f) return p.fraco ? undefined : `Não achei o card <b>${_esc(p.nome)}</b>. Os teus:<br>${arvore()}`;
    let dest = null, depois = null;
    if (p.abaixoDe) {
      const y = R.acharFonte(fontes, p.abaixoDe);
      if (!y) return p.fraco ? undefined : `Não achei <b>${_esc(p.abaixoDe)}</b> nos teus Negócios. Os teus:<br>${arvore()}`;
      if (y.id === f.id) return `<b>${_esc(f.nome)}</b> não fica embaixo dele mesmo. 😅`;
      if (y.pai_id && (y.pai_id === f.id || R.descendentes(fontes, f.id).has(y.pai_id))) return 'Não dá pra pôr um card dentro dele mesmo. 😅';
      dest = y.pai_id ? fontes.find(x => x.id === y.pai_id) : null; depois = y.id;
      cardConfirmarLista(`📂 Pôr <b>${_esc(f.nome)}</b> logo abaixo de <b>${_esc(y.nome)}</b>${dest ? ` (dentro de ${_esc(dest.nome)})` : ' nos Negócios'}?`, async () => {
        await R.moverFonte(f.id, dest?.id || null, fontes, depois);
        return `<b>${_esc(f.nome)}</b> agora fica logo abaixo de ${_esc(y.nome)}. 📂`;
      }, _rendaDepois, async () => addChoices('Quer ver?', abrir));
      return null;
    }
    if (p.destino) {
      dest = R.acharFonte(fontes, p.destino);
      if (!dest) return p.fraco ? undefined : `Não achei <b>${_esc(p.destino)}</b> nos teus Negócios. Os teus:<br>${arvore()}`;
      if (dest.id === f.id || R.descendentes(fontes, f.id).has(dest.id)) return 'Não dá pra pôr um card dentro dele mesmo. 😅';
      const cheio = fontes.some(x => x.pai_id === dest.id) || (await R.lerClientes(dest.id).catch(() => [])).length;
      if (dest.tipo !== 'grupo' && (dest.tipo !== 'clientes' || cheio)) return `<b>${_esc(dest.nome)}</b> é um card de ${R.tipoDe(dest.tipo).nome.toLowerCase()} e não pode receber outros cards dentro.`;
    }
    if ((f.pai_id || null) === (dest?.id || null)) return `<b>${_esc(f.nome)}</b> já está aí. 👍`;
    const vira = dest && dest.tipo !== 'grupo' ? `<br><small>${_esc(dest.nome)} vira um card com divisões (abre outros cards dentro).</small>` : '';
    cardConfirmarLista(`📂 Mover <b>${_esc(f.nome)}</b> pra ${dest ? `dentro de <b>${_esc(R.caminho(fontes, dest))}</b>` : 'fora, direto nos <b>Negócios</b>'}?${vira}`, async () => {
      await R.moverFonte(f.id, dest?.id || null, fontes);
      return `<b>${_esc(f.nome)}</b> agora fica ${dest ? `dentro de ${_esc(dest.nome)}` : 'direto nos Negócios'}. 📂`;
    }, _rendaDepois, async () => addChoices('Quer ver?', abrir));
    return null;
  }

  if (p.acao === 'cliente') {
    const f = achar(p.alvo, 'clientes');
    if (!f) return p.fraco ? undefined : `Não achei um card de clientes chamado <b>${_esc(p.alvo)}</b>. Os teus: ${fontes.filter(x => x.tipo === 'clientes').map(x => `<b>${_esc(x.nome)}</b>`).join(', ') || 'nenhum ainda'}.`;
    if (!p.nome) return 'Qual o nome do cliente?';
    const cl = await R.lerClientes(f.id).catch(() => []);
    const ja = cl.find(c => R.norm(c.nome) === R.norm(p.nome));
    if (ja) return `<b>${_esc(ja.nome)}</b> já está em <b>${_esc(f.nome)}</b>. 👍`;
    cardConfirmarLista(`👥 Adicionar <b>${_esc(p.nome)}</b> como cliente em <b>${_esc(R.caminho(fontes, f))}</b>?<br><small>Depois, tocando nela, dá pra pôr WhatsApp, fase e pagamentos.</small>`, async () => {
      await R.criarCliente(f.id, { nome: p.nome });
      return `<b>${_esc(p.nome)}</b> entrou em ${_esc(f.nome)}. 👥`;
    }, _rendaDepois, async () => addChoices('Quer ver?', abrir));
    return null;
  }
  return undefined;
}

// Permuta da Mentoria (Élton, 27/11): aluna que paga em serviço. Só age se a frase
// tem o nome de uma aluna com permuta (senão "fiz a massagem" segue pro Ritual).
async function tentarPermuta(text) {
  const p = PRD.lerPermuta(PR.semPedido(text));
  if (!p) return undefined;
  const M = await import('./mentoria.js');
  let leads;
  try { leads = await M.getLeads(); } catch { return undefined; }
  const t = PRD.norm(text);
  if (p.acao === 'relatorio') {
    // Relatório da aluna: qualquer aluna (pagou ou tem permuta), achada pelo primeiro nome
    const alunas = leads.filter(l => l.pago_em || l.permuta);
    const a = alunas.find(x => { const n = PRD.norm(x.nome || '').split(' ')[0]; return n.length >= 3 && new RegExp(`\\b${n}\\b`).test(t); });
    if (!a) {
      // Cliente de uma fonte de renda com proposta (ex.: agência de marketing)
      let cli = [];
      try { cli = (await (await import('./renda.js')).lerClientes()).filter(c => c.jornada); } catch { /* sem SQL */ }
      const c = cli.find(x => { const n = PRD.norm(x.nome || '').split(' ')[0]; return n.length >= 3 && new RegExp(`\\b${n}\\b`).test(t); });
      if (!c) return undefined;
      (await import('./cliente-relatorio.js?v=10')).abrirFichaCliente(c);
      return `📋 Abri a proposta e o relatório da <b>${_esc((c.nome || '').split(' ')[0])}</b>. Dá pra salvar em PDF ou mandar o resumo no WhatsApp.`;
    }
    const R = await import('./mentoria-relatorio.js?v=14');
    R.abrirRelatorio(a);
    return `📄 Abri o relatório da <b>${_esc((a.nome || '').split(' ')[0])}</b>. Dá pra salvar em PDF ou mandar o resumo no WhatsApp.`;
  }
  const comPerm = leads.filter(l => l.permuta && M.resumoPermuta(l.permuta));
  const l = comPerm.find(x => { const n = PRD.norm(x.nome).split(' ')[0]; return n.length >= 3 && new RegExp(`\\b${n}\\b`).test(t); });
  if (!l) return undefined;
  const r = M.resumoPermuta(l.permuta), nome = _esc((l.nome || '').split(' ')[0]), serv = _esc(r.servico.toLowerCase());
  const plural = serv.replace(/m$/, 'n') + 's';
  const linha = (x) => `🔁 <b>${nome}</b>: ${x.feitas} de ${x.precisa} ${plural} · ${_brlPerm(x.pago)} de ${_brlPerm(x.total)}${x.quitada ? ' · ✅ quitada' : ` · faltam ${_brlPerm(x.falta)} (${x.restam})`}${x.atrasadas ? ` · ⚠️ ${x.atrasadas} atrasada${x.atrasadas === 1 ? '' : 's'}` : x.esperadas != null && !x.quitada ? ' · em dia' : ''}`;
  if (p.acao === 'ver') return linha(r);
  if (p.acao === 'falta') return `Não precisa marcar falta: cada ${serv} é um pagamento e o atraso eu conto sozinho pelas semanas. ${linha(r)}`;
  const d = new Date(); if (p.dia === 'ontem') d.setDate(d.getDate() - 1);
  const z = n => String(n).padStart(2, '0'), dia = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  // 30/11: "a Larissa fez massagem na minha mãe" → conta pra outra pessoa (paga, mas não mexe no atraso)
  const quem = (r.pessoas || []).find(q => { const n = PRD.norm(q); return n.length >= 2 && new RegExp(`\\b${n}\\b`).test(t); }) || '';
  const item = { d: dia, t: 'feita', em: new Date().toISOString() }; if (quem) item.p = quem;
  const novo = { ...l.permuta, itens: [...(l.permuta.itens || []), item] };
  const ja = (l.permuta.itens || []).filter(i => i.d === dia).length;
  cardConfirmarLista(`🔁 Marcar ${ja ? 'mais uma' : 'a'} ${serv} de <b>${nome}</b>${quem ? ` pra <b>${_esc(quem)}</b>` : ''} ${p.dia} (${_brlPerm(r.unit)}) na permuta?${quem ? '<br><small>Paga a mentoria, mas não tira o atraso das tuas.</small>' : r.atrasadas ? `<br><small>Ela tem ${r.atrasadas} atrasada${r.atrasadas === 1 ? '' : 's'}: essa quita uma.</small>` : ''}`, async () => {
    await M.salvarLead(l.id, { permuta: novo });
    return `Marcado. ${linha(M.resumoPermuta(novo))}`;
  }, null, null);
  return null;
}
const _brlPerm = v => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });

// Lista colada com vários trabalhos (Élton, 26/11): cada trabalho vira uma
// modalidade (cria as que faltam) e cada tarefa vai pra coluna escrita na
// frente (A fazer / Fazendo / Feito). Um card só pra confirmar tudo.
async function tentarKanbanBloco(text) {
  const grupos = PKB.lerBloco(text);
  if (!grupos) return undefined;
  const K = await import('./kanban.js');
  let mods, tarefas;
  try { [mods, tarefas] = await Promise.all([K.lerModalidades(), K.lerTarefas()]); }
  catch (e) { return `Não consegui abrir teu Kanban agora 😕 ${_esc(e.message || '')}`; }
  const usadas = new Set(mods.map(m => m.cor));
  const livre = () => { const c = K.CORES.find(x => !usadas.has(x.k)) || K.CORES[(usadas.size) % K.CORES.length]; usadas.add(c.k); return c.k; };
  const plano = grupos.map(g => {
    const mod = mods.find(m => PKB.norm(m.nome) === PKB.norm(g.modalidade)) || PKB.acharModalidade(mods, g.modalidade);
    const cor = mod ? mod.cor : livre();
    const daMod = mod ? tarefas.filter(t => t.modalidade_id === mod.id) : [];
    const itens = g.tarefas.map(x => {
      const ja = daMod.find(t => PKB.norm(t.titulo) === PKB.norm(x.titulo));
      return { ...x, ja, acao: !ja ? 'criar' : ja.coluna !== x.coluna ? 'mover' : 'igual' };
    });
    return { nome: mod ? mod.nome : g.modalidade, mod, cor, itens };
  });
  const total = plano.reduce((n, p) => n + p.itens.filter(i => i.acao !== 'igual').length, 0);
  const novas = plano.filter(p => !p.mod).length;
  if (!total && !novas) return '📌 Tudo isso já está no teu Kanban, do jeito que tu mandou. 👍';
  const resumo = plano.map(p => {
    const c = K.cor(p.cor);
    const cab = `<b>${_esc(p.nome)}</b> ${p.mod ? '' : `<small>🆕 modalidade nova · ${c.nome}</small>`}`;
    const cols = K.COLUNAS.map(col => {
      const l = p.itens.filter(i => i.coluna === col.k);
      if (!l.length) return '';
      return `<u>${col.nome}</u><br>` + l.map(i => `• ${_esc(i.titulo)}${i.acao === 'mover' ? ` <small>(estava em ${K.nomeColuna(i.ja.coluna)})</small>` : i.acao === 'igual' ? ' <small>(já está)</small>' : ''}`).join('<br>');
    }).filter(Boolean).join('<br>');
    return `${cab}<br>${cols}`;
  }).join('<br><br>');
  cardConfirmarLista(`📌 Montar o Kanban assim:<br><br>${resumo}`, async () => {
    let criadas = 0, movidas = 0, mods2 = 0;
    for (const p of plano) {
      let mod = p.mod;
      if (!mod) {
        const ordem = (mods.length ? Math.max(...mods.map(x => x.ordem)) : 0) + 1;
        mod = await K.criarModalidade(p.nome, p.cor, ordem); mods.push(mod); mods2++;
      }
      for (const col of K.COLUNAS) {
        const irmas = tarefas.filter(t => t.modalidade_id === mod.id && t.coluna === col.k);
        // de baixo pra cima, pra ficar na mesma ordem da lista no topo da coluna
        for (const i of p.itens.filter(x => x.coluna === col.k).reverse()) {
          if (i.acao === 'criar') { const n = await K.criarTarefa({ modalidade_id: mod.id, titulo: i.titulo, coluna: col.k }, irmas); irmas.push(n); tarefas.push(n); criadas++; }
          else if (i.acao === 'mover') { const ordem = irmas.length ? Math.min(...irmas.map(x => x.ordem)) - 1 : 0; await K.moverTarefa(i.ja, col.k, ordem); irmas.push(i.ja); movidas++; }
        }
      }
    }
    const partes = [mods2 && `${mods2} ${mods2 === 1 ? 'modalidade nova' : 'modalidades novas'}`, criadas && `${criadas} ${criadas === 1 ? 'tarefa criada' : 'tarefas criadas'}`, movidas && `${movidas} ${movidas === 1 ? 'tarefa mudou' : 'tarefas mudaram'} de coluna`].filter(Boolean);
    return `Pronto! ${partes.join(', ')}. 📌`;
  }, _kanbanDepois, async () => addChoices('Quer ver?', [{ label: '📌 Abrir o Kanban', action: () => { _abrirKanbanTela(); return null; } }]));
  return null;
}

// "cria a modalidade Treino", "muda a cor da Casa pra rosa", "renomeia a
// modalidade X pra Y", "apaga a modalidade X", "quais minhas modalidades"
async function tentarModalidade(text) {
  const p = PKB.lerModalidadeCmd(PR.semPedido(text));
  if (!p) return undefined;
  const K = await import('./kanban.js');
  let mods, tarefas;
  try { [mods, tarefas] = await Promise.all([K.lerModalidades(), K.lerTarefas()]); }
  catch (e) { return `Não consegui abrir teu Kanban agora 😕 ${_esc(e.message || '')}`; }
  const lista = () => mods.map(m => `<b>${_esc(m.nome)}</b> <small>(${K.cor(m.cor).nome})</small>`).join(', ');
  const coresTxt = K.CORES.map(c => c.nome.toLowerCase()).join(', ');
  if (p.acao === 'listar') return `📌 Tuas modalidades no Kanban: ${lista()}.`;
  if (p.acao === 'criar') {
    if (!p.nome) return 'Qual o nome da modalidade? Ex.: <em>"cria a modalidade Treino"</em>.';
    const ja = mods.find(m => PKB.norm(m.nome) === PKB.norm(p.nome));
    if (ja) return `Já tens a modalidade <b>${_esc(ja.nome)}</b>. 👍`;
    const usadas = new Set(mods.map(m => m.cor));
    const cor = p.cor || (K.CORES.find(c => !usadas.has(c.k)) || K.CORES[0]).k;
    cardConfirmarLista(`📌 Criar a modalidade <b>${_esc(p.nome)}</b> no Kanban, na cor <b>${K.cor(cor).nome}</b>?`, async () => {
      await K.criarModalidade(p.nome, cor, (mods.length ? Math.max(...mods.map(x => x.ordem)) : 0) + 1);
      return `Modalidade <b>${_esc(p.nome)}</b> criada. 📌`;
    }, _kanbanDepois);
    return null;
  }
  const mod = p.nome ? (mods.find(m => PKB.norm(m.nome) === PKB.norm(p.nome)) || PKB.acharModalidade(mods, p.nome)) : null;
  if (!mod) return `Não achei a modalidade <b>${_esc(p.nome || '')}</b>. As tuas: ${lista()}.`;
  if (p.acao === 'cor') {
    if (!p.cor) return `Essa cor eu não tenho na paleta 😕 Dá pra escolher: ${coresTxt}.`;
    cardConfirmarLista(`🎨 <b>${_esc(mod.nome)}</b> fica <b>${K.cor(p.cor).nome}</b> (cor do botão e dos cards)?`, async () => {
      await K.mudarModalidade(mod.id, { cor: p.cor }); return 'Cor trocada. 🎨';
    }, _kanbanDepois);
    return null;
  }
  if (p.acao === 'renomear') {
    if (!p.novo) return 'Qual o nome novo?';
    cardConfirmarLista(`✏️ A modalidade <b>${_esc(mod.nome)}</b> passa a se chamar <b>${_esc(p.novo)}</b>?`, async () => {
      await K.mudarModalidade(mod.id, { nome: p.novo }); return 'Nome trocado. ✏️';
    }, _kanbanDepois);
    return null;
  }
  if (p.acao === 'apagar') {
    if (mods.length <= 1) return 'Precisa ficar pelo menos uma modalidade no Kanban.';
    const n = tarefas.filter(t => t.modalidade_id === mod.id).length;
    cardConfirmarLista(`🗑️ Apagar a modalidade <b>${_esc(mod.nome)}</b>${n ? ` e as ${n === 1 ? 'tarefa' : n + ' tarefas'} dela (inclusive o histórico do Feito)` : ''}?`, async () => {
      await K.apagarModalidade(mod.id); return 'Modalidade apagada. 🗑️';
    }, _kanbanDepois);
    return null;
  }
  return undefined;
}

// "manda a lista da Casa pro Kanban", "envia a categoria Reforma pro kanban":
// os itens pendentes viram cards no "A fazer" (modalidade com o nome do grupo,
// ou o nome que a pessoa disser: "...pro kanban na modalidade Obra").
async function tentarListaProKanban(text) {
  const t = PR.semPedido(text);
  if (!/\bkanban\b/i.test(t) || !/\b(manda|mandar|envia|enviar|passa|passar|joga|jogar|leva|levar|transforma|transformar|coloca|colocar|bota|botar)\b/i.test(t)) return undefined;
  if (!/\b(lista|listas|categoria|grupo)\b/i.test(t)) return undefined;
  const arv = await arvoreListas(true);
  const semKb = t.replace(/\bkanban\b.*$/i, ' ');
  const alvo = PL.acharAlvo(arv, semKb);
  if (!alvo.grupo) {
    if (alvo.candidatos?.length) return `Achei mais de uma lista com esse nome: ${alvo.candidatos.map(c => `<b>${_esc(PL.ondeTexto(c.grupo, c.secao))}</b>`).join(', ')}. Me diz o grupo também.`;
    return `Qual lista vai pro Kanban? As tuas: ${arv.map(g => `<b>${_esc(g.nome)}</b>`).join(', ')}.`;
  }
  const itens = PL.todosItens(arv, alvo).filter(x => !x.item.feito);
  const onde = PL.ondeTexto(alvo.grupo, alvo.secao);
  if (!itens.length) return `A lista <b>${_esc(onde)}</b> não tem nada pendente pra mandar pro Kanban.`;
  const mNome = t.match(/\bmodalidade\s+(?:chamada\s+|de\s+|do\s+|da\s+)?["“]?([^"”,.!?]{2,40})/i);
  const nome = (mNome ? mNome[1] : alvo.grupo.nome).trim();
  const K = await import('./kanban.js');
  let mods = [];
  try { mods = await K.lerModalidades(); } catch (e) { return `Não consegui abrir teu Kanban agora 😕 ${_esc(e.message || '')}`; }
  const existe = mods.find(m => K.mesmoNome(m.nome, nome));
  const lista = itens.slice(0, 12).map(x => `• ${_esc(x.item.texto)}`).join('<br>') + (itens.length > 12 ? `<br>… e mais ${itens.length - 12}` : '');
  cardConfirmarLista(`📌 Mandar ${itens.length === 1 ? '1 item' : itens.length + ' itens'} de <b>${_esc(onde)}</b> pro <u>A fazer</u> do Kanban, na modalidade <b>${_esc(existe ? existe.nome : nome)}</b>${existe ? '' : ' <small>🆕 nova</small>'}?<br><br>${lista}<br><br><small>Eles continuam na lista e viram cards. Pra outro nome, fala "...pro Kanban na modalidade X".</small>`, async () => {
    // (02/12, Élton) o item continua na lista; card igual já aberto não duplica
    const r = await K.enviarPraModalidade(nome, itens.map(x => x.item.texto));
    _arvore = null;
    if (!r.n) return `Já estava tudo no Kanban em <b>${_esc(r.mod.nome)}</b>. 📌`;
    return `Pronto! ${r.n === 1 ? '1 card foi' : r.n + ' cards foram'} pro Kanban em <b>${_esc(r.mod.nome)}</b>${r.repetidos ? ` (${r.repetidos} já ${r.repetidos === 1 ? 'estava' : 'estavam'} lá)` : ''}. 📌 Abre o card e me conta o que você vai fazer e como.`;
  }, _kanbanDepois, async () => addChoices('Quer ver?', [{ label: '📌 Abrir o Kanban', action: () => { _abrirKanbanTela(); return null; } }]));
  return null;
}

// "cria uma meta de concluir 5 tarefas da Altas Vendas por semana" → Constância
// das metas contando pelo Kanban (27/11)
const _NUM_EXT = { uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20 };
async function tentarMetaKanban(text) {
  const t = PKB.norm(PR.semPedido(text));
  if (!/\bmetas?\b/.test(t) || !/\btarefas?\b/.test(t)) return undefined;
  const m = t.match(/\b(\d{1,3}|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte)\s+tarefas?\b/);
  const per = /\bmes\b/.test(t) ? 'mes' : /\bsemana\b/.test(t) ? 'semana' : null;
  if (!m || !per) return undefined;
  const n = Number(m[1]) || _NUM_EXT[m[1]] || 0;
  if (!n) return undefined;
  const K = await import('./kanban.js');
  let mods = [];
  try { mods = await K.lerModalidades(); } catch (e) { return `Não consegui abrir teu Kanban agora 😕 ${_esc(e.message || '')}`; }
  const mod = PKB.modalidadeNaFrase(mods, text);
  const de = mod ? ` de <b>${_esc(mod.nome)}</b>` : ' (de todas as modalidades)';
  cardConfirmarLista(`🏁 Nova meta na Constância das metas: concluir <b>${n} ${n === 1 ? 'tarefa' : 'tarefas'}</b>${de} no Kanban por <b>${per === 'mes' ? 'mês' : 'semana'}</b>?<br><small>Conta cada tarefa que for pra Feito.</small>`, async () => {
    const { salvarObjetivo } = await import('./objetivos.js');
    await salvarObjetivo({ nome: `Tarefas concluídas · ${mod ? mod.nome : 'todas'}`, vezes: n, vezesDia: 1, periodo: per, origem: 'kanban', kanbanModId: mod?.id || null, atividadeId: null, atividadeNome: null });
    try { (await import('./objetivos-ui.js')).montarObjetivos(); } catch { /* tela fechada */ }
    return 'Meta criada. 🏁 Acompanha em Método Falcon › Constância das metas.';
  }, async () => {}, null);
  return null;
}

// ⭐ Afazeres do dia (Élton, 29/11): estrelinha nos cards; os com estrela de
// todas as modalidades aparecem juntos no primeiro botão do Kanban.
async function tentarKanbanDia(text) {
  const p = PKB.lerDia(PR.semPedido(semChamado(text)));
  if (!p) return undefined;
  const K = await import('./kanban.js');
  let mods, tarefas;
  try { [mods, tarefas] = await Promise.all([K.lerModalidades(), K.lerTarefas()]); }
  catch (e) { if (p.soSeAchar) return undefined; return `Não consegui abrir teu Kanban agora 😕 ${_esc(e.message || '')}`; }
  const nomeM = (id) => mods.find(m => m.id === id)?.nome || '';
  const abrir = [{ label: '⭐ Abrir os Afazeres do dia', action: () => { _abrirKanbanTela(K.DIA); return null; } }];
  if (p.acao === 'abrir') { _abrirKanbanTela(K.DIA); return 'Abrindo os <b>⭐ Afazeres do dia</b> 📌'; }
  if (p.acao === 'ver') {
    const dia = tarefas.filter(K.doDia);
    if (!dia.length) {
      addChoices('⭐ Teus Afazeres do dia estão vazios. Toca na ☆ de um card no Kanban, ou fala <em>"põe X nos afazeres do dia"</em>.', abrir);
      return null;
    }
    const linhas = K.COLUNAS.map(c => {
      const l = dia.filter(t => t.coluna === c.k).sort((a, b) => (a.ordem_dia || 0) - (b.ordem_dia || 0));
      return l.length ? `<b>${c.nome}</b> (${l.length})<br>` + l.map(t => `• ${_esc(t.titulo)} <small>(${_esc(nomeM(t.modalidade_id))})</small>`).join('<br>') : '';
    }).filter(Boolean);
    addChoices(`⭐ <b>Afazeres do dia</b><br>${linhas.join('<br>')}`, abrir);
    return null;
  }
  // por / tirar: acha nas tarefas (por: as que não estão em Feito primeiro)
  const ativas = tarefas.filter(t => t.coluna !== 'feito');
  const base = p.acao === 'tirar' ? tarefas.filter(t => t.estrela) : ativas;
  const achados = p.itens.map(x => ({ x, t: PKB.acharTarefa(base, x, p.soSeAchar) || (p.acao === 'por' ? PKB.acharTarefa(tarefas, x, true) : null) }));
  const ok = [...new Set(achados.filter(a => a.t).map(a => a.t))];
  const faltam = achados.filter(a => !a.t).map(a => a.x);
  if (!ok.length && p.soSeAchar) return undefined;   // pode ser a ⭐ das Prioridades das listas
  const onde = (t) => `<small>(${_esc(nomeM(t.modalidade_id))})</small>`;
  if (p.acao === 'tirar') {
    if (!ok.length) return `Não achei ${p.itens.map(x => `<b>${_esc(x)}</b>`).join(', ')} nos teus Afazeres do dia.`;
    cardConfirmarLista(`☆ Tirar dos Afazeres do dia (continua na modalidade dela):<br>${ok.map(t => `• ${_esc(t.titulo)} ${onde(t)}`).join('<br>')}${faltam.length ? `<br><small>Não achei: ${faltam.map(_esc).join(', ')}</small>` : ''}`, async () => {
      for (const t of ok) await K.marcarEstrela(t, false, tarefas);
      return ok.length === 1 ? 'Pronto, saiu dos Afazeres do dia. ☆' : `Pronto, ${ok.length} saíram dos Afazeres do dia. ☆`;
    }, _kanbanDepois);
    return null;
  }
  const marcar = ok.filter(t => !t.estrela);
  const ja = ok.filter(t => t.estrela);
  const criarNovas = (m) => {
    cardConfirmarLista(`⭐ Criar em <b>${_esc(m.nome)}</b> e pôr nos Afazeres do dia:<br>${faltam.map(x => `• ${_esc(x)}`).join('<br>')}`, async () => {
      const irmas = tarefas.filter(t => t.modalidade_id === m.id && t.coluna === 'afazer');
      for (const titulo of faltam) { const n = await K.criarTarefa({ modalidade_id: m.id, titulo, coluna: 'afazer', estrela: true }, irmas, tarefas.filter(K.doDia)); irmas.push(n); tarefas.push(n); }
      return `Pronto! ${faltam.length === 1 ? 'Tarefa criada' : `${faltam.length} tarefas criadas`} com ⭐ em ${_esc(m.nome)}.`;
    }, _kanbanDepois);
    return null;
  };
  const perguntarMod = () => {
    if (mods.length === 1) return criarNovas(mods[0]);
    addChoices(`${faltam.length === 1 ? `<b>${_esc(faltam[0])}</b> ainda não existe` : `${faltam.map(x => `<b>${_esc(x)}</b>`).join(', ')} ainda não existem`} no Kanban. Em qual modalidade eu crio?`,
      mods.slice(0, 10).map(m => ({ label: m.nome, action: () => criarNovas(m) })));
    return null;
  };
  if (!marcar.length) {
    if (faltam.length) return perguntarMod();
    return `${ja.length === 1 ? `<b>${_esc(ja[0].titulo)}</b> já está` : 'Essas já estão'} nos Afazeres do dia. ⭐`;
  }
  cardConfirmarLista(`⭐ Pôr nos Afazeres do dia:<br>${marcar.map(t => `• ${_esc(t.titulo)} ${onde(t)}`).join('<br>')}`, async () => {
    for (const t of marcar) await K.marcarEstrela(t, true, tarefas);
    if (faltam.length) setTimeout(perguntarMod, 400);
    return marcar.length === 1 ? `Pronto, <b>${_esc(marcar[0].titulo)}</b> está nos Afazeres do dia. ⭐` : `Pronto, ${marcar.length} tarefas nos Afazeres do dia. ⭐`;
  }, _kanbanDepois);
  return null;
}

async function tentarKanban(text) {
  const rdia = await tentarKanbanDia(text);
  if (rdia !== undefined) return rdia;
  const rmk = await tentarMetaKanban(text);
  if (rmk !== undefined) return rmk;
  const rl = await tentarListaProKanban(text);
  if (rl !== undefined) return rl;
  const rm = await tentarModalidade(text);
  if (rm !== undefined) return rm;
  const p = PKB.lerKanban(PR.semPedido(text));
  if (!p) return undefined;
  const K = await import('./kanban.js');
  let mods, tarefas;
  try { [mods, tarefas] = await Promise.all([K.lerModalidades(), K.lerTarefas()]); }
  catch (e) {
    if (p.porVerbo) return undefined;   // "terminei X" sem kanban: deixa pro resto do Pet
    console.warn('[pet-kanban]', e); return `Não consegui abrir teu Kanban agora 😕 ${_esc(e.message || '')}`;
  }
  // Modalidade: "kanban da casa" ou o nome dela solto na frase ("tarefas da faculdade")
  let mod = p.modalidade ? PKB.acharModalidade(mods, p.modalidade) : null;
  if (p.modalidade && !mod && !p.porVerbo) {
    return `Não achei a modalidade <b>${_esc(p.modalidade)}</b> no Kanban. As tuas: ${mods.map(m => `<b>${_esc(m.nome)}</b>`).join(', ')}.`;
  }
  if (!mod && ['ver', 'tempo'].includes(p.acao)) mod = PKB.modalidadeNaFrase(mods, text);
  const nomeM = (id) => mods.find(m => m.id === id)?.nome || '';
  const abrir = (m) => [{ label: '📌 Abrir o Kanban', action: () => { _abrirKanbanTela(m?.id); return null; } }];

  if (p.acao === 'abrir') { _abrirKanbanTela(mod?.id); return `Abrindo o Kanban${mod ? ` em <b>${_esc(mod.nome)}</b>` : ''} 📌`; }

  if (p.acao === 'ver') {
    const ms = mod ? [mod] : mods;
    const cols = p.coluna ? K.COLUNAS.filter(c => c.k === p.coluna) : K.COLUNAS.filter(c => c.k !== 'feito');
    const blocos = ms.map(m => {
      const linhas = cols.map(c => {
        let l = tarefas.filter(t => t.modalidade_id === m.id && t.coluna === c.k);
        if (c.k === 'feito') l = l.sort((a, b) => String(b.feito_em).localeCompare(String(a.feito_em))).slice(0, 10);
        else l = l.sort((a, b) => a.ordem - b.ordem);
        if (!l.length) return '';
        return `<b>${c.nome}</b> (${l.length})<br>` + l.slice(0, 15).map(t => `• ${_esc(t.titulo)} <small>${_esc(K.linhaCurta(t))}</small>`).join('<br>');
      }).filter(Boolean);
      return linhas.length ? (ms.length > 1 ? `<u>${_esc(m.nome)}</u><br>` : '') + linhas.join('<br>') : '';
    }).filter(Boolean);
    addChoices(blocos.length ? `📌 <b>${mod ? _esc(mod.nome) : 'Teu Kanban'}</b><br>${blocos.join('<br><br>')}`
      : `📌 Nada ${p.coluna ? `em ${K.nomeColuna(p.coluna)}` : 'pendente'}${mod ? ` em ${_esc(mod.nome)}` : ' no Kanban'}. Fala <em>"põe X no kanban da casa"</em> pra criar.`, abrir(mod));
    return null;
  }

  if (p.acao === 'tempo') {
    // Concluídas nesta semana (seg → hoje) com o tempo entre Fazendo e Feito
    const seg = new Date(); seg.setHours(0, 0, 0, 0); seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7));
    const feitas = tarefas.filter(t => t.coluna === 'feito' && t.feito_em && new Date(t.feito_em) >= seg && (!mod || t.modalidade_id === mod.id));
    if (!feitas.length) return `Nenhuma tarefa${mod ? ` de ${_esc(mod.nome)}` : ''} concluída essa semana ainda.`;
    const comTempo = feitas.filter(t => K.levou(t));
    const total = comTempo.reduce((s, t) => s + (new Date(t.feito_em) - new Date(t.fazendo_em)), 0);
    const lista = comTempo.slice(0, 12).map(t => `• ${_esc(t.titulo)}: ${_esc(K.levou(t))}${mod ? '' : ` <small>(${_esc(nomeM(t.modalidade_id))})</small>`}`).join('<br>');
    return `⏱️ Essa semana${mod ? ` em <b>${_esc(mod.nome)}</b>` : ''}: <b>${feitas.length}</b> ${feitas.length === 1 ? 'tarefa concluída' : 'tarefas concluídas'}`
      + (comTempo.length ? `, <b>${_esc(K.duracao(total))}</b> no total entre começar e concluir.<br>${lista}` : '.')
      + (feitas.length > comTempo.length ? `<br><small>${feitas.length - comTempo.length} foram direto pra Feito, sem passar por Fazendo (sem tempo contado).</small>` : '');
  }

  if (!p.itens.length) {
    if (p.porVerbo) return undefined;
    return p.acao === 'criar' ? 'O que eu ponho no Kanban? Ex.: <em>"põe comprar pão no kanban da casa"</em>.'
      : 'Qual tarefa? Ex.: <em>"move responder e-mails pra fazendo"</em>.';
  }

  if (p.acao === 'criar') {
    const col = p.coluna || 'afazer';
    const criarEm = (m) => {
      cardConfirmarLista(`📌 Pôr em <b>${_esc(m.nome)}</b>, na coluna <b>${K.nomeColuna(col)}</b>:<br>${p.itens.map(x => `• ${_esc(x)}`).join('<br>')}`, async () => {
        const irmas = tarefas.filter(t => t.modalidade_id === m.id && t.coluna === col);
        for (const titulo of p.itens) irmas.push(await K.criarTarefa({ modalidade_id: m.id, titulo, coluna: col }, irmas));
        return `Pronto! ${p.itens.length === 1 ? 'Tarefa criada' : `${p.itens.length} tarefas criadas`} em ${_esc(m.nome)}. 📌`;
      }, _kanbanDepois);
      return null;
    };
    if (mod) return criarEm(mod);
    if (mods.length === 1) return criarEm(mods[0]);
    addChoices(`Em qual modalidade eu ponho ${p.itens.length === 1 ? `<b>${_esc(p.itens[0])}</b>` : 'essas tarefas'}?`,
      mods.slice(0, 10).map(m => ({ label: m.nome, action: () => criarEm(m) })));
    return null;
  }

  // mover / apagar: acha as tarefas (na modalidade dita, ou em todas)
  const base = tarefas.filter(t => !mod || t.modalidade_id === mod.id);
  const ativas = base.filter(t => t.coluna !== 'feito');
  const achar = (x) => (p.acao === 'mover' && p.coluna !== 'afazer' ? PKB.acharTarefa(ativas, x, p.porVerbo) : null) || PKB.acharTarefa(base, x, p.porVerbo);
  const achados = p.itens.map(x => ({ x, t: achar(x) }));
  const ok = [...new Set(achados.filter(a => a.t).map(a => a.t))];
  if (!ok.length) {
    if (p.porVerbo) return undefined;   // não é tarefa do Kanban: deixa pro resto do Pet
    return `Não achei ${p.itens.map(x => `<b>${_esc(x)}</b>`).join(', ')} no teu Kanban. Me diz o nome da tarefa como está lá.`;
  }
  const faltam = achados.filter(a => !a.t).map(a => a.x);
  const aviso = faltam.length ? `<br><small>Não achei: ${faltam.map(_esc).join(', ')}</small>` : '';
  const onde = (t) => `<small>(${_esc(nomeM(t.modalidade_id))} · ${K.nomeColuna(t.coluna)})</small>`;

  if (p.acao === 'apagar') {
    cardConfirmarLista(`🗑️ Apagar do Kanban:<br>${ok.map(t => `• ${_esc(t.titulo)} ${onde(t)}`).join('<br>')}${aviso}`, async () => {
      for (const t of ok) await K.apagarTarefa(t.id);
      return ok.length === 1 ? 'Tarefa apagada. 🗑️' : `${ok.length} tarefas apagadas. 🗑️`;
    }, _kanbanDepois);
    return null;
  }

  if (!p.coluna) {
    return `Pra qual coluna eu passo ${ok.length === 1 ? `<b>${_esc(ok[0].titulo)}</b>` : 'essas tarefas'}? <em>A fazer</em>, <em>Fazendo</em> ou <em>Feito</em>.`;
  }
  const mover = ok.filter(t => t.coluna !== p.coluna);
  if (!mover.length) return `${ok.length === 1 ? `<b>${_esc(ok[0].titulo)}</b> já está` : 'Essas tarefas já estão'} em ${K.nomeColuna(p.coluna)}. 👍`;
  cardConfirmarLista(`📌 Mover pra <b>${K.nomeColuna(p.coluna)}</b>:<br>${mover.map(t => `• ${_esc(t.titulo)} ${onde(t)}`).join('<br>')}${aviso}`, async () => {
    for (const t of mover) {
      const irmas = tarefas.filter(x => x.modalidade_id === t.modalidade_id && x.coluna === p.coluna);
      const ordem = irmas.length ? Math.min(...irmas.map(x => x.ordem)) - 1 : 0;
      await K.moverTarefa(t, p.coluna, ordem);
    }
    const t0 = mover[0];
    const extra = p.coluna === 'feito' && mover.length === 1 && K.levou(t0) ? ` Levou ${_esc(K.levou(t0))}.` : '';
    return `Feito! ${mover.length === 1 ? `<b>${_esc(t0.titulo)}</b> foi pra ${K.nomeColuna(p.coluna)}` : `${mover.length} tarefas foram pra ${K.nomeColuna(p.coluna)}`}.${extra} 📌`;
  }, _kanbanDepois);
  return null;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8.19: AJUSTES PELO PET
// Perfil (nome, apelido, nascimento, WhatsApp), idioma, som das notificações,
// exportar dados e enviar sugestão. Leitores em pet-ajustes.js.
// Excluir conta, sair e biometria ficam SÓ na tela (segurança): o Pet abre os
// Ajustes e diz onde tocar.
// ═══════════════════════════════════════════════════════════════
const SO_NA_TELA = {
  excluir: 'Excluir a conta eu não faço por aqui, por segurança: só tu na tela. Abrindo os Ajustes 👉 lá embaixo, em <b>🚪 Conta › Excluir minha conta</b>.',
  sair: 'Sair da conta é só pela tela, por segurança. Abrindo a Home 👉 é o último botão lá embaixo, <b>↪ Sair da conta</b>.',
  biometria: 'A biometria precisa do teu toque no celular, então é pela tela. Abrindo os Ajustes 👉 em <b>Bloqueio biométrico</b>, é só ligar ou desligar a chave.',
};

async function tentarAjustes(text) {
  const a = PAJ.lerAjuste(semChamado(text));
  if (!a) return undefined;
  switch (a.tipo) {
    case 'so_tela':
      // Sair mora no fim da Home (Élton, 18/11); excluir e biometria nos Ajustes
      setTimeout(() => navigate(a.valor === 'sair' ? '/home' : '/ajustes'), 600);
      return SO_NA_TELA[a.valor];
    case 'sugestao': {
      if (!a.valor) return 'Manda! Escreve assim que eu envio: <em>"sugestão: o que tu quer melhorar no app"</em> 💡';
      cardConfirmarLista(`💬 Enviar sugestão:<br><em>${_esc(a.valor)}</em>`, async () => {
        const { submitFeedback } = await import('./feedback.js');
        await submitFeedback(a.valor);
        return '🦅 Enviado! Obrigado pela sugestão.';
      }, null);
      return null;
    }
    case 'exportar': {
      const pdf = a.valor === 'pdf';
      cardConfirmarLista(pdf ? '📄 Gerar o relatório em PDF com teus dados?' : '💾 Baixar uma cópia de todos os teus dados (arquivo .json)?', async () => {
        const m = await import('./exportar-dados.js');
        if (pdf) { await m.openPdfReport(); return 'Pronto, o relatório abriu numa nova aba. Se não abriu, libera os pop-ups pro app.'; }
        await m.downloadJson();
        return 'Pronto, o download começou. O arquivo fica na pasta de Downloads.';
      }, null);
      return null;
    }
    case 'silenciar': {
      const { getNotifMuted, setNotifMuted } = await import('./notificacoes.js');
      if (getNotifMuted() === a.valor) return a.valor ? 'As notificações já estão no silencioso 🔕' : 'O som das notificações já está ligado 🔔';
      setNotifMuted(a.valor);
      return a.valor ? '🔕 Pronto, notificações no silencioso. Elas continuam chegando, só sem som. Pra voltar, me pede "volta o som das notificações".'
        : '🔔 Pronto, som das notificações ligado de novo.';
    }
    case 'idioma': {
      const { setLang, getLang } = await import('./idioma.js');
      const nome = PAJ.NOME_IDIOMA[a.valor];
      if (getLang() === a.valor) return `O app já está em ${nome}.`;
      cardConfirmarLista(`🌐 Mudar o idioma do app pra <b>${nome}</b>?<br><small>Eu (o Pet) continuo conversando em português.</small>`, async () => {
        await setLang(a.valor);
        try { forceRender(); } catch { /* sem tela */ }
        return `✅ Idioma: ${nome}. Pra voltar, me pede "muda o idioma pra português".`;
      }, null);
      return null;
    }
    case 'nascimento':
      if (a.valor.semAno) return 'Me fala com o ano também, assim: <em>"nasci em 12/03/1990"</em>.';
      return _salvarPerfil({ birthDate: a.valor.data }, `🎂 Data de nascimento: <b>${a.valor.data.split('-').reverse().join('/')}</b>`);
    case 'whatsapp':
      return _salvarPerfil({ phone: a.valor }, `📱 WhatsApp: <b>${_esc(a.valor)}</b>`);
    case 'apelido':
      return _salvarPerfil({ preferredName: a.valor }, `🙋 Te chamar de <b>${_esc(a.valor)}</b>`, `Combinado, ${_esc(a.valor)}! 🦅`);
    case 'nome':
      return _salvarPerfil({ fullName: a.valor }, `👤 Nome completo: <b>${_esc(a.valor)}</b>`);
  }
  return undefined;
}

// Mesmo caminho do botão Salvar do Meu perfil (Ajustes): grava e registra o aceite LGPD
function _salvarPerfil(patch, resumo, okMsg = '✅ Perfil atualizado.') {
  cardConfirmarLista(resumo, async () => {
    await setProfile(patch);
    try { const { recordConsent } = await import('./lgpd-consentimentos.js'); await recordConsent('perfil_contato_v1', 1); } catch { /* aceite é extra */ }
    _redesenharTela();
    return okMsg;
  }, null);
  return null;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 9: HELPERS DE MENSAGEM
// ═══════════════════════════════════════════════════════════════
function addMessage(html, type) {
  const box = document.getElementById('pet-messages');
  if (!box) return;
  const div  = document.createElement('div');
  div.className = `pet-msg pet-msg-${type}`;
  const span = document.createElement('span');
  if (type === 'bot') {
    span.innerHTML = html;
  } else {
    span.textContent = html;
  }
  div.appendChild(span);
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function addChoices(label, choices) {
  const box = document.getElementById('pet-messages');
  if (!box) return;

  const div = document.createElement('div');
  div.className = 'pet-msg pet-msg-bot';

  const span = document.createElement('span');
  span.innerHTML = label;

  const choicesEl = document.createElement('div');
  choicesEl.className = 'pet-choices';

  choices.forEach(c => {
    const btn = document.createElement('button');
    btn.className = 'pet-choice-btn';
    btn.textContent = c.label;
    btn.addEventListener('click', () => {
      div.querySelectorAll('.pet-choice-btn').forEach(b => {
        b.disabled = true;
        b.classList.add('pet-choice-used');
      });
      btn.classList.add('pet-choice-selected');
      dispatchCommand(c.action || c.value);
    });
    choicesEl.appendChild(btn);
  });

  span.appendChild(choicesEl);
  div.appendChild(span);
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 10: MICROFONE — waveform visual + continuous recognition
// ═══════════════════════════════════════════════════════════════
let recognition  = null;
let waveAnimId   = null;
let accumulated  = '';   // trechos já fechados por instâncias anteriores
let trechoAtual  = '';   // o que a instância atual reconheceu até agora
let recording    = false;
let confirming   = false;
let voiceActive  = false;
let voiceTimer   = null;

async function startMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { addMessage(t('pet.error.mic.unsupported'), 'bot'); return; }
  if (recording) return;

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (isIOS) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(tk => tk.stop());
      await new Promise(r => setTimeout(r, 80));
    } catch (err) {
      const denied = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError';
      addMessage(denied ? t('pet.error.mic.blocked') : t('pet.error.mic.access'), 'bot');
      return;
    }
  }

  accumulated = '';   // fechado por instâncias ANTERIORES do reconhecedor
  trechoAtual = '';   // o que a instância atual reconheceu até agora
  recording   = true;
  confirming  = false;
  let abortCount = 0;

  function buildRecognition() {
    const r = new SR();
    r.lang           = getLang();
    // continuous=true: sem isto o reconhecedor PARA a cada pausa da fala e o
    // onend abaixo o reinicia — e cada reinício toca o bipe do sistema no meio
    // da frase, além de arriscar perder o trecho seguinte na troca. O laço de
    // reinício continua existindo como rede, mas agora é exceção e não regra.
    r.continuous     = true;
    r.interimResults = true;

    r.onresult = (e) => {
      // RECONSTRÓI a partir de e.results inteiro, em vez de ACRESCENTAR o
      // trecho novo. Com continuous=true a lista é reentregue a cada evento e
      // o mesmo pedaço voltava várias vezes — "domingo lazer descrição
      // aniversário" empilhado quatro vezes no campo. Reconstruir é
      // idempotente: chamar duas vezes com os mesmos dados dá o mesmo texto.
      // A junção vale DENTRO da lista também. A própria e.results chega com o
      // mesmo enunciado repetido em posições diferentes — concatenar tudo era
      // o que sobrava de duplicata depois de eu ter tratado só os reinícios.
      let final = '', parcial = '';
      for (let i = 0; i < e.results.length; i++) {
        if (e.results[i].isFinal) final = juntarFala(final, e.results[i][0].transcript);
        else parcial = e.results[i][0].transcript;   // o que ainda está sendo dito
      }
      trechoAtual = final;
      mostrarFalaAoVivo([juntarFala(accumulated, final), parcial].filter(Boolean).join(' '));
      voiceActive = true;
      clearTimeout(voiceTimer);
      voiceTimer = setTimeout(() => { voiceActive = false; }, 250);
    };

    r.onend = () => {
      if (confirming) {
        confirming  = false;
        recording   = false;
        recognition = null;
        const clean = formatTranscript(juntarFala(accumulated, trechoAtual).trim());
        accumulated = '';
        trechoAtual = '';
        const inp   = document.getElementById('pet-input');
        if (inp && clean) { inp.value = clean; requestAnimationFrame(() => { resizePetInput(inp); inp.focus(); }); }
        teardownMic();
        hideRecordingUI();
        setPetState('idle');
      } else if (recording) {
        // A instância morreu: o que ela reconheceu vira definitivo. A junção
        // olha a sobreposição em vez de emendar cego — o reconhecedor do
        // Android reentrega o enunciado INTEIRO a cada reinício, cada vez um
        // pouco mais completo, e emendar produzia a frase triplicada.
        accumulated = juntarFala(accumulated, trechoAtual);
        trechoAtual = '';
        try {
          // REAPROVEITA o mesmo reconhecedor em vez de criar outro. Entre o
          // fim de uma instância e o início da próxima existe um vão sem
          // captação, e as palavras ditas nele se perdem — é o que "come" o
          // que a pessoa fala logo depois de uma pausa. Criar objeto novo
          // reinicializa o áudio inteiro e alarga esse vão; reusar corta boa
          // parte dele.
          //
          // O vão não some de todo: é limite da plataforma, não do código.
          if (r === recognition) recognition.start();
          else { recognition = buildRecognition(); recognition.start(); }
        } catch (_) {
          // start() em objeto já iniciado lança — cai pro caminho antigo
          try { recognition = buildRecognition(); recognition.start(); return; } catch (_2) {}
          recording   = false;
          recognition = null;
          teardownMic();
          hideRecordingUI();
          setPetState('idle');
        }
      } else {
        recognition = null;
      }
    };

    r.onerror = (e) => {
      if (e.error === 'no-speech') return;
      if (e.error === 'aborted') {
        abortCount++;
        if (abortCount <= 3) return;
      }
      // Alguns Android não deixam o medidor de volume e o reconhecimento usarem
      // o microfone juntos: desliga o medidor (e lembra) e segue reconhecendo.
      if (e.error === 'audio-capture' && _medidor) {
        pararMedidor();
        try { localStorage.setItem('visao_pet_sem_medidor', '1'); } catch (_) {}
        try { recognition = buildRecognition(); recognition.start(); return; } catch (_) {}
      }
      if (e.error === 'audio-capture' || e.error === 'not-allowed') {
        addMessage(t('pet.error.mic.blocked'), 'bot');
      }
      recording   = false;
      recognition = null;
      accumulated = '';
      trechoAtual = '';
      teardownMic();
      hideRecordingUI();
      setPetState('idle');
    };

    return r;
  }

  recognition = buildRecognition();
  recognition.start();
  showRecordingUI();
  mostrarFalaAoVivo('');
  ligarMedidor();   // sem await: a onda já começa e passa a seguir a voz quando o medidor abrir
  drawWaveform();
  setPetState('thinking');
}

function stopMicConfirm() {
  if (!recording) return;
  confirming = true;
  if (recognition) {
    recognition.stop();
  } else {
    recording  = false;
    confirming = false;
    const clean = formatTranscript(accumulated.trim());
    accumulated = '';
    const inp   = document.getElementById('pet-input');
    if (inp && clean) { inp.value = clean; requestAnimationFrame(() => { resizePetInput(inp); inp.focus(); }); }
    teardownMic();
    hideRecordingUI();
    setPetState('idle');
  }
}

function stopMicCancel() {
  if (!recording) return;
  recording   = false;
  confirming  = false;
  if (recognition) { recognition.stop(); recognition = null; }
  accumulated = '';
  teardownMic();
  hideRecordingUI();
  setPetState('idle');
}

// Texto aparecendo enquanto a pessoa fala
function mostrarFalaAoVivo(texto) {
  const el = document.getElementById('pet-rec-live');
  if (!el) return;
  el.textContent = texto ? texto : '🎙️ Pode falar…';
  el.classList.toggle('vazio', !texto);
  el.scrollTop = el.scrollHeight;
}

// Medidor de volume de verdade (a onda segue a voz). Se o aparelho não deixar,
// a onda volta pro modo animado de antes.
let _medidor = null;   // { stream, ctx, analyser, buf }
async function ligarMedidor() {
  // No Android o medidor e o reconhecimento disputam o microfone: a onda anda,
  // mas o reconhecedor fica mudo (sem erro nenhum) e nada é transcrito. Lá a
  // onda fica no modo animado e o microfone é só do reconhecimento.
  if (/Android/i.test(navigator.userAgent)) return;
  try { if (localStorage.getItem('visao_pet_sem_medidor') === '1') return; } catch (_) {}
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !navigator.mediaDevices?.getUserMedia) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    if (!recording) { stream.getTracks().forEach(tk => tk.stop()); return; }
    const ctx = new AC();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    _medidor = { stream, ctx, analyser, buf: new Uint8Array(analyser.fftSize) };
  } catch (_) { _medidor = null; }
}
function pararMedidor() {
  if (!_medidor) return;
  try { _medidor.stream.getTracks().forEach(tk => tk.stop()); } catch (_) {}
  try { _medidor.ctx.close(); } catch (_) {}
  _medidor = null;
}
// Volume atual de 0 a 1 (null = sem medidor)
function volumeAgora() {
  if (!_medidor) return null;
  const { analyser, buf } = _medidor;
  analyser.getByteTimeDomainData(buf);
  let soma = 0;
  for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; soma += v * v; }
  return Math.min(1, Math.sqrt(soma / buf.length) * 4.5);
}

function teardownMic() {
  pararMedidor();
  cancelAnimationFrame(waveAnimId);
  voiceActive = false;
  clearTimeout(voiceTimer);
}

function showRecordingUI() {
  document.getElementById('pet-input-row').style.display     = 'none';
  document.getElementById('pet-recording-bar').style.display = 'flex';
  const live = document.getElementById('pet-rec-live');
  if (live) live.style.display = 'block';
}

function hideRecordingUI() {
  const live = document.getElementById('pet-rec-live');
  if (live) { live.style.display = 'none'; live.textContent = ''; }
  document.getElementById('pet-recording-bar').style.display = 'none';
  document.getElementById('pet-input-row').style.display     = 'flex';
}

function drawWaveform() {
  const canvas = document.getElementById('pet-waveform');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width  = canvas.offsetWidth  || 200;
  canvas.height = canvas.offsetHeight || 40;
  const W = canvas.width, H = canvas.height;
  const BAR = 3, GAP = 2, N = Math.floor(W / (BAR + GAP));

  const heights = new Float32Array(N).fill(0.08);
  const targets = new Float32Array(N).fill(0.08);
  let tick = 0;
  let wasActive = false;

  function frame() {
    waveAnimId = requestAnimationFrame(frame);
    tick++;
    // Com medidor: a onda anda da direita pra esquerda seguindo o volume real
    const vol = volumeAgora();
    if (vol != null) {
      if (tick % 2 === 0) {
        targets.copyWithin(0, 1);
        targets[N - 1] = 0.05 + vol * 0.9;
      }
      ctx.clearRect(0, 0, W, H);
      const totalW = N * (BAR + GAP) - GAP;
      let x = (W - totalW) / 2;
      for (let i = 0; i < N; i++) {
        heights[i] += (targets[i] - heights[i]) * 0.5;
        const bH = Math.max(3, heights[i] * H * 0.9);
        ctx.fillStyle = '#7c3aed';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, (H - bH) / 2, BAR, bH, 1.5);
        else ctx.rect(x, (H - bH) / 2, BAR, bH);
        ctx.fill();
        x += BAR + GAP;
      }
      return;
    }
    const active = voiceActive;
    if (wasActive && !active) {
      for (let i = 0; i < N; i++) targets[i] = 0.04 + Math.random() * 0.08;
    }
    wasActive = active;
    if (tick % (active ? 3 : 12) === 0) {
      const maxH = active ? 0.88 : 0.12;
      const minH = active ? 0.18 : 0.03;
      const start = Math.floor(Math.random() * N * 0.3);
      const len   = Math.floor(N * (active ? 0.4 : 0.15) + Math.random() * N * 0.4);
      for (let i = start; i < Math.min(start + len, N); i++) {
        targets[i] = minH + Math.random() * (maxH - minH);
      }
    }
    ctx.clearRect(0, 0, W, H);
    const totalW = N * (BAR + GAP) - GAP;
    let x = (W - totalW) / 2;
    const speed = active ? 0.35 : (wasActive ? 0.3 : 0.12);
    for (let i = 0; i < N; i++) {
      heights[i] += (targets[i] - heights[i]) * speed;
      const bH = Math.max(3, heights[i] * H * 0.9);
      const y  = (H - bH) / 2;
      ctx.fillStyle = '#7c3aed';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, BAR, bH, 1.5);
      else ctx.rect(x, y, BAR, bH);
      ctx.fill();
      x += BAR + GAP;
    }
  }
  frame();
}

// O reconhecedor de voz não pontua: devolve "falcon qual o meu próximo
// compromisso" cru. Antes tudo ganhava ponto final, até pergunta. Aqui:
//  • "Falcon"/"pet" chamando no começo ganha vírgula ("Falcon, qual...")
//  • frase que começa com palavra de pergunta termina em "?"
//  • saudação/agradecimento sozinho termina em "!"
//  • "título" e "descrição" ditados ganham vírgula antes (vira o formato do exemplo)
const INICIO_PERGUNTA = /^(qual|quais|quanto|quanta|quantos|quantas|quando|onde|como|quem|por ?que|pq|o que|que horas|ser[aá]|cad[eê]|pode|posso|consegue|voc[eê]|vc|d[aá] pra|tem como|[eé] poss[ií]vel|t[oô]|estou|eu (tenho|t[oô]|estou|dormi|bebi|fiz))(?=\s|$)/i;
const SO_SAUDACAO = /^(oi+|ol[aá]|opa|e a[ií]|eae|bom dia|boa tarde|boa noite|obrigad[oa]|valeu|vlw|tchau|at[eé] mais|show|top|massa|beleza)( (pet|falcon))?$/i;

function formatTranscript(raw) {
  if (!raw) return '';
  let t = raw.trim().replace(/\s+/g, ' ');
  // Vocativo: "falcon qual..." → "Falcon, qual..."
  const mVoc = t.match(/^((?:(?:ei|oi|ok|ô|olá|fala)\s+)?(?:falcon|pet))\s+(?![,.!?])(.+)$/i);
  let chamado = '';
  if (mVoc) { chamado = mVoc[1]; t = mVoc[2]; }
  t = t.replace(/\s+(t[ií]tulo|descri[çc][ãa]o)\b/gi, (m, rot, off, str) => /[,.;:]$/.test(str.slice(0, off)) ? m : `, ${rot}`);
  if (!/[.!?]$/.test(t)) {
    const semPonto = t.replace(/[,;:]+$/, '');
    t = SO_SAUDACAO.test(semPonto) ? semPonto + '!'
      : INICIO_PERGUNTA.test(semPonto) || /\b(n[ée]|n[ãa]o [ée]|certo)$/i.test(semPonto) ? semPonto + '?'
      : semPonto + '.';
  }
  if (chamado) t = `${chamado.charAt(0).toUpperCase() + chamado.slice(1)}, ${t.charAt(0).toLowerCase() + t.slice(1)}`;
  t = t.charAt(0).toUpperCase() + t.slice(1);
  t = t.replace(/([.!?]\s+)([a-zà-ú])/g, (_, p, l) => p + l.toUpperCase());
  return t.replace(/\bfalcon\b/g, 'Falcon');
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 11: ANIMAÇÃO DO OLHO — pisca no estado idle
// ═══════════════════════════════════════════════════════════════
function scheduleBlink() {
  const delay = 3000 + Math.random() * 2000;
  setTimeout(() => {
    piscar();
    scheduleBlink();
  }, delay);
}
