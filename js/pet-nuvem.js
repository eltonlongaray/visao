// ─── ÍNDICE ──────────────────────────────────────────────────
// Pet + IA de linguagem na nuvem (Worker da Cloudflare, cloudflare/pet-ia).
// Só entra quando o Pet de sempre NÃO entendeu. A IA devolve um JSON com a
// ação; aqui ele vira uma FRASE que o Pet já sabe executar ("agendar academia
// amanhã às 07:00"), então tudo continua passando pelos cards de confirmação.
// Sem URL configurada, ou se a nuvem falhar (sem internet, cota do dia acabou),
// devolve null e o Pet segue como sempre.
// BLOCO 1 — CONFIG
// BLOCO 2 — CHAMADA
// BLOCO 3 — JSON → FRASE DO APP
// ─────────────────────────────────────────────────────────────

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: CONFIG
// ═══════════════════════════════════════════════════════════════
// Endereço do Worker publicado (não é segredo). Vazio = desligado.
export const PET_IA_URL = 'https://pet-ia.eltonvisao.workers.dev';
const TEMPO_MAX = 8000;

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: CHAMADA
// ═══════════════════════════════════════════════════════════════
export const nuvemLigada = () => !!PET_IA_URL && navigator.onLine !== false;

// { texto, pergunta?, opcoes?: [{id,label}], historico?: [{quem:'pessoa'|'pet', texto}] } → objeto da IA ou null
export async function perguntarNuvem({ texto, pergunta = '', opcoes = [], historico = [] }) {
  if (!nuvemLigada() || !String(texto || '').trim()) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TEMPO_MAX);
  try {
    const { supabase } = await import('./config-supabase.js');
    const token = (await supabase.auth.getSession())?.data?.session?.access_token;
    if (!token) return null;
    const r = await fetch(PET_IA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ texto, pergunta, opcoes, historico }),
      signal: ctrl.signal,
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.acao ? j : null;
  } catch (err) {
    console.warn('[pet-nuvem]', err?.name === 'AbortError' ? 'demorou demais' : err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 3: JSON → FRASE DO APP
// ═══════════════════════════════════════════════════════════════
const limpa = (s) => String(s || '').replace(/[<>]/g, '').trim();
const juntar = (itens) => {
  const xs = (Array.isArray(itens) ? itens : [itens]).map(limpa).filter(Boolean);
  return xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] || '';
};
const CONSULTA_FRASE = {
  proximo_compromisso: 'qual meu próximo compromisso',
  tarefas_hoje: 'o que eu tenho hoje',
  sono: 'como foi meu sono',
  agua: 'quanta água eu bebi',
  sequencia: 'qual minha constância',
  perfil_treino: 'qual meu perfil de treino',
  cartao_dia: 'mostra o cartão do dia',
};

// Devolve a frase que o roteador do Pet entende, ou null (só conversa)
export function fraseDoApp(j) {
  switch (j?.acao) {
    case 'agendar': {
      const titulo = limpa(j.titulo);
      if (!titulo) return null;
      const hora = limpa(j.hora);
      const desc = limpa(j.texto);
      return ['agendar', titulo, limpa(j.quando), hora ? `às ${hora}` : '', desc ? `descrição ${desc}` : ''].filter(Boolean).join(' ');
    }
    case 'marcar_feito':
    case 'desmarcar_feito': {
      const titulo = limpa(j.titulo);
      if (!titulo) return null;
      const quando = /^hoje$/i.test(limpa(j.quando)) ? '' : limpa(j.quando);
      return [j.acao === 'marcar_feito' ? 'fiz' : 'desmarca', titulo, quando].filter(Boolean).join(' ');
    }
    case 'excluir':
      return limpa(j.titulo) ? `apaga ${limpa(j.titulo)} de ${limpa(j.quando) || 'hoje'}${j.todas ? ' todas' : ''}` : null;
    case 'agua': {
      const n = Math.round(Number(j.numero) || 0);
      if (n <= 0 && j.campo !== 'definir') return null;
      const quando = limpa(j.quando) || 'hoje';
      if (j.campo === 'tirar') return `tira ${n} ml da água de ${quando}`;
      if (j.campo === 'definir') return n ? `minha água de ${quando} foi ${n} ml` : `zera a água de ${quando}`;
      return `bebi ${n} ml de água ${quando}`;
    }
    case 'sono': {
      const quando = limpa(j.quando);
      const hora = /^\d{1,2}:\d{2}$/.test(limpa(j.hora)) ? limpa(j.hora) : '';
      const n = Math.round(Number(j.numero) || 0);
      if (j.campo === 'acordei' && hora) return `acordei às ${hora} ${quando}`.trim();
      if (j.campo === 'dormi' && hora) return `dormi às ${hora} ${quando}`.trim();
      if (j.campo === 'cochilo') return n ? `cochilei ${n} min ${quando}`.trim() : null;
      if (j.campo === 'madrugada') return `fiquei acordado ${n} min de madrugada ${quando}`.trim();
      return null;
    }
    case 'nota': {
      const quando = limpa(j.quando) || 'hoje';
      if (j.campo === 'apagar') return `apaga a nota de ${quando}`;
      const texto = limpa(j.texto);
      if (!texto || j.campo === 'preencher') return `preenche a nota de ${quando}`;
      return `anota na nota de ${quando} que ${j.campo === 'melhorar' ? 'melhorar: ' : ''}${texto}`;
    }
    case 'consultar_dia': {
      const quando = limpa(j.quando) || 'hoje';
      if (/semana/i.test(quando)) return /que vem|pr[oó]xima/i.test(quando) ? 'minha agenda da semana que vem' : 'minha agenda da semana';
      return j.campo === 'passado' ? `o que eu fiz ${quando}` : `o que tenho ${quando}?`;
    }
    case 'notas_periodo': {
      const periodo = limpa(j.quando || j.periodo) || 'últimos 7 dias';
      const oque = j.campo === 'falhas' ? 'falhas' : j.campo === 'melhorias' ? 'melhorias' : 'anotações';
      return `quais minhas ${oque} ${/^(ultimos|últimos)/i.test(periodo) ? 'nos' : 'de'} ${periodo}`;
    }
    case 'converter': {
      const nome = limpa(j.titulo), quando = limpa(j.quando), ini = limpa(j.hora), fim = limpa(j.texto);
      if (!nome) return null;
      const vira = /tarefa|atividade/i.test(j.campo || '') ? 'tarefa' : 'compromisso';
      const faixa = ini ? (fim ? ` das ${ini} às ${fim}` : ` às ${ini}`) : '';
      return `transforma ${nome}${quando ? ' de ' + quando : ''} em ${vira}${vira === 'compromisso' ? faixa : ''}`;
    }
    case 'configurar': {
      const nome = limpa(j.titulo), valor = limpa(j.texto), hora = limpa(j.hora) || valor;
      switch (j.campo) {
        case 'acordar_padrao': return hora ? `meu horário padrão de acordar é ${hora}` : null;
        case 'dormir_padrao': return hora ? `meu horário padrão de dormir é ${hora}` : null;
        case 'tema': return /clar|light/i.test(valor) ? 'muda pro tema claro' : /escur|dark/i.test(valor) ? 'muda pro tema escuro' : 'troca o tema';
        case 'abrir_tela': return valor ? `abre ${valor}` : null;
        case 'atividades_listar': return 'quais são minhas atividades';
        case 'atividade_criar': return nome ? `cria a atividade ${nome}` : null;
        case 'atividade_renomear': return nome && valor ? `renomeia a atividade ${nome} pra ${valor}` : null;
        case 'atividade_icone': return nome ? `troca o ícone da atividade ${nome} pra ${valor}`.trim() : null;
        case 'atividade_cor': return nome ? `muda a cor da atividade ${nome} pra ${valor}`.trim() : null;
        case 'atividade_excluir': return nome ? `apaga a atividade ${nome}` : null;
        case 'perfil_nome': return nome || valor ? `meu nome é ${nome || valor}` : null;
        case 'perfil_apelido': return nome || valor ? `me chama de ${nome || valor}` : null;
        case 'perfil_nascimento': return valor ? `nasci em ${valor}` : null;
        case 'perfil_whatsapp': return valor ? `meu whatsapp é ${valor}` : null;
        case 'idioma': return /ingl|engl/i.test(valor) ? 'muda o idioma pra inglês' : /espa/i.test(valor) ? 'muda o idioma pra espanhol' : /portug/i.test(valor) ? 'muda o idioma pra português' : null;
        case 'notificacoes_som': return /lig|ativ|volt/i.test(valor) ? 'volta o som das notificações' : 'silencia as notificações';
        case 'exportar': return /pdf|relat/i.test(valor) ? 'gera o relatório em pdf' : 'exporta meus dados';
        case 'sugestao': return valor ? `sugestão: ${valor}` : 'tenho uma sugestão pro app';
        case 'conta_tela': return /sair|desloga/i.test(valor) ? 'sair da conta' : /bio/i.test(valor) ? 'ativa a biometria' : /exclu|apag/i.test(valor) ? 'exclui minha conta' : null;
        default: return null;
      }
    }
    case 'desempenho': {
      const nome = limpa(j.titulo), quando = limpa(j.quando), texto = limpa(j.texto);
      const periodo = !quando ? '' : /^(ultimos|últimos)/i.test(quando) ? ` nos ${quando}` : /passad/i.test(quando) ? ` ${/semana/i.test(quando) ? 'da' : 'do'} ${quando}` : /^(esse|essa|este|esta|nesse|nessa|neste|nesta)\b/i.test(quando) ? ` ${quando}` : ` ${/semana/i.test(quando) ? 'essa' : 'esse'} ${quando.replace(/^(a|o)\s+/i, '')}`;
      const per = /m[eê]s/i.test(quando) ? 'mês' : 'semana';
      switch (j.campo) {
        case 'geral': return `meu desempenho${periodo || ' do mês'}`;
        case 'atividade': return nome ? `quantas vezes fiz ${nome}${periodo || ' esse mês'}` : null;
        case 'treino': return 'como tá meu treino?';
        case 'recorde': return 'meu recorde';
        case 'sono': return `média de sono${periodo || ' da semana'}`;
        case 'reflexao_ver': return `qual minha reflexão da semana${/passada/i.test(quando) ? ' passada' : ''}?`;
        case 'reflexao_anotar': return texto ? `reflexão da semana: ${texto}` : 'preenche a reflexão da semana';
        case 'objetivos_ver': return 'como tão minhas metas?';
        case 'objetivo_criar': return nome && j.numero > 0 ? `cria uma meta de ${nome} ${j.numero} vezes por ${per}` : null;
        case 'objetivo_mudar': return nome && j.numero > 0 ? `muda a meta de ${nome} pra ${j.numero} vezes por ${per}` : null;
        case 'objetivo_apagar': return nome ? `apaga a meta de ${nome}` : null;
        default: return null;
      }
    }
    case 'lista_adicionar': {
      const itens = juntar(j.itens);
      return itens ? `adiciona ${itens} na lista ${limpa(j.lista) || 'mercado'}` : null;
    }
    case 'lista_marcar': {
      const itens = juntar(j.itens);
      return itens ? `marca ${itens} como feito${limpa(j.lista) ? ` na lista ${limpa(j.lista)}` : ''}` : null;
    }
    case 'ajuda_lembrar': return 'me ajuda a lembrar de marcar as coisas no app';
    case 'lista_organizar': {
      const lista = limpa(j.lista), texto = limpa(j.texto);
      switch (j.campo) {
        case 'limpar_feitos': return j.todas || !lista ? 'limpa os itens feitos de todas as listas' : `limpa os feitos da lista ${lista}`;
        case 'renomear': return lista && texto ? `renomeia a lista ${lista} pra ${texto}` : null;
        case 'apagar': return lista ? `apaga a lista ${lista}` : null;
        case 'criar_grupo': return (texto || lista) ? `cria o grupo ${texto || lista}` : null;
        case 'somar': return lista ? `soma o valor da lista ${lista}` : 'soma o valor do que falta nas minhas listas';
        case 'prioridade_marcar': {
          const it = juntar(j.itens); if (!it) return null;
          // Duas listas (26/10): a lista dita vai na frase
          if (/^ativ/i.test(j.lista || '')) return `põe ${it} nas prioridades de atividade`;
          if (/compr/i.test(j.lista || '')) return `põe ${it} nas prioridades de realizar e comprar`;
          return `marca ${it} como prioridade`;
        }
        case 'prioridade_tirar': { const it = juntar(j.itens); return it ? `tira ${it} das prioridades` : null; }
        case 'prioridades_ver': return /^ativ/i.test(j.lista || '') ? 'quais minhas prioridades de atividade'
          : /compr/i.test(j.lista || '') ? 'quais minhas prioridades de realizar e comprar' : 'quais minhas prioridades';
        default: return null;
      }
    }
    case 'kanban': {
      const itens = juntar(j.itens), mod = limpa(j.texto);
      const no = `no kanban${mod ? ' da ' + mod.replace(/^(d[aoe]s?|de)\s+/i, '') : ''}`;
      const col = /fazendo|andamento|comec/i.test(j.lista || '') ? 'fazendo' : /feit|conclu|pront|termin/i.test(j.lista || '') ? 'feito' : /fazer|pendent/i.test(j.lista || '') ? 'a fazer' : '';
      switch (j.campo) {
        case 'ver': return `o que tem ${no}`;
        case 'abrir': return `abre o kanban${mod ? ' da ' + mod : ''}`;
        case 'tempo': return `quanto tempo levei nas tarefas ${no} essa semana`;
        case 'criar': return itens ? `põe ${itens} ${no}${col ? ' na coluna ' + col : ''}` : null;
        case 'mover': return itens ? `move ${itens} ${no} pra ${col || 'fazendo'}` : null;
        case 'apagar': return itens ? `apaga ${itens} ${no}` : null;
        case 'dia_ver': return 'quais meus afazeres do dia';
        case 'dia_por': return itens ? `põe ${itens} nos afazeres do dia` : null;
        case 'dia_tirar': return itens ? `tira ${itens} dos afazeres do dia` : null;
        default: return null;
      }
    }
    case 'renda': {
      const nome = limpa(j.texto), onde = limpa(j.lista);
      switch (j.campo) {
        case 'abrir': return 'abre as fontes de renda';
        case 'listar': return 'quais minhas fontes de renda';
        case 'criar': return nome ? `cria a fonte de renda ${nome}${onde ? ' dentro de ' + onde : ''}` : null;
        case 'cliente': return nome && onde ? `adiciona a cliente ${nome} na ${onde}` : null;
        case 'ver_clientes': return onde ? `quais os clientes da ${onde}` : null;
        case 'permuta': {
          if (!nome) return null;
          const ontem = /ontem/i.test(String(j.quando || '')) ? ' ontem' : ' hoje';
          if (/relat/i.test(String(j.titulo || ''))) return `gera o relatório da ${nome}`;
          if (/ver/i.test(String(j.titulo || ''))) return `quanto falta da permuta da ${nome}`;
          return `a ${nome} fez a massagem${ontem}`;
        }
        default: return null;
      }
    }
    case 'ideal': {
      const itens = juntar(j.itens), area = limpa(j.texto);
      const no = `no meu ideal${area ? ' ' + area : ''}`;
      switch (j.campo) {
        case 'ver': return `mostra ${no.replace(/^no /, '')}`;
        case 'marcar': return itens ? `marca ${itens} ${no}` : null;
        case 'desmarcar': return itens ? `tira ${itens} do meu ideal` : null;
        case 'atividade': return itens ? `transforma ${itens} do meu ideal em atividade` : null;
        case 'constancia': {
          if (!itens) return null;
          const n = Number(j.numero) || 0;
          return `acompanhar a constância de ${itens} do meu ideal${n ? ` ${n} vezes por ${/m[eê]s/i.test(j.quando || '') ? 'mês' : 'semana'}` : ''}`;
        }
        default: return null;
      }
    }
    case 'desafio': {
      const nome = limpa(j.titulo), texto = limpa(j.texto), n = Number(j.numero) || 0;
      const no = nome ? `no desafio ${/^(d[aoe]s?)\s/i.test(nome) ? nome : 'de ' + nome}` : 'no desafio';
      const desafio = no.replace(/^no /, '');
      switch (j.campo) {
        case 'ver': return nome ? `como tô no ${desafio}` : 'meus desafios';
        case 'ranking': return `ranking do ${desafio}`;
        case 'alunos': return nome ? `como estão os participantes no ${desafio}` : 'como estão os participantes no desafio';
        case 'relatorio': return `relatório do ${desafio}`;
        case 'nova_rodada': {
          const q = /amanh/i.test(j.quando || '') ? ' amanhã' : /segunda/i.test(j.quando || '') ? ' segunda' : /hoje/i.test(j.quando || '') ? ' hoje' : '';
          return `nova rodada do ${desafio} com o mesmo grupo${q}`;
        }
        case 'entrar': return `entra ${no}`;
        case 'codigo': return texto ? `entra no desafio com o código ${texto}` : null;
        case 'sair': return `sai do ${desafio}${texto ? ` porque ${texto}` : ''}`;
        case 'regras': return `quais as regras do ${desafio}`;
        case 'corrida_ajuda': return 'como registro a corrida?';
        case 'print': return 'manda o print da corrida';
        case 'prenda': return nome ? `quero pagar a prenda do ${desafio}` : 'quero pagar a minha prenda';
        case 'mural': return 'mostra o mural das prendas';
        case 'sugerir_prenda': return texto ? `quero sugerir a prenda: ${texto}` : 'ver as sugestões de prenda';
        case 'proposta': return texto === 'não' || texto === 'nao' ? 'não aceito a proposta de mudança'
          : texto === 'sim' ? 'aceito a proposta de mudança' : 'tem proposta de mudança no desafio?';
        case 'nao_consegui': return `hoje não consegui ${no}`;
        case 'doente': return `fiquei doente, quero justificar o dia ${no}`;
        case 'convidar': {
          const quem = juntar(j.itens);
          const pro = nome ? `pro desafio ${/^(d[aoe]s?)\s/i.test(nome) ? nome : 'de ' + nome}` : 'pro desafio';
          if (quem) return `convida ${quem} ${pro}`;
          return j.todas ? `manda o convite do ${pro.replace(/^pro /, '')} no whatsapp` : `quero convidar pessoas ${pro}`;
        }
        case 'grupo': {
          const grupo = nome ? `grupo do desafio ${/^(d[aoe]s?)\s/i.test(nome) ? nome : 'de ' + nome}` : 'grupo do desafio';
          if (texto) return `manda no ${grupo}: ${texto}`;
          return j.todas ? `abre o ${grupo}` : `o que falaram no ${grupo}?`;
        }
        case 'checkin':
          if (j.todas) return `bati a meta ${no}`;
          if (juntar(j.itens)) return `fiz ${juntar(j.itens)} ${no}`;
          return n ? `fiz ${n}${texto ? ' ' + texto : ''} ${no}` : `marca ${no.replace(/^no /, 'o ')} como feito`;
        case 'criar': {
          const mod = /mentor/i.test(texto) ? ' com amigos, eu só acompanho' : /amig|grupo|galera/i.test(texto) ? ' com amigos' : /sozinh|s[oó] meu|individual/i.test(texto) ? ' sozinho' : '';
          const ex = juntar(j.itens);
          if (ex) return `cria um desafio de exercício com ${ex}${n ? ` de ${n} dias` : ''}${mod}`;
          return nome ? `cria um desafio de ${nome}${n ? ` de ${n} dias` : ''}${mod}` : `cria um desafio${mod}`;
        }
        default: return null;
      }
    }
    case 'contas_pagar': {
      // Volta no formato que o leitor de contas entende: "contas a pagar: Luz - dia 10, Água - dia 15"
      const itens = (Array.isArray(j.itens) ? j.itens : []).map(limpa)
        .filter(i => /\bdia\s+\d{1,2}\b/i.test(i)).slice(0, 20);
      return itens.length ? `contas a pagar: ${itens.join(', ')}` : null;
    }
    case 'atendimento': {
      const cli = limpa(j.titulo), quando = limpa(j.quando), hora = limpa(j.hora);
      const resto = [cli ? `de ${cli}` : '', quando, hora ? `às ${hora}` : ''].filter(Boolean).join(' ');
      switch (j.campo) {
        case 'cancelar': return `cancela o atendimento ${resto}`.trim();
        case 'finalizar': return `finaliza o atendimento ${resto}`.trim();
        case 'faltou': return `marca falta no atendimento ${resto}`.trim();
        default: return `meus atendimentos ${quando}`.trim();
      }
    }
    case 'rifa': {
      const rifa = limpa(j.titulo) ? `rifa ${limpa(j.titulo)}` : 'rifa';
      const nums = (String(j.texto || '').match(/\d{1,5}/g) || []).join(', ');
      const quem = juntar(j.itens);
      const alvo = nums ? `${nums.includes(',') ? 'os números' : 'o número'} ${nums}` : quem;
      switch (j.campo) {
        case 'quem': return nums ? `quem pegou o número ${nums} da ${rifa}` : null;
        case 'pendentes': return `quem não pagou a ${rifa}`;
        case 'pago': return alvo ? `marca ${alvo} como pago na ${rifa}` : null;
        case 'nao_pago': return alvo ? `desmarca o pago ${nums ? 'd' + alvo.slice(1) : 'de ' + alvo} na ${rifa}` : null;
        case 'liberar': return alvo ? `libera ${alvo} da ${rifa}` : null;
        default: return `como tá minha ${rifa}`;
      }
    }
    case 'ficha': {
      const dia = limpa(j.quando), itens = juntar(j.itens), de = dia ? ` de ${dia}` : '';
      switch (j.campo) {
        case 'por': return itens ? `põe ${itens} na ficha${de}` : 'abre minha ficha de treino';
        case 'tirar': return itens ? `tira ${itens} da ficha${de}` : null;
        case 'copiar': return dia && limpa(j.para) ? `copia a ficha de ${dia} pra ${limpa(j.para)}` : 'copia a ficha de treino';
        case 'limpar': return `limpa a ficha de treino${de}`;
        case 'abrir': return 'abre minha ficha de treino';
        default: return `mostra minha ficha de treino${de}`;
      }
    }
    case 'treino_frequencia':
      return j.numero >= 1 && j.numero <= 7 ? `treino ${j.numero} vezes por semana` : null;
    case 'consultar':
      return CONSULTA_FRASE[j.consulta] || null;
    default:
      return null;
  }
}
