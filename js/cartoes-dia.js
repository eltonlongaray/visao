// ─── ÍNDICE ──────────────────────────────────────────────────
// Cartão do dia: um princípio/acordo/pensamento do Falcon por dia.
// Sorteio por pessoa SEM repetir até passar por todos; aí embaralha de novo.
// Não precisa guardar nada no banco: a ordem sai do id da pessoa + "volta"
// (cada volta tem uma ordem diferente), então é igual em qualquer aparelho.
// O cartão vira uma imagem 1080×1920 (formato de story) pra compartilhar.
// BLOCO 1 — OS CARTÕES (texto do Élton, igual pra todo mundo)
// BLOCO 2 — CARTÃO DE HOJE
// BLOCO 3 — IMAGEM (canvas)
// BLOCO 3.1 — FUNDOS (cenário desenhado + fotos, sorteio por dia)
// BLOCO 4 — MODAL + COMPARTILHAR + ESCOLHER FUNDO (importar, transparente, grade)
// ─────────────────────────────────────────────────────────────
import { auth } from './autenticacao.js';
import { trapModalBack } from './modal-voltar.js';

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: OS CARTÕES
// ═══════════════════════════════════════════════════════════════
const P = (n, texto) => ({ rotulo: `Princípio ${n}`, texto });
const A = (n, titulo, texto) => ({ rotulo: `Acordo ${n}`, titulo, texto });
const PE = (texto) => ({ rotulo: 'Pensamento', texto });
// Filosofia: rótulo livre, título opcional e "Inspirado em …" no fim. O texto
// é a lição em linguagem de hoje; o que o autor disse de fato vai entre aspas.
const F = (rotulo, titulo, texto, autor) => ({ rotulo, ...(titulo ? { titulo } : {}), texto, ...(autor ? { autor } : {}) });

