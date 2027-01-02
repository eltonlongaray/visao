// ─── ÍNDICE ──────────────────────────────────────────────────
// 🏰 CASTELO: os dados. Cada pessoa tem um; o Élton acompanha todos e o mentor de um grupo, só o grupo dele.
//   BLOCO 1: ler as partes de uma etapa (modelo, o que fazer, material)
//   BLOCO 2: o meu castelo        BLOCO 3: dúvidas e respostas
//   BLOCO 4: quem acompanha (lista e grupos)
// SQL e regras de acesso: sql/castelos.sql · tela: js/castelo-ui.js
// ─────────────────────────────────────────────────────────────
import { supabase } from './config-supabase.js';
import { auth } from './autenticacao.js';

const _ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
export const meuId = () => auth.currentUser?.uid || null;

// === BLOCO 1: PARTES DE UMA ETAPA ===
// "Rótulo: conteúdo" por linha. Volta [[rótulo, conteúdo]]; linha sem dois-pontos fica sem rótulo.
export const linhasModelo = e => String(e.modelo || '').split('\n').map(l => l.trim()).filter(Boolean)
  .map(l => { const i = l.indexOf(':'); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : ['', l]; });
// O que o mapa diz em cada campo do modelo: { rótulo: texto }
export const guiaDe = e => Object.fromEntries(linhasModelo({ modelo: e.guia }).filter(([r, v]) => r && v));
export const juntarModelo = linhas => linhas.map(([r, v]) => { const t = String(v || '').replace(/\s*\n\s*/g, ' ').trim(); return r ? `${r}:${t ? ' ' + t : ''}` : t; }).filter(Boolean).join('\n');
// O material de apoio vem depois da linha "Material de apoio:"; "> Assunto" abre um bloco
export function partesEtapa(e) {
  const [fazer, ...resto] = String(e.completo || '').split(/^[ \t]*material de apoio[ \t]*:[ \t]*$/im), blocos = [];
  for (const l of resto.join('\n').split('\n').map(x => x.trim()).filter(Boolean)) {
    const t = l.match(/^>\s*(.+)$/);
    if (t) blocos.push({ titulo: t[1], texto: '' });
    else { if (!blocos.length) blocos.push({ titulo: '', texto: '' }); blocos[blocos.length - 1].texto += l + '\n'; }
  }
  return { fazer: fazer.trim(), blocos };
}

// === BLOCO 2: O MEU CASTELO ===
const CAMPOS = 'dono, nome, negocio, etapas, mapa_id, grupo, mudado_em';
export const lerCastelo = async dono => _ok(await supabase.from('castelos').select(CAMPOS).eq('dono', dono).maybeSingle());
export const salvarCastelo = async d => _ok(await supabase.from('castelos').update({ ...d, mudado_em: new Date().toISOString() }).eq('dono', meuId()).select('dono').single());
// Aceita o link inteiro do mapa ou só o código. Volta 'ok', 'nao_pago', 'nao_achei' ou 'outra_conta'
export const codigoDoMapa = t => { const s = String(t || '').trim(), m = s.match(/[?&]c=([\w-]+)/); return m ? m[1] : /^[\w-]+$/.test(s) ? s : ''; };
export const puxarMapa = async codigo => _ok(await supabase.rpc('castelo_puxar_mapa', { p_codigo: codigo }));
export const quemVe = async () => _ok(await supabase.rpc('castelo_quem_ve'));

// === BLOCO 3: DÚVIDAS E RESPOSTAS ===
const REC = 'id, etapa, do_mentor, texto, criado_em, lido_em';
export const lerRecados = async dono => _ok(await supabase.from('castelo_recados').select(REC).eq('dono', dono).order('criado_em'));
export const mandarRecado = async (dono, etapa, texto, do_mentor) => _ok(await supabase.from('castelo_recados').insert({ dono, etapa, texto, do_mentor }).select(REC).single());
export const marcarLidos = async dono => _ok(await supabase.rpc('castelo_li', { p_dono: dono }));
const _conta = async q => { const { count, error } = await q; return error ? 0 : count || 0; };
const _novas = doMentor => supabase.from('castelo_recados').select('id', { count: 'exact', head: true }).is('lido_em', null).eq('do_mentor', doMentor);
export const respostasNovas = () => _conta(_novas(true).eq('dono', meuId()));
export const duvidasNovas = () => _conta(_novas(false).neq('dono', meuId()));

// === BLOCO 4: QUEM ACOMPANHA ===
export const lerLista = async () => _ok(await supabase.rpc('castelo_lista')) || [];
export const lerGrupos = async () => _ok(await supabase.from('castelo_grupos').select('id, nome, mentor').order('nome')) || [];
export const salvarGrupo = async (id, d) => id
  ? _ok(await supabase.from('castelo_grupos').update(d).eq('id', id).select('id').single())
  : _ok(await supabase.from('castelo_grupos').insert(d).select('id').single());
export const apagarGrupo = async id => _ok(await supabase.from('castelo_grupos').delete().eq('id', id));
export const porNoGrupo = async (dono, grupo) => _ok(await supabase.rpc('castelo_por_grupo', { p_dono: dono, p_grupo: grupo || null }));
