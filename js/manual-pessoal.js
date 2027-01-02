// ─── ÍNDICE ──────────────────────────────────────────────────
// 👤 O QUE ESTA PESSOA USA: último capítulo do 📖 Manual (Élton, 29/12/2026).
// O manual é igual pra todos; só este resumo muda. Sai na hora do que está ligado na conta aberta.
// Só LÊ (nada de lerFontes/lerModalidades/getAgendaConfig: elas criam registro na primeira vez).
// Sem valor em dinheiro, saúde nem cliente: o resumo diz O QUE usa, não o que tem dentro.
//   BLOCO 1 — O QUE LER (um item por parte do app)
//   BLOCO 2 — MONTAR O RESUMO
// ─────────────────────────────────────────────────────────────
import { supabase } from './config-supabase.js';
import { auth } from './autenticacao.js';

// === BLOCO 1: O QUE LER ===
const _nomes = l => { const a = [...new Set(l.map(x => String(x || '').trim()).filter(Boolean))], m = a.slice(0, 12); return m.join(', ') + (a.length > m.length ? ` e mais ${a.length - m.length}` : ''); };
const _hm = v => String(v || '').slice(0, 5);
async function _ler(q) { const { data, error } = await q; if (error) throw new Error(error.message); return data; }

// Cada parte devolve o texto do que usa, ou '' se ainda não usa. cap = capítulo do manual (começo do título)
const PARTES = [
  { nome: 'Rotina', cap: 'Ritual', ler: async ({ perfil }) => {
    const p = await perfil, cats = await _ler(supabase.from('categories').select('name').order('ord'));
    return [p.default_wake_time && `acorda às ${_hm(p.default_wake_time)}`, p.default_sleep_time && `dorme às ${_hm(p.default_sleep_time)}`, cats.length && `atividades: ${_nomes(cats.map(c => c.name))}`].filter(Boolean).join('; ');
  } },
  { nome: 'Kanban', cap: 'Kanban', ler: async ({ uid }) => _nomes((await _ler(supabase.from('kanban_modalidades').select('nome').eq('owner_id', uid).order('ordem'))).map(m => m.nome)) },
  { nome: 'Preparo Físico', cap: 'Preparo Físico', ler: async ({ perfil }) => {
    const x = (await perfil).extra || {};
    return [x.perfilTreino && 'perfil de treino preenchido', Object.values(x.fichaTreino || {}).some(d => d?.musculos?.length) && 'ficha de treino da semana montada'].filter(Boolean).join('; ');
  } },
  { nome: 'Desafios', cap: 'Desafios', ler: async ({ uid }) => {
    const ids = (await _ler(supabase.from('desafio_participantes').select('desafio_id').eq('user_id', uid))).map(x => x.desafio_id);
    if (!ids.length) return '';
    const { encerrado } = await import('./desafios-moldes.js');
    const h = new Date(), hoje = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
    const l = (await _ler(supabase.from('desafios').select('*').in('id', ids))).filter(d => !encerrado(d, hoje));
    return l.length ? `participa agora de ${_nomes(l.map(d => d.titulo))}` : 'já participou, nenhum aberto agora';
  } },
  { nome: 'Raio-X', cap: 'Controle financeiro', ler: async ({ raiox }) => {
    const d = await raiox, tem = k => (d[k] || []).some(x => String(x.nome || '').trim() || x.valor);
    const falta = [['rendas', 'rendas'], ['fixos', 'contas fixas'], ['variaveis', 'gastos variáveis']].filter(([k]) => !tem(k)).map(([, n]) => n);
    if (falta.length === 3) return '';
    const { usaApp } = await import('./raio-x.js');
    return [falta.length ? `preenchido em parte, falta ${falta.join(' e ')}` : 'preenchido', usaApp(d) && 'trabalha com aplicativo'].filter(Boolean).join('; ');
  } },
  { nome: 'Cofrinhos com meta', cap: 'Cofrinhos', ler: async ({ raiox }) => _nomes(Object.keys((await raiox).planos_cofre || {})) },
  { nome: 'Mercado Pago', cap: 'Controle financeiro', ler: async () => (await _ler(supabase.rpc('minha_mp_conta')))?.connected ? 'conectado, o que passa por ele entra sozinho' : '' },
  { nome: 'Negócios', cap: 'Negócios', ler: async ({ uid }) => {
    const { estiloDe } = await import('./renda.js');
    const l = (await _ler(supabase.from('renda_fontes').select('*').eq('owner_id', uid).order('ordem'))).filter(f => f.tipo !== 'grupo');
    return _nomes(l.map(f => { const e = estiloDe(f)?.nome; return e && e !== f.nome ? `${f.nome} (${e})` : f.nome; }));
  } },
  { nome: 'Meu castelo', cap: 'Meu castelo', ler: async ({ uid }) => {
    const c = await _ler(supabase.from('castelos').select('etapas').eq('dono', uid).maybeSingle());
    return c ? `${c.etapas.filter(e => e.pronta).length} de ${c.etapas.length} etapas prontas` : '';
  } },
  { nome: 'Agenda Online', cap: 'Agenda Online', ler: async ({ uid }) => (await _ler(supabase.from('agenda_config').select('ativo').eq('user_id', uid).maybeSingle()))?.ativo ? 'link ligado, cliente marca sozinho' : '' },
  { nome: 'Rifa', cap: 'Rifa', ler: async ({ uid }) => _nomes((await _ler(supabase.from('rifas').select('titulo').eq('owner_id', uid))).map(r => r.titulo)) },
];

// === BLOCO 2: MONTAR O RESUMO ===
// { usa: [{ nome, cap, texto }], naoUsa: [{ nome, cap }], falhou: [nome] } · null = sem conta aberta
export async function resumoPessoal() {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const perfil = _ler(supabase.from('profiles').select('default_wake_time,default_sleep_time,extra').maybeSingle()).then(d => d || {});
  const raiox = _ler(supabase.from('fin_raiox').select('dados').eq('user_id', uid).maybeSingle()).then(d => d?.dados || {});
  perfil.catch(() => {}); raiox.catch(() => {});
  const r = { usa: [], naoUsa: [], falhou: [] };
  const lidos = await Promise.allSettled(PARTES.map(p => p.ler({ uid, perfil, raiox })));
  lidos.forEach((x, i) => {
    const { nome, cap } = PARTES[i];
    if (x.status === 'rejected') { console.warn('[manual] resumo', nome, x.reason?.message); r.falhou.push(nome); }
    else if (x.value) r.usa.push({ nome, cap, texto: x.value });
    else r.naoUsa.push({ nome, cap });
  });
  return r;
}