export const CARTOES = [
  P(1, 'Presente, escuto a pessoa até o final, falo pausadamente, sem pressa, e antes de falar penso e analiso o que vou falar e como vou falar, fazendo mais perguntas do que afirmações. Observo minhas emoções antes de agir e não permito que o estado emocional do outro interfira no meu estado.'),
  P(2, 'Minhas atitudes são de uma pessoa financeiramente próspera e emocionalmente inteligente.'),
  P(3, 'Não esbanjo o dinheiro. Sei o quanto eu posso gastar e se devo gastar em cada ocasião que se apresenta. Tenho meu dinheiro reservado para cada coisa e respeito isso.'),
  P(4, 'Identifico quando uma atitude minha é preguiçosa ou prejudicial a longo prazo e não deixo ela se tornar um hábito, agindo no mesmo instante ao me perguntar: tu vai perder pra isso?'),
  P(5, 'Por onde eu ando, mantenho as coisas organizadas.'),
  P(6, 'Quando converso com alguém, olho diretamente para o eu observador daquela pessoa, que é o mesmo que habita em mim.'),
  P(7, 'Ninguém tem o poder de controlar minhas emoções e minhas ações. Eu sou o único responsável por elas, totalmente independente e autossuficiente.'),
  P(8, 'Quando sinto raiva, rotulo essa emoção, digo para meu corpo que está tudo bem e que logo isso vai passar. Essa é uma oportunidade para ficar em silêncio e me observar.'),
  P(9, 'Deixo o silêncio agir, com pausas nas conversas, para que haja um espaço de reflexão sobre o que estamos falando.'),
  P(10, 'Enquanto observo um pensamento, me pergunto: isso vem da minha nova versão ou é outra pessoa, o antigo eu? Substituo o pensamento pobre pelo pensamento rico, onde tudo é possível, todos os recursos estão à minha disposição e não existem barreiras.'),
  P(11, 'Quando falo mal de alguém, me pergunto: por que estou apontando as falhas do outro em vez de olhar para as minhas? Minha nova versão percebe as falhas do outro como um espelho, no intuito de corrigir a si mesma e não de julgar.'),
  P(12, 'Quando alguém próximo age de maneira errada comigo, eu me pergunto o que leva a pessoa a agir dessa forma, no intuito de entender em vez de brigar. Essa atitude é muito mais eficaz.'),
  P(13, 'Quando eu erro, minha consciência aponta o erro com facilidade para que eu tenha a oportunidade de assumir que errei, e isso é bonito. Evito ao máximo qualquer tipo de mentira. Se minto, assumo o quanto antes que foi mentira e sinto admiração por essas atitudes.'),
  P(14, 'Não faço críticas sobre uma pessoa sem estar na presença dela. Na sua ausência, falo apenas para exaltá-la e apontar suas qualidades, ou fico em silêncio. Se eu não for capaz disso, não sou digno de manter um convívio com essa pessoa. Falar dos outros, bem ou mal, é como falar de mim mesmo.'),
  P(15, 'Quando me pego reclamando, ao final da reclamação adiciono um "ainda bem que..." para encerrar a frase agradecendo. Por exemplo: essa casa tá muito suja, ainda bem que tenho todos os materiais que preciso pra deixar ela bem limpa e cheirosa.'),
  P(16, 'Eu me amo e sou prioridade na minha vida: primeiro eu, depois os outros. Sou fiel aos meus princípios e valores. Isso é inegociável.'),
  P(17, 'Não faço para os outros o que eu não gostaria que fizessem comigo e faço para os outros o que gostaria que fizessem para mim. Faço sem esperar reconhecimento algum: expectativas podem machucar, por isso não espero nada de ninguém.'),
  PE('O dinheiro que chega pra mim é limpo e abençoado. Posso ganhar mais dinheiro dormindo do que posso gastar acordado. Sou feliz e grato agora porque o dinheiro vem para mim em grandes quantias e de forma contínua, através de múltiplas fontes de renda. O dinheiro é uma energia de fonte infinita e posso acessá-lo com sabedoria, para benefício próprio, de todos ao meu redor e além.'),
  A(1, 'Eu sou impecável com a minha palavra.', 'Eu não uso minhas palavras contra mim. Não me diminuo, não me saboto. Também não calunio ninguém. Falo com integridade. Penso no que vou dizer e reflito se devo falar e como devo falar. Uso o poder da minha palavra só pra criar verdade e amor.'),
  A(2, 'Eu não levo nada para o lado pessoal.', 'Nada do que os outros fazem é por minha causa. O que eles fazem ou dizem é projeção da realidade deles, do sonho deles. Sou imune às opiniões e atitudes dos outros. Me recuso a ser vítima. Me liberto de sofrimentos desnecessários.'),
  A(3, 'Eu não fico presumindo coisas.', 'Tenho coragem de fazer perguntas e de expressar claramente o que eu realmente quero. Sou o mais claro possível pra evitar mal-entendido, tristeza e drama.'),
  A(4, 'Eu sempre dou o meu melhor.', 'Diante de qualquer circunstância, dou o meu melhor. Nem mais, nem menos. Com isso, evito autojulgamento, autopunição e arrependimento. Busco fazer as coisas com excelência, sabendo que o melhor que eu puder fazer hoje é suficiente.'),
  PE('Substituo "não consigo" por "estou aprendendo".'),
  PE('Por onde eu ando os caminhos se abrem e tudo flui. Tudo está a meu favor.'),
  PE('A sorte é um dom que me permeia.'),
  PE('Minha vida já reflete a abundância que sou.'),
  PE('Tudo o que parece negativo no início se transforma em algo positivo no final. No fim, o bem sempre vence o mal.'),
  // Repete 3× de propósito (é assim que o Élton usa a frase)
  PE('Eu perdoo a quem me magoou e peço perdão a quem eu magoei.\nEu perdoo a quem me magoou e peço perdão a quem eu magoei.\nEu perdoo a quem me magoou e peço perdão a quem eu magoei.\n\nGratidão ❤️\nGratidão ❤️\nGratidão ❤️'),
  // Valores e princípios estoicos + sabedoria oriental (escritos com o Élton em 07/10)
  F('Princípio 18', 'Sabedoria', 'Antes de agir, paro e penso no que é certo, não no que é mais fácil. Decido pela razão, não pelo impulso do momento. Tudo o que me acontece tem algo pra me ensinar, e eu escolho aprender. “Se não é certo, não faça; se não é verdade, não diga.”', 'Marco Aurélio'),
  F('Princípio 19', 'Coragem', 'Faço o que é certo mesmo com medo. O medo aparece, eu reconheço e sigo em frente assim mesmo, porque quase sempre o que eu temo é menor do que parece. “Sofremos mais na imaginação do que na realidade.” É no desconforto que eu cresço.', 'Sêneca'),
  F('Princípio 20', 'Justiça', 'Trato cada pessoa com respeito e honestidade, seja quem for. Faço a minha parte pelo bem de todos, porque ninguém cresce sozinho e o que eu faço volta pro todo. “O que não é bom para a colmeia não é bom para a abelha.”', 'Marco Aurélio'),
  F('Princípio 21', 'Temperança', 'Tenho domínio sobre os meus desejos, e não o contrário. Como, bebo, gasto e falo na medida certa: nem excesso, nem falta. Cada vez que escolho a medida em vez do impulso, fico mais livre e mais forte.', 'Musônio Rufo'),
  F('Princípio 22', 'Disciplina', 'Faço o que me propus, com vontade ou sem vontade. A motivação vai e vem; a disciplina fica. Cada promessa que eu cumpro comigo mesmo me deixa mais forte. “Nenhum homem é livre se não é senhor de si mesmo.”', 'Epicteto'),
  F('Princípio 23', 'O que depende de mim', 'Separo o que depende de mim do que não depende. Meus pensamentos, minhas escolhas e minhas ações são meus: é ali que ponho toda a minha energia. O resto, como a opinião dos outros, o passado e as situações imprevisíveis, eu as recebo com serenidade.', 'Epicteto'),
  F('Princípio 24', 'Amor ao destino', 'Aceito o que acontece como se eu mesmo tivesse escolhido. Não gasto energia brigando com o que já é. Tudo o que me acontece vira matéria-prima pra eu crescer, como o fogo que transforma em chama tudo o que jogam nele.', 'Marco Aurélio'),
  F('Princípio 25', 'Lembra que vais morrer', 'Lembro que o tempo é curto e não volta. Não adio o que importa: o abraço, o projeto, a conversa. Vivo cada dia como se ele fosse completo em si mesmo. “Não é que temos pouco tempo, é que desperdiçamos muito.”', 'Sêneca'),
  F('Princípio 26', 'O obstáculo é o caminho', 'Quando algo fica no meu caminho, eu não paro: uso aquilo pra avançar. Cada problema é um treino e me mostra o próximo passo. “O que impede a ação faz a ação avançar. O que está no caminho se torna o caminho.”', 'Marco Aurélio'),
  F('Princípio 27', 'Preparo a mente', 'Imagino com calma o que pode dar errado, sem medo, só pra estar pronto. Assim nada me pega de surpresa: já pensei no plano B e sei como agir. Quem se prepara sofre menos quando o imprevisto chega.', 'Sêneca'),
  F('Pensamento', '', 'Quando algo me abala, antes de reagir olho pra forma como estou enxergando. O fato é um; o peso que dou a ele sou eu que escolho. Mudo o meu olhar e a situação muda junto. “Não são as coisas que nos perturbam, mas a opinião que temos delas.”', 'Epicteto'),
  F('Pensamento', '', 'Quando alguém me ofende, não devolvo na mesma moeda. Respondo com quem eu sou, não com o que me fizeram. Assim a ofensa fica com quem fez. “A melhor vingança é não ser como quem te fez mal.”', 'Marco Aurélio'),
  F('Pensamento', '', 'Não me assusto com o tamanho do caminho. Grandes mudanças são feitas de pequenos passos repetidos todo dia, e o primeiro eu dou hoje. “Uma jornada de mil léguas começa com um único passo.”', 'Lao Tsé'),
  F('Pensamento', '', 'Sou como a água: flexível, mas constante. Contorno os obstáculos sem perder a minha força. A água não briga com a pedra, mas com o tempo abre caminho nela. Minha persistência faz o mesmo.', 'Lao Tsé'),
  F('Pensamento', '', 'Conhecer e vencer a mim mesmo vale mais do que vencer os outros, por isso olho pra dentro todo dia. “Quem conhece os outros é inteligente; quem conhece a si mesmo é sábio. Quem vence os outros é forte; quem vence a si mesmo é poderoso.”', 'Lao Tsé'),
  F('Pensamento', '', 'Cobro primeiro de mim, depois dos outros. Antes de apontar o que falta no outro, olho o que falta em mim e começo por aí. “O sábio exige de si mesmo; o tolo exige dos outros.”', 'Confúcio'),
  F('Pensamento', '', 'Tudo passa: o bom e o ruim. Aproveito o que é bom sem me agarrar a ele e atravesso o que é ruim sabendo que também vai passar. Nada é permanente, e é isso que me dá paz.', 'Buda'),
  F('Pensamento', '', 'Quando como, só como. Quando ando, só ando. Estou inteiro no que faço agora, sem a cabeça no ontem ou no amanhã. A vida acontece no presente, e é nele que eu escolho estar.', 'ensinamentos zen'),
  F('Pensamento', '', 'Não respondo raiva com raiva. Quem devolve ódio só aumenta o fogo; a calma e a compreensão é que apagam. “O ódio não cessa pelo ódio, mas pelo amor.”', 'Buda'),
  F('Pensamento', '', 'A dor é a primeira flecha; o sofrimento que eu crio pensando nela é a segunda. Recebo a primeira, porque faz parte da vida, mas não atiro a segunda em mim mesmo remoendo o que já passou.', 'Buda'),
  // Mais do Oriente (pedido do Élton em 08/10)
  F('Pensamento', '', 'Faço as coisas com calma e atenção, sem forçar. Quando sigo o jeito natural de cada coisa, o esforço fica leve, como o cozinheiro que corta seguindo as juntas da carne e por isso nunca precisa afiar a faca.', 'Chuang Tzu'),
  F('Pensamento', '', 'Antes de entrar numa batalha, conheço o terreno e conheço a mim mesmo: meus pontos fortes, meus pontos fracos e o que está à minha frente. “Conhece o outro e conhece a ti mesmo, e em cem batalhas não correrás perigo.”', 'Sun Tzu'),
  F('Pensamento', '', 'Não me comparo com os outros: me comparo com quem eu fui ontem. Cada dia é um treino pra ser um pouco melhor do que eu era. “Hoje é a vitória sobre o eu de ontem.”', 'Miyamoto Musashi'),
  F('Pensamento', '', 'Cresço sem perder a curiosidade, a pureza e a alegria simples que eu tinha quando criança. A maturidade não precisa endurecer o coração. “O grande homem é aquele que não perde o seu coração de criança.”', 'Mêncio'),
  F('Pensamento', '', 'Cuido dos meus pensamentos, porque eles viram palavras, as palavras viram atitudes e as atitudes viram a minha vida. “Tudo o que somos é resultado do que pensamos.”', 'Buda'),
  F('Pensamento', '', 'Sei reconhecer quando já tenho o suficiente. Não vivo correndo atrás do próximo e do próximo: agradeço pelo que já está aqui. “Quem sabe que tem o suficiente é rico.”', 'Lao Tsé'),
  F('Pensamento', '', 'Quando a cabeça acelera, volto pra respiração. Uma respiração consciente já me traz de volta pro agora. “Inspirando, acalmo o corpo e a mente. Expirando, sorrio.”', 'Thich Nhat Hanh'),
  F('Pensamento', '', 'Encaro cada coisa como se fosse a primeira vez, aberto pra aprender, mesmo no que eu já sei fazer. “Na mente do principiante há muitas possibilidades; na do especialista, poucas.”', 'Shunryu Suzuki'),
  F('Pensamento', '', 'Dou o meu melhor no que faço e solto o resultado. O esforço é meu; o que vem depois não cabe a mim.', 'Bhagavad Gita'),
];

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: CARTÃO DE HOJE
// ═══════════════════════════════════════════════════════════════
// Gerador pseudoaleatório com semente (mesma semente = mesma ordem)
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function embaralhar(n, semente) {
  let s = semente || 1;
  const rnd = () => { s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909); s >>>= 0; return (s % 1e9) / 1e9; };
  const ordem = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; }
  return ordem;
}
// Ordem da volta: a 1ª carta nunca repete a última da volta anterior
function ordemDaVolta(quem, volta, n) {
  const ordem = embaralhar(n, hash(`${quem}:${volta}`));
  if (volta > 0 && n > 1) {
    const anterior = embaralhar(n, hash(`${quem}:${volta - 1}`));
    if (ordem[0] === anterior[n - 1]) [ordem[0], ordem[1]] = [ordem[1], ordem[0]];
  }
  return ordem;
}

