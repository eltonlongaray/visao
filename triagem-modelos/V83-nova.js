// (16/12) VERSÃO EM TESTE: página PREMIUM da Alê — /triagem/V83?modelo=nova&teste=1
// Quando aprovar: copiar pro V83.js.
// (28/11) NO AR: página de vendas (Sessão única x Tratamentos → agenda). Triagem completa guardada: ?modelo=completa
// ═══════════════════════════════════════════════════════════════
// MODELO DE TRIAGEM — Alê (Espaço Viver) · agenda V83
// Abre em /triagem/V83. Pra outra profissional: copie este arquivo como
// triagem-modelos/<slug-da-agenda>.js e troque os dados. O motor (triagem.html) não muda.
// Os SERVIÇOS e PREÇOS vêm da agenda dela no Falcon (os nomes aqui têm que bater).
// ═══════════════════════════════════════════════════════════════

// === BLOCO 1: QUEM É E VISUAL ===
window.TRIAGEM = {
  titulo: "Triagem",
  profissional: {
    nome: "Alê",
    negocio: "Espaço Viver",
    endereco: "R. Ramiro Barcelos, 1982 · sala 202 · Floresta · Porto Alegre",
    whatsapp: "5551986073198"
  },
  cores: { principal: "#8B6FA0", clara: "#EEE7F3", fundo: "#F8F5FA", tinta: "#4E3B5A" },
  // Preço de Black: o da agenda vale até o prazo; depois sobe pro "depois"
  precos: {
    prazo: "31/12", ate: "2026-12-31",
    nome: "Black December",   // (02/12) promoção do mês: mesmos preços da Black, vale pra quem agenda até 31/12
    semDepois: true,   // (25/11) só "Preço da Black: R$ X" — o preço de depois confundia ("só posso agendar até 30/11?")
    // preço de Black (até o prazo) — se não tiver aqui, vale o preço da agenda
    black: { "Esculpe Detox": 597, "Deusa Grega": 197 },
    depois: { "Sessão para celulite": 140, "Drenagem linfática": 150, "Esculpe Detox": 747, "Deusa Grega": 227, "Pacote Deusa Grega": 997, "Liberação miofascial": 180, "Massagem desportiva": 140,
      "Pacote Massagem terapêutica": 699, "Pacote Liberação miofascial": 829,
      "Pacote Sessão para celulite": 649, "Pacote Drenagem linfática": 559, "Pacote Tratamento para manchas": 699,
      "Pacote Sessão de LED": 559, "Pacote Massagem desportiva": 599, "Pacote Limpeza de pele": 569 }
  },

  // (25/11) caixa em destaque acima do "Escolher meu horário" (só durante a Black)
  avisoAgendar: [
    "📅 Preço de Black December pra quem agenda até 31/12.",
    "💳 Tu não paga nada agora. Paga só no dia, depois do atendimento.",
  ],

  // "Serviços que também me interessam": o que oferecer pra cada incômodo (nomes da agenda)
  interessesPor: {
    "Celulite": ["Sessão para celulite", "Drenagem linfática", "Deusa Grega – Modela / Reduz Medida / Pele Porcelana", "Esculpe Detox – Desincha / Elimina Toxinas / Modela"],
    "Flacidez": ["Deusa Grega – Modela / Reduz Medida / Pele Porcelana", "Sessão para celulite", "Drenagem linfática"],
    "Gordura localizada / medidas": ["Esculpe Detox – Desincha / Elimina Toxinas / Modela", "Deusa Grega – Modela / Reduz Medida / Pele Porcelana", "Drenagem linfática"],
    "Inchaço e retenção": ["Drenagem linfática", "Esculpe Detox – Desincha / Elimina Toxinas / Modela"],
    "Manchas": ["Tratamento para manchas", "Limpeza de pele"],
    "Acne, cravos, pele oleosa e/ou porosa": ["Limpeza de pele", "Tratamento para manchas"],
    "Dores e tensão": ["Massagem terapêutica", "Liberação miofascial", "Sessão de LED (anti-inflamatória)", "Massagem desportiva localizada"],
    "Estrias": ["Deusa Grega – Modela / Reduz Medida / Pele Porcelana", "Sessão para celulite"],
    "Ansiedade e estresse": ["Massagem relaxante"],
    "Quero só relaxar": ["Massagem relaxante"]
  },

  // Google Ads (conta Espaço Viver 845-725-3405, tag AW-18575065829).
  // (25/11) o AW-11325048329 antigo NÃO era desta conta → 0 conversões. Agora a conversão
  // "Enviar formulário de lead" conta quando a cliente manda nome e WhatsApp na triagem.
  googleTag: "GTM-N48CWL3C",
  googleAds: "AW-18575065829",
  conversao: "AW-18575065829/W_elCMTFtbgdEOWFpJlF", // "Enviar formulário de lead" (triagem enviada)

  // Depoimentos reais de clientes (WhatsApp, 19/11/2026). "chaves": palavras que ligam
  // o depoimento ao que a pessoa respondeu/à indicação. "destaque": aparece na abertura.
  // "img": print real do WhatsApp recortado (triagem-modelos/depoimentos/V83/), como nos da Larissa.
  depoimentos: [
    { nome: "Tici", servico: "Massagem modeladora", destaque: true, img: "tici.jpg", wh: [738, 742],
      chaves: ["celulite", "flacidez", "gordura", "medida", "modela", "deusa", "esculpe"],
      texto: "Queria deixar registrado o excelente resultado que tive com as massagens modeladoras que fiz com a Alê. Resultado visível em algumas semanas. Além de profissional, é uma pessoa maravilhosa, que passa confiança e tranquilidade nos atendimentos. Super recomendo." },
    { nome: "Andrea", servico: "Massagem abdominal", img: "andrea.jpg", wh: [738, 562],
      chaves: ["inchaço", "inchaco", "retenção", "abdom", "drenagem", "esculpe", "detox"],
      texto: "Venho aqui, com muita satisfação, agradecer e parabenizar a Alexandra: as sessões de massagem abdominal tiveram, sim, resultados satisfatórios. Parabéns pelo profissionalismo e dedicação." },
    { nome: "Rosangela", servico: "Massagem", img: "rosangela.jpg?v=2", wh: [738, 605],
      chaves: ["dor", "perna", "tensão", "tensao", "terapêutica", "terapeutica", "drenagem"],
      texto: "O que posso falar da Alexandra: uma ótima profissional. Eu estive num período de muitas dores nas pernas e a massagem dela foi uma maravilha. Hoje não sinto nada de dor nas pernas. Vale muito a pena fazer massagem com ela, trabalha muito bem." },
    { nome: "Adronilda", servico: "Massagem terapêutica", img: "adronilda.jpg", wh: [738, 709],
      chaves: ["dor", "tensão", "tensao", "miofascial", "terapêutica", "terapeutica", "desportiva"],
      texto: "Muito obrigada pelos teus atendimentos. Minha fase aguda já se foi. Tu tens mãos e instrumentos maravilhosos. Super recomendo teu trabalho." },
  ],
  // (28/11) 1ª TELA = VITRINE: a cliente já marca o que quer (preço na hora) → nome e WhatsApp → agenda.
  // "Me ajuda a escolher" leva pra triagem ENXUTA (perguntasRapidas). A completa: ?modelo=completa
  ofertas: {
    eyebrow: "Black December · até 31/12",
    titulo: "Drenagem, celulite e medidas 💜",   // (06/12) drenagem é a busca que mais traz clique no Google
    texto: "Preço de Black December pra quem agenda até 31/12. Tu só paga depois do atendimento.",
    depoisDaPromo: { eyebrow: "", texto: "Tu só paga depois do atendimento." },   // (06/12) de 01/01 em diante some o Black December
    itens: [
      { grupo: "sessao", nome: "Drenagem linfática", rot: "Drenagem linfática", sub: "45 min",
        desc: "Massagem leve, com movimentos suaves, pra aliviar o inchaço e a retenção de líquido. Boa pra quem sente as pernas pesadas ou o corpo inchado." },
      { grupo: "sessao", nome: "Sessão para celulite", rot: "Sessão para celulite", sub: "45 min",
        desc: "45 min focados na celulite, com blends de óleos essenciais e cremes naturais. Bom pra começar e sentir o resultado." },
      { grupo: "sessao", nome: "Deusa Grega", rot: "Deusa Grega", sub: "1h15 · celulite e estrias",
        desc: "Massagem com óleos e cremes naturais pra celulite e estrias: modela, reduz medida e deixa a pele lisinha." },
      { grupo: "tratamento", nome: "Pacote Drenagem linfática", rot: "Drenagem linfática", sub: "5 sessões",
        desc: "5 sessões de 45 min pra cuidar do inchaço e da retenção com continuidade, em vez de uma vez só." },
      { grupo: "tratamento", nome: "Esculpe Detox", rot: "Esculpe Detox", sub: "5 sessões (avaliação + 4)",
        desc: "5 sessões de 45 min, com avaliação inicial (já com massagem), acompanhamento e avaliação final: desincha, elimina toxinas e modela. Ótimo quando a celulite vem junto com inchaço e gordura localizada." },
      { grupo: "tratamento", nome: "Pacote Deusa Grega", rot: "Deusa Grega", sub: "5 sessões",
        desc: "As 5 sessões da Deusa Grega, com medidas e acompanhamento da tua evolução. É o que dá mais resultado na celulite e nas estrias." },
      { grupo: "tratamento", nome: "Pacote Sessão para celulite", rot: "Sessão para celulite", sub: "5 sessões",
        desc: "5 sessões de 45 min focadas na celulite, com blends de óleos essenciais e cremes naturais, pra ver a diferença na pele." },
    ],
    // (28/11) landing direta: toca em "Agendar" e vai pra agenda; a triagem completa vem DEPOIS de agendar
    direto: true,
    // (16/12) PÁGINA PREMIUM: vídeo dela, quem é, atendimento, resultados; preço só depois de nome + WhatsApp (pop-up)
    premium: {
      eyebrow: "Espaço Viver · Floresta, Porto Alegre",
      titulo: "Celulite, inchaço e medidas|com um cuidado de verdade",   // | = quebra de linha
      lead: "Massagens com óleos essenciais e cremes naturais, num atendimento individual feito por uma terapeuta habilitada no Método Esculpe Detox.",
      video: "/midia/V83/apresentacao.mp4?v=3", capa: "/midia/V83/apresentacao-capa.jpg?v=3",
      cta: "Ver os cuidados",
      retrato: "/midia/V83/retrato.jpg?v=4",
      sobre: { nome: "Alexandra (Alê)", cargo: "Terapeuta e especialista em estética natural",
        itens: ["Habilitada no Método Esculpe Detox", "Blends de óleos naturais próprios", "Atendimento individual, com avaliação e acompanhamento"] },
      atendTit: "Como é o atendimento",
      atendSub: "Movimentos firmes e cuidadosos, com cremes e óleos naturais.",
      clipes: [
        { src: "/midia/V83/atend-1.mp4", capa: "/midia/V83/atend-1-capa.jpg", alt: "Massagem modeladora no abdômen" },
        { src: "/midia/V83/atend-2.mp4", capa: "/midia/V83/atend-2-capa.jpg", alt: "Modelagem" },
        { src: "/midia/V83/atend-3.mp4", capa: "/midia/V83/atend-3-capa.jpg", alt: "Drenagem" },
      ],
      espaco: [],   // fotos do espaço: chegam amanhã
      resultados: { tit: "Resultados", sub: "Clientes reais, com acompanhamento.", video: "/midia/V83/resultados.mp4", capa: "/midia/V83/resultados-capa.jpg" },
      servicosTit: "Qual desses cuidados te interessa?",
      // (16/12) textos da página com cara de landing
      landing: {
        navBotao: "Agendar",
        selos: ["Tu só paga depois do atendimento", "Atendimento individual", "Óleos e cremes naturais"],
        frase: "Cada corpo tem o seu tempo. Com constância e um toque cuidadoso, o resultado aparece.",
        sobreTit: "Oi, eu sou a Alê",
        sobreTexto: "Sou terapeuta e especialista em estética natural e convencional. Trabalho com massagens, limpeza de pele e tratamentos para redução de medidas, sempre buscando resultado com segurança e muito carinho.",
        trataTit: "O que eu cuido",
        trata: [
          ["Celulite e flacidez", "Blends de óleos naturais que eu mesma preparo, aplicados com massagem modeladora."],
          ["Inchaço e retenção", "Drenagem com movimentos suaves pra aliviar o corpo e as pernas pesadas."],
          ["Medidas", "Tratamentos de 5 sessões, com medidas e acompanhamento da tua evolução."],
          ["Um momento só teu", "Pequenos momentos de autocuidado podem transformar o teu dia a dia."],
        ],
        perguntas: [
          ["Quando eu pago?", "Só no dia, depois do atendimento. Pra agendar tu não paga nada."],
          ["Onde fica o Espaço Viver?", "Na R. Ramiro Barcelos, 1982, sala 202, no bairro Floresta, em Porto Alegre."],
          ["Quanto tempo dura a sessão?", "A maioria dura 45 minutos. A Deusa Grega dura 1h15."],
          ["Sessão única ou tratamento?", "A sessão única é pra começar e sentir o resultado. Nos tratamentos de 5 sessões eu acompanho tua evolução e o resultado fica mais visível."],
          ["Nunca fiz massagem. Posso começar?", "Pode. Se quiser, me chama no WhatsApp antes e eu te explico como é a sessão."],
          ["Os produtos são naturais?", "Sim. Uso óleos essenciais, cremes naturais e blends que eu mesma preparo."],
        ],
        finalTit: "Teu cuidado começa|com um horário",
        finalTexto: "Escolhe o cuidado, marca o dia e paga só depois do atendimento.",
      },
      popup: {
        titulo: "Quero te conhecer melhor 💜",
        textoValor: "Te mostro o preço agora e guardo teu contato pra te ajudar a escolher, se precisar.",
        textoAgendar: "Pra eu te reconhecer quando tu chegar.",
        botaoValor: "Ver o preço", botaoAgendar: "Escolher meu horário",
        rodape: "Teu número fica só comigo.",
      },
    },
    grupos: { sessao: { tit: "Sessão única", sub: "Pra começar e sentir o resultado" },
              tratamento: { tit: "Tratamentos de 5 sessões", sub: "Veja resultado já na primeira sessão" } },
    lead: "Massagens com óleos essenciais e cremes naturais, no Espaço Viver, em Porto Alegre.",
    comoFunciona: [
      ["Escolhe teu cuidado", "Sessão única ou tratamento, e o dia e horário que ficam melhor pra ti."],
      ["Confirma no meu WhatsApp", "Ao agendar, tu vai direto pro meu WhatsApp pra confirmar o horário e tirar qualquer dúvida."],
      ["Vem pro Espaço Viver", "R. Ramiro Barcelos, 1982, sala 202, em Porto Alegre."],
      ["Paga só depois", "Tu paga no dia, depois do atendimento. Nada agora."],
    ],
    depoTitulo: "O que minhas clientes dizem 💜",
    // (10/12) quem quer perguntar antes de marcar (ex.: nunca fez massagem) — textos aprovados pelo Elton
    duvida: {
      // (10/12) sem link em cada card — o Elton preferiu só o botão do bloco "Nunca fez massagem?"
      msg: "Oi, Alê! Tenho interesse em {item} e queria tirar uma dúvida antes de agendar.",
      titulo: "Nunca fez massagem ou ficou com dúvida?",
      texto: "Me chama no WhatsApp antes de agendar. Eu te explico como é a sessão e te ajudo a escolher.",
      botao: "💬 Falar com a Alê no WhatsApp",
      msgGeral: "Oi, Alê! Vi tua página e queria tirar uma dúvida antes de agendar.",
    },
    // (10/12) destaque pela busca (?utm_term={keyword} no anúncio): pedaço da busca → card que sobe com o selo
    destaque: { selo: "✨ Comece por aqui",
      por: { drenag: "Drenagem linfática", celulit: "Sessão para celulite", modelad: "Deusa Grega", estria: "Deusa Grega", inchac: "Drenagem linfática", detox: "Esculpe Detox" } },
  },
  triagemDepois: "/triagem/V83?modelo=completa&depois=1",
  perguntasRapidas: ["incomodo", "regiao", "dor_onde", "dor_tipo", "objetivo", "saude"],

  intro: {
    eyebrow: "Cuidado sob medida",
    titulo: "Oi! 💜",
    texto: [
      "Antes de agendar, umas perguntinhas rápidas (2 min) pra eu entender teu caso e te indicar o cuidado certo.",
      "Depois tu escolhe teu horário, e tuas respostas chegam no meu WhatsApp, onde tu já pode tirar qualquer dúvida."
    ],
    rodape: ""
  },

  // === BLOCO 2: PERGUNTAS (uma por tela; "mostrarSe" faz a pergunta aparecer só quando faz sentido) ===
  perguntas: [
    { id: "incomodo", grupo: "Sobre ti", tipo: "multi", curto: "Incômodo",
      q: "O que mais te incomoda hoje?", ajuda: "Pode marcar mais de uma.",
      ops: [
        { v: "Celulite", icone: "🍑" }, { v: "Estrias", icone: "〰️" }, { v: "Flacidez", icone: "🤍" }, { v: "Gordura localizada / medidas", icone: "📏" },
        { v: "Inchaço e retenção", icone: "💧" }, { v: "Manchas", icone: "🌗" }, { v: "Acne, cravos, pele oleosa e/ou porosa", icone: "🌸" },
        { v: "Dores e tensão", icone: "💆" }, { v: "Ansiedade e estresse", icone: "🌙" }, { v: "Queda de cabelo", icone: "💇" },
        { v: "Quero só relaxar", icone: "🕯️" }
      ] },
    { id: "regiao", grupo: "Sobre ti", tipo: "multi", curto: "Região",
      q: "Em qual parte do corpo?", ajuda: "Pode marcar mais de uma.",
      mostrarSe: { campo: "incomodo", algumDe: ["Celulite", "Estrias", "Flacidez", "Gordura localizada / medidas", "Inchaço e retenção"] },
      ops: [{ v: "Bumbum" }, { v: "Coxas" }, { v: "Culote" }, { v: "Barriga" }, { v: "Braços" }, { v: "Costas" }] },
    { id: "dor_onde", grupo: "Sobre a dor", tipo: "multi", curto: "Onde dói",
      q: "Onde tu sente dor?", ajuda: "Pode marcar mais de uma.",
      mostrarSe: { campo: "incomodo", algumDe: ["Dores e tensão"] },
      ops: [{ v: "Pescoço e ombros" }, { v: "Costas e lombar" }, { v: "Pernas" }, { v: "Joelhos, mãos ou outras articulações" }, { v: "Pés (esporão, calos)" }] },
    { id: "dor_tipo", grupo: "Sobre a dor", tipo: "unica", curto: "Tipo de dor",
      q: "Como é essa dor?",
      mostrarSe: { campo: "incomodo", algumDe: ["Dores e tensão"] },
      ops: [
        { v: "Músculo travado, tensão", icone: "🪢" },
        { v: "Dor na articulação (artrose)", icone: "🦴" },
        { v: "Esporão ou calos", icone: "🦶" },
        { v: "Depois de treino ou esforço", icone: "🏃‍♀️" }
      ] },
    { id: "tempo", grupo: "Sobre ti", tipo: "unica", curto: "Há quanto tempo",
      q: "Há quanto tempo isso te incomoda?",
      // só quando tem queixa física (a do emocional é a pergunta "tempo_sentindo")
      mostrarSe: { campo: "incomodo", algumDe: ["Celulite", "Estrias", "Flacidez", "Gordura localizada / medidas", "Inchaço e retenção", "Manchas", "Acne, cravos, pele oleosa e/ou porosa", "Dores e tensão", "Queda de cabelo"] },
      ops: [{ v: "Menos de 6 meses" }, { v: "De 6 meses a 2 anos" }, { v: "Mais de 2 anos" }] },
    { id: "antes", grupo: "Sobre ti", tipo: "unica", curto: "Tratamento antes",
      q: "Já fez algum tratamento pra isso?",
      // não aparece quando ela marcou só "Quero só relaxar" (não tem "isso" pra tratar)
      mostrarSe: { campo: "incomodo", algumDe: ["Celulite", "Estrias", "Flacidez", "Gordura localizada / medidas", "Inchaço e retenção", "Manchas", "Acne, cravos, pele oleosa e/ou porosa", "Dores e tensão", "Queda de cabelo", "Ansiedade e estresse"] },
      ops: [{ v: "Nunca fiz" }, { v: "Sim, mas não tive resultado" }, { v: "Sim, tive resultado e quero manter" }] },
    // Emocional (20/11, Élton): sempre DEPOIS da parte do corpo/dor, qualquer que seja a ordem
    // em que ela marcou. Sem "Ansiosa"/"Estressada": ela já disse isso na primeira tela.
    // No fim, ansiedade de lado vira "Quer cuidar disso também?" + produto em destaque em "casa".
    { id: "emocional", grupo: "Como tu está", tipo: "multi", curto: "Como tem se sentido",
      q: "Como tu tem te sentido, além da ansiedade e do estresse?", ajuda: "Pode marcar mais de uma.",
      mostrarSe: { campo: "incomodo", algumDe: ["Ansiedade e estresse"] },
      exclusivas: ["Só isso"],
      ops: [{ v: "Cansada, sem energia" }, { v: "Dormindo mal" }, { v: "Triste, desanimada" }, { v: "Só isso" }],
      avisos: [{ se: "Triste, desanimada", texto: "Obrigada por confiar em mim 💜 Os atendimentos ajudam a cuidar de ti e complementam, mas não substituem, o acompanhamento com psicólogo ou médico." }] },
    // Sem ansiedade marcada (20/11, Élton): o mesmo card, com ansiedade e estresse incluídos
    { id: "emocional_geral", grupo: "Como tu está", tipo: "multi", curto: "Como tem se sentido",
      q: "Como tu vem te sentindo ultimamente?", ajuda: "Pode marcar mais de uma.",
      mostrarSe: { campo: "incomodo", nenhumDe: ["Ansiedade e estresse"] },
      exclusivas: ["Tô bem, tranquila"],
      ops: [{ v: "Ansiosa" }, { v: "Estressada" }, { v: "Cansada, sem energia" }, { v: "Dormindo mal" }, { v: "Triste, desanimada" }, { v: "Tô bem, tranquila" }],
      avisos: [{ se: "Triste, desanimada", texto: "Obrigada por confiar em mim 💜 Os atendimentos ajudam a cuidar de ti e complementam, mas não substituem, o acompanhamento com psicólogo ou médico." }] },
    // Tempo do emocional (20/11, Élton): uma pergunta de tempo pro corpo, outra pra como ela se sente
    { id: "tempo_sentindo", grupo: "Como tu está", tipo: "unica", curto: "Há quanto tempo se sente assim",
      q: "Há quanto tempo tu vem te sentindo assim?",
      // só quando ela marcou ansiedade/estresse como queixa no começo (Élton: só celulite não repete)
      mostrarSe: { campo: "incomodo", algumDe: ["Ansiedade e estresse"] },
      ops: [{ v: "Menos de 6 meses" }, { v: "De 6 meses a 2 anos" }, { v: "Mais de 2 anos" }] },
    { id: "objetivo", grupo: "O que tu busca", tipo: "unica", curto: "Objetivo",
      q: "O que tu busca agora?",
      ops: [
        { v: "Resultado pra uma data (verão, festa, viagem)", icone: "📅" },
        { v: "Cuidar de mim com constância", icone: "🦋" },
        { v: "Experimentar uma sessão primeiro", icone: "✨" }
      ] },
    { id: "pele", grupo: "Tua pele", tipo: "multi", curto: "Pele e cabelo",
      // ocultarSe: a opção some se ela já marcou isso no começo (não pergunta duas vezes)
      q: "E a tua pele, tem algo que te incomoda?", ajuda: "Assim eu já cuido disso também. Pode marcar mais de uma.",
      exclusivas: ["Nada disso"],
      ops: [
        { v: "Manchas ou melasma", icone: "🌗", ocultarSe: ["Manchas"] }, { v: "Espinhas", icone: "🌸", ocultarSe: ["Acne, cravos, pele oleosa e/ou porosa"] }, { v: "Cravos e poros abertos", icone: "🔍", ocultarSe: ["Acne, cravos, pele oleosa e/ou porosa"] },
        { v: "Oleosidade", icone: "💧", ocultarSe: ["Acne, cravos, pele oleosa e/ou porosa"] }, { v: "Ressecamento", icone: "🏜️" }, { v: "Olheiras", icone: "👁️" },
        { v: "Flacidez no rosto", icone: "✨" }, { v: "Queda de cabelo", icone: "💇", ocultarSe: ["Queda de cabelo"] }, { v: "Nada disso" }
      ] },
    { id: "saude", grupo: "Tua segurança", tipo: "multi", curto: "Saúde",
      q: "Algo que eu precise saber sobre tua saúde?", ajuda: "É pra eu cuidar de ti com segurança.",
      exclusivas: ["Nada disso"],
      ops: [{ v: "Estou gestante" }, { v: "Tenho varizes ou já tive trombose" }, { v: "Tenho alergia a algum óleo" }, { v: "Uso marcapasso" }, { v: "Nada disso" }],
      avisos: [
        { se: "Estou gestante", texto: "Tudo bem! Alguns tratamentos são adaptados na gestação — eu avalio contigo antes de começar." },
        { se: "Tenho varizes ou já tive trombose", texto: "Obrigada por avisar. Eu avalio com cuidado na primeira conversa antes de qualquer técnica." },
        { se: "Uso marcapasso", texto: "Obrigada por avisar. Alguns aparelhos não são indicados — eu escolho as técnicas certas pra ti." }
      ] },

    // === CUIDADO EM CASA (aprovado 15/11): necessidades, sem mostrar produto; o catálogo vem depois ===
    { id: "casa", grupo: "Pra continuar em casa", tipo: "multi", curto: "Cuidar em casa",
      q: "No atendimento eu uso óleos essenciais e cremes naturais",
      destaque: ["E tu pode levar pra casa pra continuar ou iniciar um novo tratamento.", "O que te interessa? Pode marcar mais de uma."],
      exclusivas: ["Não tenho interesse no momento"],
      // O que combina com o que ela marcou no começo sobe pro topo com selo
      combina: {
        "Espinhas, cravos e pele oleosa": ["Acne, cravos, pele oleosa e/ou porosa", "Espinhas", "Cravos e poros abertos", "Oleosidade"],
        "Manchas na axila e virilha": ["Manchas"],
        "Olheiras e bolsas nos olhos": ["Olheiras"],
        "Pele seca": ["Ressecamento"],
        "Queda e falhas no cabelo ou barba": ["Queda de cabelo"],
        "Celulite, gordura e inchaço": ["Celulite", "Flacidez", "Gordura localizada / medidas", "Inchaço e retenção"],
        "Estrias": ["Estrias"],
        "Ansiedade, estresse e sono": ["Ansiedade e estresse", "Quero só relaxar", "Dormindo mal", "Ansiosa", "Estressada"]
      },
      ops: [
        { v: "Espinhas, cravos e pele oleosa", icone: "🌸" },
        { v: "Manchas na axila e virilha", icone: "🌗" },
        { v: "Olheiras e bolsas nos olhos", icone: "👁️" },
        { v: "Pele seca", icone: "🏜️" },
        { v: "Limpeza do rosto", icone: "🧼" },
        { v: "Lábios ressecados", icone: "💋" },
        { v: "Foliculite e pelos encravados", icone: "🪒" },
        { v: "Queda e falhas no cabelo ou barba", icone: "💇" },
        { v: "Celulite, gordura e inchaço", icone: "🍑" },
        { v: "Estrias", icone: "〰️" },
        { v: "Ansiedade, estresse e sono", icone: "🌙" },
        { v: "Outro", icone: "✍️", outro: true },
        { v: "Não tenho interesse no momento" }
      ] },
    { id: "catalogo", grupo: "Pra continuar em casa", tipo: "unica", curto: "Catálogo",
      q: "Quer receber um catálogo com os produtos selecionados pra ti?",
      ajuda: "Assim tu faz tua encomenda sempre que sentir necessidade. 📦 Pedidos em até 7 dias úteis, pra retirar no espaço.",
      ops: [{ v: "Sim, quero o catálogo" }, { v: "Agora não" }] }
  ],

  // Produtos reais da Alê por necessidade da pergunta "casa" (vão no resumo do WhatsApp pra ela montar o catálogo)
  produtosPor: {
    "Espinhas, cravos e pele oleosa": ["Folico", "Óleo de Melaleuca roll-on", "Hidrolato de melaleuca", "Hidrolato de gerânio"],
    "Manchas na axila e virilha": ["Clarea"],
    "Olheiras e bolsas nos olhos": ["Creme para área dos olhos"],
    "Pele seca": ["Blend Pele Seca"],
    "Limpeza do rosto": ["Espuma de limpeza facial"],
    "Lábios ressecados": ["Blend Protetor Labial", "Blend Revitalização Labial"],
    "Foliculite e pelos encravados": ["Blend Combate Foliculite", "Folico"],
    "Queda e falhas no cabelo ou barba": ["Blend Anti Queda"],
    "Celulite, gordura e inchaço": ["Blend Xô Celulite", "Hidrolato de alecrim do campo"],
    "Estrias": ["Maestria"],
    "Ansiedade, estresse e sono": ["Hidrolato de lavanda", "Água floral de verbena", "Hidrolato de capim-limão"]
  },

  // Descrição curta de cada tratamento quando a cliente escolhe entre opções (resultado)
  descricoes: {
    "Deusa Grega": "1h15 pra celulite e estrias, com óleos e cremes naturais: modela, reduz medida e deixa a pele lisinha. Pode ser uma sessão avulsa ou o tratamento, com medidas e acompanhamento da tua evolução.",
    "Esculpe Detox": "5 sessões de 45 min, com avaliação inicial (já com massagem), acompanhamento e avaliação final: desincha, elimina toxinas e modela. Ótimo quando a celulite vem junto com inchaço e gordura localizada.",
    "Sessão para celulite": "45 min focados na celulite, com blends de óleos essenciais e cremes naturais. Bom pra começar e sentir o resultado.",
    "Drenagem linfática": "45 min pra tirar o inchaço e a retenção de líquido.",
    "Limpeza de pele": "Limpeza profunda pra tratar a acne, os cravos e a oleosidade."
  },

  // Vitrine de blends desligada (15/11): o cuidado em casa virou a pergunta "casa" + catálogo
  vitrine: null,
  // Sem o card "Serviços que também me interessam" no resultado (15/11)
  mostrarInteresses: false,

  // === BLOCO 4: INDICAÇÃO (regra simples: a primeira que bater vale) ===
  // A indicação segue o PRIMEIRO incômodo que a pessoa marcou (é o que mais incomoda)
  // Toda queixa marcada aparece no resultado: se nenhum serviço dela está na indicação/opções/extras,
  // entra o primeiro de "interessesPor" como "Quer cuidar disso também?" (gestante não recebe Deusa/Esculpe)
  indicacao(r) {
    const ind = this._indicacaoBase(r);
    const gestante = (r.saude || []).includes("Estou gestante");
    const base = n => String(n || "").split(" – ")[0].split(" (")[0];
    const tem = new Set([ind.servico, ...(ind.opcoes || []), ...(ind.extras || []).map(e => e.servico)].map(base));
    const extras = [...(ind.extras || [])];
    const porque = {
      "Celulite": "Tu também marcou celulite: dá pra cuidar disso no atendimento também.",
      "Estrias": "Tu também marcou estrias: a Deusa Grega cuida delas no atendimento.",
      "Flacidez": "Tu também marcou flacidez: dá pra trabalhar a firmeza da pele no atendimento.",
      "Gordura localizada / medidas": "Tu também marcou gordura localizada: dá pra modelar e reduzir medida.",
      "Inchaço e retenção": "Tu também marcou inchaço: a drenagem tira a retenção de líquido.",
      "Manchas": "Tu também marcou manchas: dá pra clarear no atendimento também.",
      "Acne, cravos, pele oleosa e/ou porosa": "Tu também marcou acne e pele oleosa: dá pra tratar isso no atendimento também.",
      "Dores e tensão": "Tu também contou que sente dores e tensão: dá pra soltar isso no mesmo atendimento.",
      "Ansiedade e estresse": "Tu também contou que anda com ansiedade e estresse: uma massagem relaxante ajuda a desacelerar."
    };
    for (const q of (r.incomodo || []).slice(1)) {
      const lista = (this.interessesPor[q] || []).filter(n => !(gestante && /^(Deusa|Esculpe)/.test(n)));
      if (!lista.length || lista.some(n => tem.has(base(n)))) continue;
      extras.push({ servico: lista[0], titulo: base(lista[0]), porque: porque[q] || "" });
      tem.add(base(lista[0]));
    }
    return { ...ind, extras };
  },
  _indicacaoBase(r) {
    const inc = r.incomodo || [];
    const saude = (r.saude || []).filter(x => x !== "Nada disso");
    const aviso = saude.length ? "Como tu me contou algo sobre tua saúde, a primeira sessão começa com uma avaliação pra eu escolher as técnicas certas pra ti." : "";
    const experimentar = r.objetivo === "Experimentar uma sessão primeiro";
    const principal = inc[0];
    const pele = r.pele || [];
    const acne = principal !== "Acne, cravos, pele oleosa e/ou porosa" &&
      (inc.includes("Acne, cravos, pele oleosa e/ou porosa") || pele.includes("Espinhas") || pele.includes("Cravos e poros abertos"));
    // Extra que a cliente pode somar (ex.: espinhas → tratamento de acne)
    const extras = acne ? [{ servico: "Limpeza de pele", titulo: "Tratamento de acne", porque: "Tu contou que tem espinhas: dá pra cuidar disso também." }] : [];
    // O que ela marcou em "casa" também vira sugestão de serviço pra somar no atendimento
    const porCasa = {
      "Espinhas, cravos e pele oleosa": { servico: "Limpeza de pele", titulo: "Tratamento de acne", porque: "Tu marcou espinhas e pele oleosa: dá pra tratar isso no atendimento também." },
      "Limpeza do rosto": { servico: "Limpeza de pele", porque: "Limpeza profunda pra deixar tua pele renovada." },
      "Manchas na axila e virilha": { servico: "Tratamento para manchas", porque: "Tu marcou manchas: dá pra clarear no atendimento também." },
      "Celulite, gordura e inchaço": { servico: "Sessão para celulite", porque: "Tu marcou celulite e gordura: dá pra cuidar disso no atendimento também." },
      "Estrias": { gestanteNao: true, servico: "Deusa Grega – Modela / Reduz Medida / Pele Porcelana", titulo: "Deusa Grega", porque: "Tu marcou estrias: a Deusa Grega cuida delas no atendimento." },
      "Ansiedade, estresse e sono": { servico: "Massagem relaxante", porque: "Tu marcou ansiedade e sono: uma massagem relaxante ajuda a desacelerar." }
    };
    // Queixas "de outro assunto" (ex.: ansiedade junto com celulite): não viram pergunta,
    // viram sugestão pra somar no fim
    const grupoDe = { "Celulite": "corpo", "Estrias": "corpo", "Flacidez": "corpo", "Gordura localizada / medidas": "corpo", "Inchaço e retenção": "corpo",
      "Manchas": "pele", "Acne, cravos, pele oleosa e/ou porosa": "pele", "Dores e tensão": "dor", "Ansiedade e estresse": "mente", "Quero só relaxar": "mente" };
    const porOutroAssunto = {
      "Ansiedade e estresse": { servico: "Massagem relaxante", porque: "Tu também contou que anda com ansiedade e estresse: uma massagem relaxante ajuda a desacelerar." },
      "Dores e tensão": { servico: "Massagem terapêutica", porque: "Tu também contou que sente dores e tensão: dá pra soltar isso no mesmo atendimento." },
      "Manchas": { servico: "Tratamento para manchas", porque: "Tu também marcou manchas: dá pra clarear no atendimento também." },
      "Inchaço e retenção": { servico: "Drenagem linfática", porque: "Tu também marcou inchaço: a drenagem tira a retenção de líquido." }
    };
    // Marcou ansiosa/estressada/dormindo mal na tela "como tu vem te sentindo" → massagem relaxante no fim
    const sentiu = (r.emocional_geral || []).filter(x => ["Ansiosa", "Estressada", "Dormindo mal"].includes(x));
    if (sentiu.length && principal !== "Ansiedade e estresse" && principal !== "Quero só relaxar")
      extras.push({ servico: "Massagem relaxante", porque: "Tu contou que anda " + sentiu.map(x => x.toLowerCase()).join(" e ") + ": uma massagem relaxante ajuda a desacelerar." });
    for (const q of inc.slice(1)) {
      const e = porOutroAssunto[q];
      if (e && grupoDe[q] !== grupoDe[principal] && !extras.some(x => x.servico === e.servico)) extras.push(e);
    }
    const gestante = (r.saude || []).includes("Estou gestante");
    for (const c of (r.casa || [])) { const e = porCasa[c]; if (e && !(gestante && e.gestanteNao) && !extras.some(x => x.servico === e.servico)) extras.push(e); }
    const DEUSA = "Deusa Grega – Modela / Reduz Medida / Pele Porcelana", ESCULPE = "Esculpe Detox – Desincha / Elimina Toxinas / Modela";
    const corpo = ["Celulite", "Estrias", "Flacidez", "Gordura localizada / medidas"];
    if (corpo.includes(principal)) {
      // Gordura + "experimentar" (20/11, Élton): não indica o Esculpe (pacote) → Deusa Grega avulsa
      const servico = principal === "Gordura localizada / medidas" ? (experimentar ? DEUSA : ESCULPE)
        : (experimentar && principal === "Celulite") ? "Sessão para celulite" : DEUSA;
      return { servico, opcoes: [DEUSA, ESCULPE, "Sessão para celulite"], extras,
        porque: "Separei os tratamentos que cuidam disso. Já deixei marcado o que mais combina com o que tu me contou, mas tu pode escolher outro:", aviso };
    }
    if (principal === "Inchaço e retenção") return { servico: experimentar ? "Drenagem linfática" : ESCULPE, opcoes: [ESCULPE, "Drenagem linfática"], extras,
      porque: "Pra desinchar e eliminar o que o corpo está retendo. Escolhe o que combina mais contigo:", aviso };
    if (principal === "Dores e tensão") {
      const t = r.dor_tipo;
      if (t === "Dor na articulação (artrose)" || t === "Esporão ou calos")
        return { servico: "Sessão de LED (anti-inflamatória)", porque: "A luz de LED ajuda a aliviar a dor e a inflamação em casos como artrose, esporão e calos.", junto: "Massagem terapêutica nas áreas de tensão", extras, aviso };
      if (t === "Depois de treino ou esforço") return { servico: "Massagem desportiva localizada", porque: "Pra recuperar o músculo depois do esforço e soltar o que travou.", junto: "Sessão de LED pra desinflamar", extras, aviso };
      return { servico: "Massagem terapêutica", porque: "Pra soltar a tensão, destravar o músculo e aliviar a dor.", junto: "Liberação miofascial nos pontos mais travados", extras, aviso };
    }
    if (principal === "Ansiedade e estresse")
      return { servico: "Massagem relaxante", porque: "Um momento pra desacelerar o corpo e a mente.", extras, aviso };
    if (principal === "Manchas") return { servico: "Tratamento para manchas", porque: "Clareamento com blends e técnicas pra uniformizar a pele.", junto: "Teu blend personalizado pra continuar em casa", extras, aviso };
    if (principal === "Acne, cravos, pele oleosa e/ou porosa") return { servico: "Limpeza de pele", porque: "Limpeza profunda pra controlar a oleosidade e cuidar da acne.", junto: "Teu blend personalizado pra continuar em casa", extras, aviso };
    // Queda (20/11, Élton): "Tratamento anti-queda", valor a combinar com a Alê. Se ela cadastrar esse
    // serviço na agenda (pode ser sem preço), a cliente agenda; senão o botão vai pro WhatsApp dela.
    if (principal === "Queda de cabelo") return { servico: "Tratamento anti-queda", porque: "Pra fortalecer os fios e cuidar da causa da queda. O valor a gente combina direto, conforme o teu caso.", extras, aviso };
    return { servico: "Massagem relaxante", porque: "Um momento só seu pra desacelerar.", extras, aviso };
  },

  // === BLOCO 5: BLEND PERSONALIZADO (junta tudo que a pessoa marcou num blend só dela) ===
  blendPersonalizadoDesligado(r) {
    const focos = {
      "Manchas ou melasma": ["rosto", "clareamento das manchas"], "Espinhas": ["rosto", "controle da acne"],
      "Cravos e poros abertos": ["rosto", "limpeza dos poros"], "Oleosidade": ["rosto", "controle da oleosidade"],
      "Ressecamento": ["rosto", "hidratação profunda"], "Olheiras": ["rosto", "suavizar as olheiras"],
      "Flacidez no rosto": ["rosto", "firmeza da pele"], "Queda de cabelo": ["cabelo", "fortalecer os fios"],
      "Celulite": ["corpo", "ativar a circulação na celulite"], "Flacidez": ["corpo", "firmeza do corpo"],
      "Gordura localizada / medidas": ["corpo", "modelar as medidas"], "Inchaço e retenção": ["corpo", "desinchar"],
      "Ansiedade e estresse": ["calma", "calma e sono melhor"], "Manchas": ["rosto", "clareamento das manchas"],
      "Acne, cravos, pele oleosa e/ou porosa": ["rosto", "controle da acne"]
    };
    const marcados = [...(r.incomodo || []), ...(r.pele || [])].filter(x => focos[x]);
    if (!marcados.length) return null;
    const areas = [...new Set(marcados.map(x => focos[x][0]))];
    const para = [...new Set(marcados.map(x => focos[x][1]))];
    const nomes = { rosto: "Blend Facial Personalizado", corpo: "Blend Corporal Personalizado", cabelo: "Blend Capilar Personalizado", calma: "Blend Calma Personalizado" };
    const icones = { rosto: "🌸", corpo: "🍑", cabelo: "🌿", calma: "🕯️" };
    return {
      nome: areas.length === 1 ? nomes[areas[0]] : "Blend Personalizado da Alê",
      icone: areas.length === 1 ? icones[areas[0]] : "🌿",
      para,
      porque: "Feito sob medida por mim, com os óleos certos pro que tu me contou. Eu preparo o teu frasco e te explico como usar em casa."
    };
  },

  resultado: { titulo: "Achei o cuidado certo pra ti" }
};
