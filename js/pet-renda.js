// ─── ÍNDICE ──────────────────────────────────────────────────
// Pet × FONTES DE RENDA (Ferramentas › 💸 Fontes de renda, 26/11).
// Entende: "abre as fontes de renda", "quais minhas fontes de renda",
// "cria a fonte de renda Altas Vendas", "cria o card Mentoria dentro da Realeza",
// "adiciona a cliente Alê na Agência de marketing", "quais os clientes da Altas Vendas",
// "move a Agência de marketing pra dentro do Altas Vendas", "bota X embaixo do Y" (11/12).
// Só INTERPRETA (sem banco, sem DOM). Quem grava é o assistente-ia.js (BLOCO 8.21),
// sempre depois do card de confirmação.
// ─────────────────────────────────────────────────────────────
// Igual ao norm de renda.js (aqui sem importar o banco)
export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

// (02/12) Fontes de renda virou Negócios: entende os dois jeitos
const FONTE = /\bfontes?\s+de\s+renda\b|\b(?:os|meus|minhas|teus|tuas|seus|nossos)\s+negocios\b|^negocios$/;
const limpa = (s) => String(s || '').replace(/^\s*(?:chamad[oa]\s+|com\s+o\s+nome\s+(?:de\s+)?|de\s+nome\s+)/i, '')
  .replace(/^["“']|["”'.!?]+$/g, '').trim();

function tipoDaFrase(t) {
  if (/\b(com divis\w*|com (outros )?cards dentro|que abre outros|grupo|pasta)\b/.test(t)) return 'grupo';
  if (/\bde mentoria\b|\btipo mentoria\b/.test(t)) return 'mentoria';
  if (/\bde atendimentos?\b|\btipo atendimentos?\b|\bda agenda\b/.test(t)) return 'atendimentos';
  if (/\bde clientes?\b|\bcom clientes?\b|\btipo clientes?\b/.test(t)) return 'clientes';
  return null;
}

export function lerRenda(texto) {
  const orig = String(texto || '').trim();
  const t = norm(orig);
  if (!t || /\bkanban\b/.test(t)) return null;

  // Ver/abrir
  if (FONTE.test(t) && /\b(abr\w*|mostr\w*|ver|entra\w*|ir pra|vai pra)\b/.test(t) && !/\b(cri\w*|adicion\w*|nov[oa])\b/.test(t)) return { acao: 'abrir' };
  if (FONTE.test(t) && /\b(quais|quantas|lista\w*|que)\b/.test(t) && !/\b(cri\w*|adicion\w*)\b/.test(t)) return { acao: 'listar' };

  // (11/12) Estilo do negócio: "o estilo da Altas Vendas é mentoria", "muda o estilo dos Perfumes pra loja"
  const ES = { mentoria: 'mentoria', loja: 'loja', 'loja fisica': 'loja', 'e commerce': 'loja', ecommerce: 'loja', agencia: 'agencia', atendimentos: 'atendimentos', atendimento: 'atendimentos', servico: 'servico', 'prestacao de servico': 'servico' };
  const est = t.match(/\bestilo\s+d[aoe]s?\s+(?:card\s+|negocio\s+)?(.+?)\s+(?:e|eh|pra|para|vira|como|de)\s+(?:uma?\s+|o\s+|a\s+)?(mentoria|loja fisica|loja|e commerce|ecommerce|agencia|atendimentos?|prestacao de servico|servico)\s*$/);
  if (est) { const i = t.indexOf(est[1]); return { acao: 'estilo', alvo: limpa(orig.slice(i, i + est[1].length)), estilo: ES[est[2]] }; }
  // Estoque: "abre o estoque dos perfumes"; "adiciona o perfume Malbec no estoque custo 22 venda 47, 3 unidades"
  const add = t.match(/\b(?:adicion\w*|coloc\w*|bot\w*|p[oõ]e|cadastr\w*)\s+(?:o\s+|a\s+|um\s+|uma\s+)?(?:produto\s+)?(.+?)\s+no\s+estoque\b(.*)$/);
  if (add) {
    const i = t.indexOf(add[1]), resto = add[2];
    const n = (re) => { const m = resto.match(re); return m ? m[1].replace(',', '.') : null; };
    const dono = resto.match(/^\s+d[aoe]s?\s+(.+?)(?=\s+(?:custo|custa|compr|venda|vend|preco|por|\d)|,|$)/);
    return { acao: 'estoque_add', nome: limpa(orig.slice(i, i + add[1].length)), alvo: dono ? limpa(dono[1]) : null,
      custo: n(/\b(?:custo|custa|comprei por|paguei)\s+(?:de\s+)?(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/), preco: n(/\b(?:venda|vendo por|vende por|preco)\s+(?:de\s+)?(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/),
      qtd: n(/\b(\d+)\s+(?:unidades?|pecas?|frascos?|itens?)\b/) };
  }
  // Venda: "vendi 1 perfume Malbec por 47 pra Maria" (abre a Nova venda já preenchida pra conferir)
  const vd = t.match(/^(?:eu\s+)?vendi\s+(?:(\d+)\s+|um\s+|uma\s+|o\s+|a\s+)?(.+?)(?:\s+(?:por|a)\s+(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)(?:\s*reais)?)?(?:\s+(?:pra|para|pro|a|ao)\s+(?:o\s+|a\s+)?(.+?))?\s*$/);
  if (vd) {
    const sl = (x) => { if (!x) return null; const i = t.lastIndexOf(x); return limpa(i >= 0 && t.length === orig.length ? orig.slice(i, i + x.length) : x); };
    return { acao: 'venda', qtd: vd[1] ? Number(vd[1]) : 1, produto: sl(vd[2]), valor: vd[3] ? Number(vd[3].replace(',', '.')) : null, cliente: sl(vd[4]) };
  }
  const veEst = t.match(/\b(?:abr\w*|mostr\w*|ver|quanto\w*|como\s+(?:ta|esta))\b.*?\bestoque\b(?:\s+d[aoe]s?\s+(.+?))?\s*$/);
  if (veEst) { const a = veEst[1]; const i = a ? t.lastIndexOf(a) : -1; return { acao: 'estoque', alvo: a ? limpa(orig.slice(i, i + a.length)) : null }; }

  // (11/12) Campanhas: "abre as campanhas" (todas) ou "abre as campanhas da Venda de Perfumes" (do negócio)
  const cp = orig.match(/\b(?:abr\w*|mostr\w*|ver|entra\w*|ir pra|vai pra|quais)\b.*?\bcampanhas?\b(?:\s+(?:d[aoe]s?|na|no)\s+(.+?))?\s*[.!?]*$/i);
  if (cp && !/\b(cri\w*|nov[oa])\b/.test(t)) return { acao: 'campanhas', alvo: cp[1] && !/^tod[ao]s/i.test(cp[1]) ? limpa(cp[1]) : null };

  // Clientes de um card: "quais os clientes da Altas Vendas"
  const vc = orig.match(/\b(?:quais|quem s[aã]o|mostra|ver|lista)\b.*?\bclientes?\s+(?:d[aoe]s?|na|no)\s+(.+?)\s*\??$/i);
  if (vc) return { acao: 'ver_clientes', alvo: limpa(vc[1]) };

  // (11/12) Mover card: "move a Agência de marketing pra dentro do Altas Vendas",
  // "tira o card Agência de dentro da Realeza" (vai pro topo), "passa X pra fora"
  const fora = orig.match(/\b(?:tira[r]?|remove[r]?)\s+(?:o\s+|a\s+)?(?:card\s+|neg[oó]cio\s+)?(.+?)\s+de\s+dentro\s+d[aoe]s?\s+(.+?)\s*[.!]?$/i);
  const fracoMv = !/\b(card|negocio)\b/.test(t);   // sem a palavra card: só age se achar o card
  if (fora) return { acao: 'mover', nome: limpa(fora[1]), destino: null, de: limpa(fora[2]), fraco: fracoMv };
  // "bota a Agência embaixo do Altas Vendas" / "logo abaixo" / "depois do" = mesmo nível, logo abaixo dele
  const ab = orig.match(/\b(?:move[r]?|mova|muda[r]?|passa[r]?|leva[r]?|coloca[r]?|bota[r]?|p[oõ]e)\s+(?:o\s+|a\s+)?(?:card\s+|neg[oó]cio\s+)?(.+?)\s+(?:(?:pra|para)\s+)?(?:logo\s+)?(?:em\s?baixo|abaixo|depois)\s+d[aoe]s?\s+(?:card\s+)?(.+?)\s*[.!]?$/i);
  if (ab) return { acao: 'mover', nome: limpa(ab[1]), abaixoDe: limpa(ab[2]), fraco: fracoMv };
  const mv = orig.match(/\b(?:move[r]?|mova|muda[r]?|passa[r]?|leva[r]?|transfere|transferir|coloca[r]?|bota[r]?|p[oõ]e)\s+(?:o\s+|a\s+)?(?:card\s+|neg[oó]cio\s+)?(.+?)\s+(?:(?:pra|para)\s+(?:dentro\s+d[aoe]s?\s+|(?:em\s?)?baixo\s+d[aoe]s?\s+|o\s+|a\s+)?|(?:dentro|(?:em\s?)baixo)\s+d[aoe]s?\s+)(.+?)\s*[.!]?$/i);
  // só com sinal claro de card (senão "muda o horário da academia para 18h" virava mover)
  if (mv && (/^\s*(?:\S+\s+){0,2}(mov|transf)/i.test(orig) || /\b(dentro|embaixo|em baixo|card|negocio)\b/.test(t) || /\b(pra|para) fora$/.test(t))) {
    const dest = limpa(mv[2]);
    return { acao: 'mover', nome: limpa(mv[1]), destino: /^(fora|o topo|topo|negocios|os negocios)$/.test(norm(dest)) ? null : dest, fraco: fracoMv };
  }

  // Criar fonte/card
  const cf = orig.match(/\b(?:cri[ae]r?|adiciona[r]?|faz(?:er)?|monta[r]?|bota[r]?|coloca[r]?)\s+(?:uma?\s+|o\s+|a\s+)?(?:nov[oa]\s+)?(?:fontes?\s+de\s+renda|neg[oó]cio|card)\s+(?:nov[oa]\s+)?(.+)$/i);
  if (cf) {
    let resto = cf[1], dentro = null;
    const d = resto.match(/\s+(?:dentro\s+(?:d[aoe]s?\s+|de\s+)?|em\s+|n[ao]\s+)(?:card\s+|fonte\s+(?:de\s+renda\s+)?)?(.+)$/i);
    if (d) { dentro = limpa(d[1].replace(/\s+(?:de|com|tipo)\s+(?:clientes?|mentoria|atendimentos?|agenda|divis\w*).*$/i, '')); resto = resto.slice(0, d.index); }
    const nome = limpa(resto.replace(/\s+(?:de|com|tipo)\s+(?:clientes?|mentoria|atendimentos?|agenda|divis\w*|outros cards dentro).*$/i, ''));
    return { acao: 'criar', nome, dentro, tipo: tipoDaFrase(t) };
  }

  // Cliente novo: "adiciona a cliente Alê na Agência de marketing"
  const ac = orig.match(/\b(?:adiciona[r]?|cadastra[r]?|coloca[r]?|bota[r]?|p[oõ]e|inclui[r]?)\s+(?:uma?\s+|o\s+|a\s+)?(?:nov[oa]\s+)?(cliente\s+)?(.+?)\s+(?:como\s+cliente\s+)?(?:na|no|nas|nos|em)\s+(?:card\s+|fonte\s+(?:de\s+renda\s+)?)?(.+?)\s*[.!]?$/i);
  // Sem a palavra "cliente" (fraco): só vale se o destino for mesmo um card de clientes
  if (ac) return { acao: 'cliente', nome: limpa(ac[2].replace(/^(?:o|a)\s+/i, '')), alvo: limpa(ac[3].replace(/\s+como\s+cliente.*$/i, '')), fraco: !(ac[1] || /\bclientes?\b/.test(t)) };
  return null;
}

// Permuta da Mentoria (27/11): "a Larissa fez a massagem", "a Larissa faltou na massagem hoje",
// "quanto falta da permuta da Larissa". O nome da aluna o assistente acha nas alunas com permuta.
export function lerPermuta(texto) {
  const t = norm(texto);
  // Relatório da aluna (27/11): "gera o relatório da Larissa", "prestação de contas da Larissa"
  if (/\b(relatorio|prestacao de contas|andamento da mentoria)\b/.test(t) && !/\b(sessao|desafio|grupo|atendimento)\b/.test(t)) return { acao: 'relatorio', dia: 'hoje' };
  const servico = /\b(massage(?:m|ns)|permuta|sess(?:ao|oes))\b/.test(t);
  if (!servico) return null;
  const dia = /\bontem\b/.test(t) ? 'ontem' : 'hoje';
  if (/\b(quanto falta|quantas faltam|como (?:ta|esta)|ver|mostra|saldo)\b/.test(t) && /\bpermuta\b/.test(t)) return { acao: 'ver', dia };
  if (/\b(repos|repor|reposicao|recuperou|recuperamos|compensou)\b/.test(t)) return { acao: 'feita', dia };
  if (/\b(faltou|falhou|nao (?:veio|fez|teve)|nao rolou|desmarcou)\b/.test(t)) return { acao: 'falta', dia };
  if (/\b(fez|feita|recebi|ganhei|teve|rolou|marca|registra|anota)\b/.test(t)) return { acao: 'feita', dia };
  if (/\bpermuta\b/.test(t)) return { acao: 'ver', dia };
  return null;
}