const DIA_ZERO = Date.UTC(2026, 9, 1);   // 01/10/2026
// Índice do cartão de um dia (data local) pra uma pessoa
export function cartaoDoDia(data = new Date(), quem = auth.currentUser?.uid || 'anon') {
  const dias = Math.floor((Date.UTC(data.getFullYear(), data.getMonth(), data.getDate()) - DIA_ZERO) / 86400000);
  const n = CARTOES.length;
  const d = ((dias % (n * 100000)) + n * 100000) % (n * 100000);
  const ordem = ordemDaVolta(quem, Math.floor(d / n), n);
  return CARTOES[ordem[d % n]];
}

// Cartão de hoje desta pessoa: o do sorteio, pulando os que ela já viu em
// outros dias (Élton, 14/10: o Princípio 1 tinha repetido). Não tem botão de
// trocar: cada dia tem a sua mensagem, igual o dia todo.
const CHAVE_HOJE = 'visao_cartao_hoje';     // { dia, i }
const CHAVE_VISTOS = 'visao_cartoes_vistos'; // { i: 'dia em que viu' }
const _diaTxt = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const _ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch { return padrao; } };
const _gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem storage */ } };
// Quem já usava o app antes do sorteio viu o Princípio 1 (era o primeiro de todos)
function _vistos() {
  let v = _ler(CHAVE_VISTOS, null);
  if (!v) { v = {}; const p1 = CARTOES.findIndex(c => c.rotulo === 'Princípio 1'); if (p1 >= 0) v[p1] = 'antes'; _gravar(CHAVE_VISTOS, v); }
  return v;
}
function _registrar(i) {
  const hoje = _diaTxt();
  let vistos = _vistos();
  if (Object.keys(vistos).length >= CARTOES.length) vistos = {};   // viu todos: começa outra volta
  vistos[i] ??= hoje;
  _gravar(CHAVE_VISTOS, vistos);
  _gravar(CHAVE_HOJE, { dia: hoje, i });
  return CARTOES[i];
}
// Próximo da ordem que ainda não foi visto em outro dia
function _proximoNaoVisto(inicio, quem, pular = []) {
  const hoje = _diaTxt(), vistos = _vistos(), n = CARTOES.length;
  const ordem = ordemDaVolta(quem, 0, n);
  const k0 = ordem.indexOf(inicio);
  for (let k = 0; k < n; k++) {
    const i = ordem[(k0 + k) % n];
    if (pular.includes(i)) continue;
    if (vistos[i] === undefined || vistos[i] === hoje) return i;
  }
  return ordem[(k0 + 1) % n];
}
export function cartaoDeHoje(quem = auth.currentUser?.uid || 'anon') {
  const salvo = _ler(CHAVE_HOJE, null);
  if (salvo?.dia === _diaTxt() && CARTOES[salvo.i]) return CARTOES[salvo.i];
  return _registrar(_proximoNaoVisto(CARTOES.indexOf(cartaoDoDia(new Date(), quem)), quem));
}

