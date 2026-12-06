// ═══════════════════════════════════════════════════════════════
// FALCON · Promoção configurável da Agenda (Élton, 28/11/2026)
// agenda_config.promo = { nome: 'Black Friday', ate: 'AAAA-MM-DD', precos: { <id>: 197 } }
// • Até a data (inclusive), o serviço com preço na promoção sai por esse preço.
// • Passou da data → preço normal do serviço (o que está no cadastro).
// • Estender (Black December) = trocar só a data. Vale pra qualquer profissional.
// Agenda pública, triagem e mensagens prontas leem daqui (nada fixo no código).
// ═══════════════════════════════════════════════════════════════

// === BLOCO 1: DATAS ===
const pad = n => String(n).padStart(2, '0');
const isoLocal = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// 'AAAA-MM-DD' → 'DD/MM'
export const dataCurta = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}/${m[2]}` : ''; };

// === BLOCO 2: PROMOÇÃO ATIVA ===
// Promoção vale até o fim do dia `ate` (horário do aparelho)
export function promoAtiva(cfg, hoje = new Date()) {
  const p = cfg?.promo;
  if (!p?.ate || !p.precos || !Object.keys(p.precos).length) return null;
  return isoLocal(hoje) <= p.ate ? p : null;
}
// É o último dia da promoção?
export const ultimoDiaPromo = (cfg, hoje = new Date()) => { const p = promoAtiva(cfg, hoje); return !!p && isoLocal(hoje) === p.ate; };
// Preço do serviço na promoção (se ela estiver valendo pra ele), senão null
export function precoPromo(cfg, serv) {
  const p = promoAtiva(cfg); const v = p?.precos?.[serv?.id];
  return v == null || v === '' || isNaN(Number(v)) ? null : Number(v);
}
// Preço que vale HOJE: promoção (se valendo) ou o normal do cadastro
export const precoAtual = (cfg, serv) => precoPromo(cfg, serv) ?? (serv?.preco ?? null);
// Lista de serviços com o preço que vale HOJE (Financeiro e seletores: nunca sugerir o preço de depois durante a promoção)
export const servicosHoje = cfg => (cfg?.servicos || []).map(s => (precoPromo(cfg, s) != null ? { ...s, preco: precoPromo(cfg, s), precoNormal: s.preco } : s));
// Primeiro serviço que está na promoção (o "da campanha")
export const servicoDaPromo = cfg => (cfg?.servicos || []).find(s => precoPromo(cfg, s) != null) || null;
