// planilha-compartilhar.js — manda a planilha pro WhatsApp (ou outro app) pelo menu de compartilhar.
// (27/11) O Chrome do Android NÃO deixa compartilhar .xlsx (só imagem, pdf, csv, txt…): tenta .xlsx,
//         depois .csv (abre no Excel/Planilhas e o WhatsApp aceita), depois baixa e avisa.
// (02/12) DUAS ETAPAS: o celular só abre o menu de compartilhar se for logo depois de um toque. Montar a
//         planilha (e baixar o SheetJS na 1ª vez) demorava mais que isso → "erro" pra Larissa. Agora a
//         planilha fica PRONTA primeiro e aparece o botão "📤 Enviar planilha": o toque nele abre o menu na hora.
//         Usado pela Mentoria (pesquisa/seleção) e pela Triagem (Campanhas).
import { showToast } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';

// === BLOCO 1: SheetJS (vem do cdnjs só quando precisa) ===
let _carregando = null;
export function carregarXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  _carregando ||= new Promise((ok, erro) => { const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload = () => ok(window.XLSX);
    s.onerror = () => { _carregando = null; erro(new Error('Sem internet pra montar a planilha')); };
    document.head.appendChild(s); });
  return _carregando;
}
// Chame quando a tela com o botão abrir: no toque, a planilha já sai rápido
export function preCarregarXLSX() { carregarXLSX().catch(() => {}); }

// === BLOCO 2: MONTA OS ARQUIVOS (.xlsx e .csv) ===
function _arquivos(X, ws, aba, base) {
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, aba);
  const tipo = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const blob = new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })], { type: tipo });
  const xlsx = new File([blob], `${base}.xlsx`, { type: tipo });
  // CSV com ";" e BOM: o Excel em português abre com as colunas certas e os acentos certos
  const csv = new File(['﻿' + X.utils.sheet_to_csv(ws, { FS: ';' })], `${base}.csv`, { type: 'text/csv' });
  return { blob, xlsx, csv };
}
const _pode = f => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };

function _baixar(blob, nome) {
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
  showToast('📗 Planilha baixada. No WhatsApp, anexe em 📎 Documento.', 'success');
}

// === BLOCO 3: COMPARTILHAR (2ª etapa: o toque em "Enviar" abre o menu na hora) ===
// X = SheetJS, ws = a aba, aba = nome da aba, base = nome do arquivo sem extensão
export async function compartilharPlanilha(X, ws, aba, base) {
  const { blob, xlsx, csv } = _arquivos(X, ws, aba, base);
  const arq = _pode(xlsx) ? xlsx : _pode(csv) ? csv : null;
  if (!arq) { _baixar(blob, xlsx.name); return; }          // computador sem menu de compartilhar

  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal"><div class="modal-title">📗 Planilha pronta</div>
    <div class="fi-secao-sub">Toque em <b>Enviar planilha</b> e escolha o WhatsApp (ou outro app).</div>
    <div class="modal-actions" style="flex-direction:column;gap:8px">
      <button class="btn-primary" data-enviar type="button">📤 Enviar planilha</button>
      <button class="btn-secondary" data-baixar type="button">⬇️ Baixar no celular</button>
      <button class="btn-secondary" data-x type="button">Fechar</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  ov.addEventListener('click', e => { if (e.target === ov) history.back(); });
  ov.querySelector('[data-x]').onclick = () => history.back();
  ov.querySelector('[data-baixar]').onclick = () => { _baixar(blob, xlsx.name); history.back(); };
  ov.querySelector('[data-enviar]').onclick = () => {
    // sem await ANTES do share: o toque precisa chegar "fresco" no navigator.share
    navigator.share({ files: [arq], title: base })
      .then(() => history.back())
      .catch(e => {
        if (e?.name === 'AbortError') return;               // fechou o menu sem escolher: não é erro
        // .xlsx recusado na hora (alguns Android): tenta o .csv no próximo toque
        if (arq === xlsx && _pode(csv)) {
          showToast('Toque em Enviar de novo: vai em formato de planilha simples (.csv).', 'info');
          ov.querySelector('[data-enviar]').onclick = () => navigator.share({ files: [csv], title: base })
            .then(() => history.back()).catch(e2 => { if (e2?.name !== 'AbortError') showToast(`Não deu pra enviar (${e2?.name || 'erro'}). Use "Baixar no celular".`, 'error'); });
          return;
        }
        showToast(`Não deu pra enviar (${e?.name || 'erro'}). Use "Baixar no celular".`, 'error');
      });
  };
  return fechar;
}