const chaveHoje = () => { const d = new Date(); return `visao_cartao_visto_${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export const jaViuHoje = () => { try { return localStorage.getItem(chaveHoje()) === '1'; } catch { return true; } };
const marcarVisto = () => { try { localStorage.setItem(chaveHoje(), '1'); } catch { /* sem storage */ } };

// ═══════════════════════════════════════════════════════════════
// BLOCO 3: IMAGEM (1080×1920, formato de story)
// ═══════════════════════════════════════════════════════════════
const W = 1080, H = 1920;
const OURO = '#f5c518', LILAS = '#c4b5fd';
const FONTE = "'Segoe UI', -apple-system, BlinkMacSystemFont, system-ui, sans-serif";

// Fonte da marca (Cinzel, licença OFL em fonts/): carrega uma vez antes de desenhar
const MARCA = "'Cinzel Falcon', Georgia, 'Times New Roman', serif";
let _fonte = null;
function carregarFonte() {
  _fonte ||= (async () => {
    try {
      const f = new FontFace('Cinzel Falcon', "url('fonts/cinzel-700.woff2') format('woff2')", { weight: '700' });
      document.fonts.add(await f.load());
    } catch (e) { console.warn('[cartao-dia] fonte:', e); }
  })();
  return _fonte;
}

const carregarImg = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

// Quebra em linhas sem deixar palavra sozinha numa linha: se sobrar uma,
// tenta de novo com a linha um pouco mais larga ou mais estreita
function quebrarParagrafo(ctx, par, largura) {
  const linhas = [];
  let linha = '';
  for (const p of par.split(/\s+/)) {
    const teste = linha ? `${linha} ${p}` : p;
    if (ctx.measureText(teste).width > largura && linha) { linhas.push(linha); linha = p; }
    else linha = teste;
  }
  if (linha) linhas.push(linha);
  return linhas;
}

export function quebrar(ctx, texto, largura) {
  const linhas = [];
  for (const par of String(texto).split('\n')) {
    if (!par.trim()) { linhas.push(''); continue; }
    let melhor = quebrarParagrafo(ctx, par, largura);
    if (par.trim().split(/\s+/).length > 1) {
      for (let f = 1.04; f >= 0.65 && melhor.some(l => !/\s/.test(l)); f -= 0.02) {
        const tenta = quebrarParagrafo(ctx, par, largura * f);
        if (!tenta.some(l => !/\s/.test(l))) melhor = tenta;
      }
    }
    linhas.push(...melhor);
  }
  return linhas;
}

function cantos(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// Gerador de números fixo (o cenário sai igual toda vez)
function sorteador(semente) {
  let x = semente >>> 0;
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Crista de montanha natural (deslocamento do ponto médio)
function crista(rnd, n, rugosidade) {
  const pts = new Array(n + 1).fill(0);
  pts[0] = rnd(); pts[n] = rnd();
  for (let passo = n, amp = 1; passo > 1; passo /= 2, amp *= rugosidade) {
    for (let i = passo / 2; i < n; i += passo) pts[i] = (pts[i - passo / 2] + pts[i + passo / 2]) / 2 + (rnd() - 0.5) * amp;
  }
  return pts;
}

// Cenário do Falcão: céu da noite, lua, estrelas e cordilheira com névoa.
// As montanhas sobem nas laterais pra emoldurar o cartão.
function desenharCenario(ctx) {
  const rnd = sorteador(11);
  const ceu = ctx.createLinearGradient(0, 0, 0, H);
  ceu.addColorStop(0, '#05020c'); ceu.addColorStop(0.35, '#170932'); ceu.addColorStop(0.62, '#4b2386'); ceu.addColorStop(0.8, '#7a3fa8'); ceu.addColorStop(1, '#120722');
  ctx.fillStyle = ceu; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 220; i++) {
    const x = rnd() * W, y = rnd() * H * 0.55, r = rnd() * 2.2 + 0.4;
    ctx.globalAlpha = 0.2 + rnd() * 0.75; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Lua dourada no alto, à direita
  const lx = W * 0.82, ly = 190;
  const halo = ctx.createRadialGradient(lx, ly, 40, lx, ly, 300);
  halo.addColorStop(0, 'rgba(245,197,24,0.4)'); halo.addColorStop(1, 'rgba(245,197,24,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, W, 600);
  ctx.fillStyle = '#ffe28c'; ctx.beginPath(); ctx.arc(lx, ly, 62, 0, Math.PI * 2); ctx.fill();
  // Camadas (de trás pra frente): topo = altura no meio, lado = altura nas pontas
  const camadas = [
    { meio: 0.60, lado: 0.42, var: 260, cor: '#3d1f73', rug: 0.55 },
    { meio: 0.70, lado: 0.50, var: 220, cor: '#2c1457', rug: 0.55 },
    { meio: 0.80, lado: 0.60, var: 180, cor: '#1d0c3c', rug: 0.5 },
    { meio: 0.90, lado: 0.72, var: 140, cor: '#0e0620', rug: 0.5 },
  ];
  const N = 64;
  for (const c of camadas) {
    const cr = crista(rnd, N, c.rug);
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let i = 0; i <= N; i++) {
      const x = (i / N) * W, d = Math.abs(i / N * 2 - 1) ** 1.6;
      ctx.lineTo(x, H * (c.meio + (c.lado - c.meio) * d) - (cr[i] - 0.5) * c.var);
    }
    ctx.lineTo(W, H); ctx.closePath();
    ctx.fillStyle = c.cor; ctx.fill();
    // névoa entre as camadas
    const yn = H * c.meio;
    const nv = ctx.createLinearGradient(0, yn - 120, 0, yn + 160);
    nv.addColorStop(0, 'rgba(196,181,253,0)'); nv.addColorStop(0.6, 'rgba(196,181,253,0.10)'); nv.addColorStop(1, 'rgba(196,181,253,0)');
    ctx.fillStyle = nv; ctx.fillRect(0, yn - 120, W, 280);
  }
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 3.1: FUNDOS
// ═══════════════════════════════════════════════════════════════
// O cenário desenhado + fotos (escolhidas pelo Élton em 08/10, tons quentes).
// Foto: z = zoom sobre o "cobrir a tela"; fy = ponto da foto (fração da
// altura) que vai parar em alvo (px do story). Serve pra subir a lua/montanha.
export const FUNDOS = [
  { id: 'noite', nome: 'Noite estrelada' },
  { id: 'valle-dia', nome: 'Valle de la Luna', src: 'img/cartao-fundos/valle-dia.jpg', z: 1.3, fy: 0.10, alvo: 0 },
  { id: 'valle-lua-vulcao', nome: 'Lua e vulcão', src: 'img/cartao-fundos/valle-lua-vulcao.jpg', z: 1.2, fy: 0.12, alvo: 95 },
  { id: 'valle-montanhas', nome: 'Montanhas do Atacama', src: 'img/cartao-fundos/valle-montanhas.jpg', z: 1, fy: 0, alvo: 0 },
  { id: 'deserto-lua', nome: 'Lua no deserto', src: 'img/cartao-fundos/deserto-lua.jpg', z: 1.3, fy: 0.14, alvo: 170 },
  { id: 'valle-por-do-sol', nome: 'Pôr do sol no Atacama', src: 'img/cartao-fundos/valle-por-do-sol.jpg', z: 1, fy: 0, alvo: 0 },
  { id: 'stonehenge', nome: 'Stonehenge', src: 'img/cartao-fundos/stonehenge.jpg', z: 1, fy: 0, alvo: 0 },
  { id: 'montanhas-coloridas', nome: 'Montanhas coloridas', src: 'img/cartao-fundos/montanhas-coloridas.jpg', z: 1, fy: 0, alvo: 0 },
  // Fotos do Pexels baixadas pelo Élton em 08/10: já vêm cortadas no tamanho
  // do story (1080×1920), então não precisam de zoom/posição
  ...[
    ['por-do-sol-na-cidade', 'Pôr do sol na cidade'], ['floresta-escura', 'Floresta escura'], ['floresta-verde', 'Floresta verde'],
    ['trilha-na-floresta', 'Trilha na floresta'], ['floresta-dourada', 'Floresta dourada'], ['via-lactea-no-deserto', 'Via Láctea no deserto'],
    ['via-lactea', 'Via Láctea'], ['ceu-da-madrugada', 'Céu da madrugada'], ['via-lactea-no-campo', 'Via Láctea no campo'],
    ['ceu-estrelado', 'Céu estrelado'], ['arvore-sob-as-estrelas', 'Árvore sob as estrelas'], ['anoitecer-na-pedra', 'Anoitecer na pedra'],
    ['vulcao-ao-luar', 'Vulcão ao luar'], ['lua-cheia-no-mar', 'Lua cheia no mar'], ['lua-crescente', 'Lua crescente'],
    ['montanhas-a-noite', 'Montanhas à noite'], ['raios-de-sol-nas-montanhas', 'Raios de sol nas montanhas'],
    ['sol-nas-montanhas-floridas', 'Sol nas montanhas floridas'], ['por-do-sol-na-serra', 'Pôr do sol na serra'],
    ['por-do-sol-com-coqueiros', 'Pôr do sol com coqueiros'], ['amanhecer-no-parque', 'Amanhecer no parque'],
    ['sol-sobre-as-ondas', 'Sol sobre as ondas'], ['mar-dourado', 'Mar dourado'], ['por-do-sol-vermelho', 'Pôr do sol vermelho'],
    ['sol-entre-nuvens-no-mar', 'Sol entre nuvens no mar'], ['coqueiros-ao-entardecer', 'Coqueiros ao entardecer'],
    ['reflexo-do-sol-no-mar', 'Reflexo do sol no mar'], ['luz-no-pinheiral', 'Luz no pinheiral'], ['ceu-em-chamas', 'Céu em chamas'],
    ['sol-na-baia', 'Sol na baía'], ['silhueta-das-plantas', 'Silhueta das plantas'], ['acima-das-nuvens', 'Acima das nuvens'],
    ['amanhecer-com-nevoa', 'Amanhecer com névoa'], ['fim-de-tarde-na-praia', 'Fim de tarde na praia'], ['ilhas-ao-por-do-sol', 'Ilhas ao pôr do sol'],
    ['barco-no-sol', 'Barco no sol'], ['sol-entre-as-arvores', 'Sol entre as árvores'], ['sol-na-cerca', 'Sol na cerca'],
    ['coqueiros-na-praia', 'Coqueiros na praia'], ['surfista-no-por-do-sol', 'Surfista no pôr do sol'], ['sol-radiante', 'Sol radiante'],
    ['coqueiral-ao-entardecer', 'Coqueiral ao entardecer'], ['caminhada-no-por-do-sol', 'Caminhada no pôr do sol'],
    ['sol-atras-da-serra', 'Sol atrás da serra'], ['sol-dourado', 'Sol dourado'], ['ilha-no-horizonte', 'Ilha no horizonte'],
    ['lagoa-esmeralda', 'Lagoa esmeralda'], ['rio-entre-pedras', 'Rio entre pedras'], ['lago-verde', 'Lago verde'], ['cataratas', 'Cataratas'],
    ['caverna-azul', 'Caverna azul'], ['lago-entre-montanhas', 'Lago entre montanhas'], ['coqueiral-na-praia', 'Coqueiral na praia'],
    ['falesia-vermelha', 'Falésia vermelha'], ['falesia-e-mar-azul', 'Falésia e mar azul'], ['montanha-arco-iris', 'Montanha arco-íris'],
    ['lago-glacial', 'Lago glacial'], ['coqueiro-solitario', 'Coqueiro solitário'], ['cachoeira-na-mata', 'Cachoeira na mata'],
    ['rio-no-vale', 'Rio no vale'], ['lago-turquesa', 'Lago turquesa'], ['cascata', 'Cascata'], ['coqueiros-ao-vento', 'Coqueiros ao vento'],
    ['lagoa-escondida', 'Lagoa escondida'], ['lago-nos-alpes', 'Lago nos Alpes'], ['cachoeira-e-arco-iris', 'Cachoeira e arco-íris'],
    ['costa-verde', 'Costa verde'], ['lago-das-dolomitas', 'Lago das Dolomitas'], ['canion', 'Cânion'], ['pier-no-lago', 'Píer no lago'],
    ['vale-das-montanhas', 'Vale das montanhas'], ['gruta', 'Gruta'], ['praia-rosa', 'Praia rosa'], ['rio-azul', 'Rio azul'],
    ['lago-cristalino', 'Lago cristalino'], ['lago-e-passaros', 'Lago e pássaros'], ['coqueiros-na-agua', 'Coqueiros na água'],
    ['outono-na-cascata', 'Outono na cascata'], ['lago-transparente', 'Lago transparente'], ['carpas', 'Carpas'],
    ['carpas-coloridas', 'Carpas coloridas'], ['carpa-vermelha', 'Carpa vermelha'], ['carpas-no-escuro', 'Carpas no escuro'],
    ['carpas-e-flores', 'Carpas e flores'], ['carpa-entre-folhas', 'Carpa entre folhas'], ['carpas-nas-pedras', 'Carpas nas pedras'],
    ['cardume-de-carpas', 'Cardume de carpas'], ['falcao-peregrino', 'Falcão peregrino'], ['falcao-de-perfil', 'Falcão de perfil'],
    ['olhar-de-aguia', 'Olhar de águia'], ['falcao-em-voo', 'Falcão em voo'], ['falcao-no-poleiro', 'Falcão no poleiro'],
    ['falcao-de-peito-dourado', 'Falcão de peito dourado'], ['falcao-marrom', 'Falcão marrom']
  ].map(([id, nome]) => ({ id, nome, src: `img/cartao-fundos/${id}.jpg` })),
];
// Especiais (fora do sorteio do dia): sem fundo e a imagem da própria pessoa
export const TRANSPARENTE = { id: 'transparente', nome: 'Sem fundo (transparente)', transparente: true };
const CHAVE_FUNDO = 'visao_cartao_fundo2';  // { id, dia }: a escolha vale só no dia
// (Élton, 14/10: a escolha antiga ficava pra sempre e o fundo não mudava mais)
function _escolhaDeHoje() {
  try {
    const e = JSON.parse(localStorage.getItem(CHAVE_FUNDO) || 'null');
    return e && e.dia === _diaTxt() ? e.id : null;
  } catch { return null; }
}
function _escolher(id) {
  try { if (id) localStorage.setItem(CHAVE_FUNDO, JSON.stringify({ id, dia: _diaTxt() })); else localStorage.removeItem(CHAVE_FUNDO); } catch { /* sem storage */ }
}
try { localStorage.removeItem('visao_cartao_fundo'); } catch { /* sem storage */ }
const CHAVE_MEU = 'visao_cartao_fundo_meu'; // imagem importada (dataURL, já reduzida)
let _meuMemoria = null;                      // se o storage encher, vale até fechar o app
function meuFundo() {
  let src = _meuMemoria;
  try { src ||= localStorage.getItem(CHAVE_MEU); } catch { /* sem storage */ }
  return src ? { id: 'meu', nome: 'Minha imagem', src, fy: 0.5, alvo: H / 2 } : null;
}
// Foto espelhada (o falcão olhando pro outro lado): vale por fundo, pra sempre
const CHAVE_ESPELHO = 'visao_cartao_espelho';   // { [id do fundo]: true }
export function espelhado(f) {
  if (!f?.src) return false;
  try { return !!JSON.parse(localStorage.getItem(CHAVE_ESPELHO) || '{}')[f.id]; } catch { return false; }
}
export function alternarEspelho(f) {
  if (!f?.src) return false;
  let m = {};
  try { m = JSON.parse(localStorage.getItem(CHAVE_ESPELHO) || '{}') || {}; } catch { /* sem storage */ }
  if (m[f.id]) delete m[f.id]; else m[f.id] = true;
  try { localStorage.setItem(CHAVE_ESPELHO, JSON.stringify(m)); } catch { /* sem storage */ }
  return !!m[f.id];
}
const fundoPorId = (id) => id === TRANSPARENTE.id ? TRANSPARENTE : id === 'meu' ? meuFundo() : FUNDOS.find(f => f.id === id);
// Miniatura pra grade de escolha (a da pessoa usa a própria imagem)
export const miniDoFundo = (f) => !f?.src ? null : f.src.startsWith('data:') ? f.src : f.src.replace('cartao-fundos/', 'cartao-fundos/mini/');
export const fundoImportado = () => meuFundo();

// Pet: acha o fundo pelo nome falado ("fundo do cartão com as carpas coloridas").
// O nome mais comprido que aparece na frase ganha (senão "Carpas" pega tudo).
export function acharFundo(texto) {
  const sem = (x) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const t = sem(texto);
  if (/transparente|sem fundo/.test(t)) return TRANSPARENTE;
  // 1º o nome inteiro (o mais comprido); senão, o que bate mais palavras
  const inteiro = [...FUNDOS].sort((a, b) => b.nome.length - a.nome.length).find(f => t.includes(sem(f.nome)));
  if (inteiro) return inteiro;
  let melhor = null, pontos = 0;
  for (const f of FUNDOS) {
    const p = f.id.split('-').filter(w => w.length > 2 && !/^(das|nas|dos|nos|com|sob)$/.test(w) && new RegExp(`\\b${w}`).test(t)).length;
    if (p > pontos) { melhor = f; pontos = p; }
  }
  return melhor;
}

// Escolha pela grade: id vazio volta pro sorteio do dia
export function escolherFundo(id) {
  _escolher(id);
  return (id && fundoPorId(id)) || fundoDoDia();
}

// Importar imagem: reduz pro tamanho do story (cobrindo 1080×1920) e guarda
export async function importarFundo(arquivo) {
  const url = URL.createObjectURL(arquivo);
  const img = await carregarImg(url);
  URL.revokeObjectURL(url);
  if (!img) throw new Error('Não deu pra abrir essa imagem.');
  const e = Math.min(1, Math.max(W / img.width, H / img.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.width * e); cv.height = Math.round(img.height * e);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  const src = cv.toDataURL('image/jpeg', 0.85);
  _meuMemoria = src;
  try { localStorage.setItem(CHAVE_MEU, src); } catch { /* cheio: fica só na memória */ }
  _escolher('meu');
  return meuFundo();
}
// Escolha da pessoa (se fez) ou o sorteio do dia, igual pra ela o dia todo
export function fundoDoDia(data = new Date(), quem = auth.currentUser?.uid || 'anon') {
  const f = fundoPorId(_escolhaDeHoje()); if (f) return f;
  return FUNDOS[hash(`${quem}:fundo:${data.getFullYear()}-${data.getMonth()}-${data.getDate()}`) % FUNDOS.length];
}
// "Trocar fundo": vai pro próximo e lembra a escolha
export function proximoFundo(atual = fundoDoDia(), passo = 1) {
  const n = FUNDOS.length;
  const f = FUNDOS[(((FUNDOS.indexOf(atual) + passo) % n) + n) % n];
  _escolher(f.id);
  return f;
}

// Quão clara a foto é atrás do rótulo (topo), do cartão (meio) e da marca
// (base), de 0 a 1. Lê uma cópia pequenininha (27×48): rápido até no celular.
// Pesa a média com o ponto mais claro: um sol estourado atrás do texto conta.
function claridade(cv) {
  const p = document.createElement('canvas'); p.width = 27; p.height = 48;
  const c = p.getContext('2d'); c.drawImage(cv, 0, 0, 27, 48);
  const d = c.getImageData(0, 0, 27, 48).data;
  const faixa = (l0, l1) => {
    let soma = 0, max = 0, n = 0;
    for (let l = l0; l < l1; l++) for (let x = 0; x < 27; x++) {
      const i = (l * 27 + x) * 4, v = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      soma += v; max = Math.max(max, v); n++;
    }
    return (soma / n) * 0.6 + max * 0.4;
  };
  // linhas de 40px: rótulo 270–400, cartão 410–1440, marca 1470–1720
  return { topo: faixa(6, 10), meio: faixa(10, 36), base: faixa(36, 43) };
}
const entre = (v, a, b) => Math.min(b, Math.max(a, v));

// Desenha o fundo e devolve quão escuro o vidro do cartão precisa ser
async function desenharFundo(ctx, fundo) {
  if (fundo?.transparente) return { vidro: 0.72 };   // sem fundo: PNG com transparência
  const img = fundo?.src ? await carregarImg(fundo.src) : null;
  if (!img) { desenharCenario(ctx); return { vidro: 0.6 }; }   // sem foto (offline/erro): cenário desenhado
  const e = Math.max(W / img.width, H / img.height) * (fundo.z || 1), w = img.width * e, h = img.height * e;
  const y0 = Math.min(0, Math.max(H - h, (fundo.alvo || 0) - (fundo.fy || 0) * h));
  const espelho = espelhado(fundo);
  if (espelho) { ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); }
  ctx.drawImage(img, (W - w) / 2, y0, w, h);
  if (espelho) ctx.restore();
  // Véu escuro em cima e embaixo, mais forte quanto mais clara a foto ali:
  // rótulo e marca leem bem em qualquer foto (pedido do Élton, 08/10)
  const luz = claridade(ctx.canvas);
  const topo = entre(0.2 + luz.topo * 0.75, 0.45, 0.85), base = entre(0.3 + luz.base * 0.7, 0.6, 0.9);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgba(10,5,20,${topo})`); g.addColorStop(0.21, `rgba(10,5,20,${topo * 0.8})`);
  g.addColorStop(0.3, 'rgba(10,5,20,0.15)'); g.addColorStop(0.68, 'rgba(10,5,20,0.2)');
  g.addColorStop(0.76, `rgba(10,5,20,${base * 0.85})`); g.addColorStop(1, `rgba(10,5,20,${base})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  return { vidro: entre(0.45 + luz.meio * 0.5, 0.6, 0.88) };
}

export async function desenharCartao(cartao, fundo = fundoDoDia()) {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const { vidro } = await desenharFundo(ctx, fundo);
  await carregarFonte();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const sombra = (blur, cor = 'rgba(0,0,0,0.7)') => { ctx.shadowColor = cor; ctx.shadowBlur = blur; };
  // Em cima, fora do cartão: o rótulo ("PRINCÍPIO 7").
  // Tudo dentro de 270..1660: o Instagram cobre o topo e a base do story.
  sombra(18);
  ctx.fillStyle = OURO; ctx.font = `700 64px ${MARCA}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
  ctx.fillText(cartao.rotulo.toUpperCase(), W / 2 + ('letterSpacing' in ctx ? 3 : 0), 340);   // +3: centro de verdade com o espaçamento
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.shadowBlur = 0;
  // O cartão no meio: vidro escuro com borda dourada
  const cx = 60, cy = 410, cw = W - 120, ch = 1030;
  sombra(60, 'rgba(0,0,0,0.6)');
  cantos(ctx, cx, cy, cw, ch, 40);
  ctx.fillStyle = `rgba(13,6,24,${vidro})`; ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = OURO; ctx.lineWidth = 4; ctx.stroke();
  ctx.globalAlpha = 0.3; ctx.lineWidth = 2;
  cantos(ctx, cx + 16, cy + 16, cw - 32, ch - 32, 28); ctx.stroke();
  ctx.globalAlpha = 1;
  // Texto: o maior tamanho que cabe dentro do cartão
  // Embaixo, dentro do cartão, fica o selo "Construindo minha nova versão"
  const topo = cy + 70, base = cy + ch - 116, larg = cw - 140, xt = cx + 70;
  const inspirado = cartao.autor ? `Inspirado em ${cartao.autor}` : '';
  // Mesmo tamanho de letra em todos (48 é o maior que cabe no cartão mais longo);
  // só diminui se um cartão novo não couber
  let tam = 48, linhasT = [], linhas = [], alt = 0;
  for (; tam >= 28; tam -= 2) {
    ctx.font = `700 ${Math.round(tam * 1.08)}px ${FONTE}`;
    linhasT = cartao.titulo ? quebrar(ctx, cartao.titulo, larg) : [];
    ctx.font = `400 ${tam}px ${FONTE}`;
    linhas = quebrar(ctx, cartao.texto, larg);
    alt = linhasT.length * tam * 1.45 + (linhasT.length ? tam * 0.7 : 0) + linhas.reduce((a, l) => a + (l ? tam * 1.42 : tam * 0.6), 0) +
      (inspirado ? tam * 1.5 : 0);
    // Só aceita o tamanho se nenhuma linha ficou com uma palavra sozinha
    const sozinha = [...linhas, ...(linhasT.length > 1 ? linhasT : [])].some(l => l && !/\s/.test(l));
    if (alt <= base - topo && (!sozinha || tam <= 34)) break;
  }
  let y = topo + (base - topo - alt) / 2 + tam;
  ctx.textAlign = 'left';
  ctx.fillStyle = OURO; ctx.font = `700 ${Math.round(tam * 1.08)}px ${FONTE}`;
  for (const l of linhasT) { ctx.fillText(l, xt, y); y += tam * 1.45; }
  if (linhasT.length) y += tam * 0.7;
  ctx.fillStyle = '#ffffff'; ctx.font = `400 ${tam}px ${FONTE}`;
  for (const l of linhas) { if (l) ctx.fillText(l, xt, y); y += l ? tam * 1.42 : tam * 0.6; }
  if (inspirado) {
    ctx.fillStyle = OURO; ctx.font = `italic 400 ${Math.round(tam * 0.8)}px ${FONTE}`;
    ctx.fillText(inspirado, xt, y + tam * 0.5);
  }
  ctx.textAlign = 'center';
  // Selo: quem compartilha está construindo, não precisa já ser aquilo
  ctx.globalAlpha = 0.35; ctx.strokeStyle = OURO; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W / 2 - 120, cy + ch - 112); ctx.lineTo(W / 2 + 120, cy + ch - 112); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = LILAS; ctx.font = `italic 400 34px ${FONTE}`;
  ctx.fillText('Construindo minha nova versão', W / 2, cy + ch - 62);
  // Embaixo, fora do cartão: falcão + ESTILO FALCON + endereço do app
  const logo = await carregarImg('icons/falcon-badge.png');
  if (logo) { sombra(20); ctx.drawImage(logo, W / 2 - 60, 1478, 120, 120); ctx.shadowBlur = 0; }
  sombra(24, 'rgba(245,197,24,0.45)');
  ctx.fillStyle = OURO; ctx.font = `700 66px ${MARCA}`;
  const espaco = 'letterSpacing' in ctx;
  if (espaco) ctx.letterSpacing = '8px';
  // O espaçamento sobra depois da última letra: +4px deixa o nome no centro de verdade
  ctx.fillText('ESTILO FALCON', W / 2 + (espaco ? 4 : 0), 1650);
  if (espaco) ctx.letterSpacing = '0px';
  sombra(12);
  ctx.fillStyle = LILAS; ctx.font = `400 32px ${FONTE}`;
  ctx.fillText('estilo-falcon.web.app', W / 2, 1700);
  ctx.shadowBlur = 0;
  return cv;
}

const comoArquivo = (cv) => new Promise((ok) => cv.toBlob(b => ok(new File([b], 'cartao-falcon.png', { type: 'image/png' })), 'image/png'));

// Compartilhar: menu do celular (WhatsApp, Instagram…) ou, sem ele, baixa a imagem
export async function compartilharCartao(cartao = cartaoDeHoje(), fundo = fundoDoDia()) {
  const arq = await comoArquivo(await desenharCartao(cartao, fundo));
  if (navigator.canShare?.({ files: [arq] })) {
    try { await navigator.share({ files: [arq], text: 'Meu cartão do dia no Estilo Falcon 🦅 estilo-falcon.web.app' }); return 'compartilhado'; }
    catch (e) { if (e?.name === 'AbortError') return 'cancelado'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(arq); a.download = arq.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'baixado';
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 4: MODAL
// ═══════════════════════════════════════════════════════════════
// Abre o cartão de hoje. aoFechar roda quando a pessoa fecha (ex.: o
// convite das mensagens da manhã vem depois).
export async function abrirCartaoDoDia(aoFechar = null) {
  if (document.querySelector('.cartao-dia-ov')) return;
  marcarVisto();
  const cartao = cartaoDeHoje();
  let fundo = fundoDoDia();
  const cv = await desenharCartao(cartao, fundo);
  const ov = document.createElement('div');
  ov.className = 'modal-overlay cartao-dia-ov';
  ov.innerHTML = `
    <div class="cartao-dia-box">
      <div class="cartao-dia-moldura"><div class="cartao-dia-quadro">
        <button class="cartao-dia-seta esq" data-seta="-1" aria-label="Fundo anterior">‹</button>
        <button class="cartao-dia-seta dir" data-seta="1" aria-label="Próximo fundo">›</button>
        <img class="cartao-dia-img" alt="${cartao.rotulo}: ${String(cartao.titulo ? cartao.titulo + ' ' : '').replace(/"/g, '')}${cartao.texto.replace(/"/g, '')}${cartao.autor ? ' Inspirado em ' + cartao.autor : ''}"></div></div>
      <div class="cartao-dia-nome-fundo" data-nome-fundo></div>
      <div class="cartao-dia-btns">
        <button class="btn-primary" data-share>📤 Compartilhar</button>
        <button class="cartao-dia-mais" data-fundo aria-label="Mais opções: escolher fundo, importar imagem, transparente, espelhar foto"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" style="display:block"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg></button>
        <button class="btn-secondary" data-fechar>Fechar</button>
      </div>
    </div>`;
  const imgEl = ov.querySelector('img'), btFundo = ov.querySelector('[data-fundo]');
  const nomeFundo = ov.querySelector('[data-nome-fundo]');
  const mostrar = (canvas) => {
    imgEl.src = canvas.toDataURL('image/png');
    imgEl.classList.toggle('transparente', !!fundo.transparente);   // xadrez atrás pra ver que é transparente
    nomeFundo.textContent = `🖼️ ${fundo.nome}`;
  };
  mostrar(cv);
  nomeFundo.textContent += ' · arraste pro lado pra trocar';
  document.body.appendChild(ov);
  // Botões com a mesma largura do cartão: o ⋯ fica bem no meio dele
  const quadro = ov.querySelector('.cartao-dia-quadro'), btns = ov.querySelector('.cartao-dia-btns');
  const alinhar = () => { const w = quadro.getBoundingClientRect().width; if (w) btns.style.width = `${Math.round(w)}px`; };
  const ro = window.ResizeObserver ? new ResizeObserver(alinhar) : null;
  ro?.observe(quadro); alinhar();
  const fechar = trapModalBack(() => { ro?.disconnect(); ov.remove(); aoFechar?.(); });
  ov.querySelector('[data-fechar]').onclick = () => fechar();
  // Troca só o fundo: setas ‹ › nas laterais ou arrastar o cartão pro lado.
  let trocando = false;
  const trocar = async (passo) => {
    if (trocando) return; trocando = true;
    fundo = proximoFundo(fundo, passo);
    mostrar(await desenharCartao(cartao, fundo));
    trocando = false;
  };
  ov.querySelectorAll('[data-seta]').forEach(b => { b.onclick = () => trocar(Number(b.dataset.seta)); });
  const moldura = ov.querySelector('.cartao-dia-moldura');
  let x0 = null, y0 = null;
  moldura.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  moldura.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) trocar(dx < 0 ? 1 : -1);
  }, { passive: true });
  // Escolher na grade (todas as fotos), importar imagem ou deixar transparente
  btFundo.onclick = () => abrirEscolhaFundo(fundo, async (novo) => {
    fundo = novo; btFundo.disabled = true;
    mostrar(await desenharCartao(cartao, fundo));
    btFundo.disabled = false;
  });
  ov.querySelector('[data-share]').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true;
    const r = await compartilharCartao(cartao, fundo).catch(() => 'erro');
    b.disabled = false;
    if (r === 'baixado') b.textContent = '✅ Imagem salva';
  };
}

// Escolher fundo: importar imagem, transparente, sorteio do dia e a grade de fotos
function abrirEscolhaFundo(atual, aoEscolher) {
  const meu = meuFundo();
  const item = (f) => {
    const mini = miniDoFundo(f);
    return `<button class="cartao-fundos-item${f.id === atual.id ? ' atual' : ''}" data-id="${f.id}">
      ${mini ? `<img loading="lazy" decoding="async" src="${mini}" alt="">` : '<span class="cartao-fundos-noite">🌙</span>'}
      <small>${f.nome}</small></button>`;
  };
  const ov = document.createElement('div');
  ov.className = 'modal-overlay cartao-fundos-ov';
  ov.innerHTML = `
    <div class="cartao-fundos-box">
      <div class="cartao-fundos-topo"><strong>Escolher fundo</strong><button class="cartao-fundos-x" data-x aria-label="Fechar">✕</button></div>
      <div class="cartao-fundos-acoes">
        <button data-importar>📥 Importar imagem</button>
        <button data-id="transparente"${atual.transparente ? ' class="atual"' : ''}>◻️ Transparente</button>
        <button data-id="">🎲 Sorteio do dia</button>
        <button data-espelhar${atual.src ? '' : ' disabled'}${espelhado(atual) ? ' class="atual"' : ''}>↔️ Espelhar foto</button>
      </div>
      <input type="file" accept="image/*" hidden data-arquivo>
      <div class="cartao-fundos-grade">${[...(meu ? [meu] : []), ...FUNDOS].map(item).join('')}</div>
    </div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  ov.querySelector('[data-x]').onclick = () => fechar();
  ov.onclick = (e) => { if (e.target === ov) fechar(); };
  ov.querySelectorAll('[data-id]').forEach(b => {
    b.onclick = () => { const f = escolherFundo(b.dataset.id); fechar(); aoEscolher(f); };
  });
  // Espelhar: vira a foto atual de lado (o falcão olha pro outro lado)
  ov.querySelector('[data-espelhar]').onclick = () => { alternarEspelho(atual); fechar(); aoEscolher(atual); };
  const arq = ov.querySelector('[data-arquivo]');
  ov.querySelector('[data-importar]').onclick = () => arq.click();
  arq.onchange = async () => {
    const file = arq.files?.[0];
    if (!file) return;
    const b = ov.querySelector('[data-importar]');
    b.disabled = true; b.textContent = '⏳ Abrindo…';
    try { const f = await importarFundo(file); fechar(); aoEscolher(f); }
    catch (e) { b.disabled = false; b.textContent = '📥 Importar imagem'; alert(e.message || 'Não deu pra abrir essa imagem.'); }
  };
  ov.querySelector('.cartao-fundos-item.atual')?.scrollIntoView({ block: 'center' });
}

// Na abertura do app: 1× por dia. Devolve true se abriu.
export async function talvezMostrarCartao(aoFechar = null) {
  if (jaViuHoje() || document.querySelector('.modal-overlay')) return false;
  await abrirCartaoDoDia(aoFechar);
  return true;
}
