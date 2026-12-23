// ─── ÍNDICE ──────────────────────────────────────────────────
// Exercícios de cada músculo (Élton, 03/11): a pessoa escolhe o que fez,
// porque nem toda academia tem todo aparelho. `top` = aparece primeiro no
// pop-up; o resto fica em "Ver todos". `al` = jeitos de falar (Pet), sem acento.
// BLOCO 1 — LISTA POR MÚSCULO
// BLOCO 2 — ACHAR EXERCÍCIOS NUM TEXTO
// ─────────────────────────────────────────────────────────────

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: LISTA POR MÚSCULO
// ═══════════════════════════════════════════════════════════════
const E = (nome, al = [], top = false) => ({ nome, al, top });

export const EXERCICIOS = {
  peito: [
    E('Supino reto', ['supino reto', 'supino', 'supino com barra', 'supino reto com barra', 'supino horizontal', 'supino plano', 'bench press'], true),
    E('Supino inclinado', ['supino inclinado', 'supino inclinado com barra', 'supino inclinado com halter', 'supino inclinado com halteres', 'incline press', 'supino inclinado com halter', 'supino inclinado na maquina', 'supino 45', 'supino inclinado 30 graus'], true),
    E('Supino com halteres', ['supino com halter', 'supino com halteres', 'supino halter', 'supino reto com halter', 'supino reto com halteres', 'dumbbell press', 'supino reto halteres', 'supino com dumbbell'], true),
    E('Crucifixo', ['crucifixo', 'crucifixo reto', 'crucifixo com halter', 'crucifixo com halteres', 'crucifixo reto com halteres', 'fly com halteres', 'abertura com halteres'], true),
    E('Crossover', ['crossover', 'cross over', 'cruzamento na polia', 'crossover na polia', 'cross over na polia', 'crucifixo na polia', 'voador na polia', 'cross'], true),
    E('Peck deck (voador)', ['peck deck', 'peckdeck', 'voador', 'fly', 'voador peitoral', 'crucifixo na maquina', 'crucifixo maquina', 'pec deck', 'fly na maquina', 'voador frontal']),
    E('Supino declinado', ['supino declinado', 'supino declinado com barra', 'supino declinado com halteres', 'decline press', 'supino declinado na maquina']),
    E('Crucifixo inclinado', ['crucifixo inclinado', 'crucifixo inclinado com halteres', 'crucifixo inclinado com halter', 'fly inclinado', 'abertura inclinada', 'crucifixo no banco inclinado']),
    E('Supino na máquina', ['supino na maquina', 'supino maquina', 'chest press', 'supino articulado', 'supino reto na maquina', 'supino sentado na maquina', 'chest press maquina']),
    E('Flexão de braço', ['flexao de braco', 'flexao', 'flexoes', 'flexao de bracos', 'apoio de frente', 'push up', 'pushup']),
    E('Paralelas', ['paralela', 'paralelas', 'mergulho na paralela', 'mergulho nas paralelas', 'dips', 'dip', 'paralela para peito', 'mergulho para peito']),
    E('Pullover', ['pullover', 'pull over', 'pullover com halter', 'pullover com halteres', 'pull over com halter', 'pullover deitado']),
    E('Crucifixo declinado', ['crucifixo declinado', 'fly declinado', 'crucifixo no banco declinado']),
  ],
  costas: [
    E('Barra fixa', ['barra fixa', 'barra', 'pull up', 'pullup', 'barra fixa pronada', 'barra fixa supinada', 'chin up', 'graviton', 'barra pegada pronada', 'barra pegada supinada'], true),
    E('Puxada frontal', ['puxada frontal', 'puxada', 'puxada alta', 'pulley', 'pulldown frente', 'puxada pela frente', 'puxada aberta', 'puxada na frente', 'pulldown', 'lat pulldown', 'pulley frente', 'puxada alta pela frente'], true),
    E('Remada curvada', ['remada curvada', 'remada com barra', 'remada curvada com barra', 'remada curvada pronada', 'remada curvada supinada', 'bent over row'], true),
    E('Remada baixa', ['remada baixa', 'remada sentada', 'remada no cabo', 'remada sentada na polia', 'remada baixa no cabo', 'remada baixa com triangulo', 'seated row'], true),
    E('Serrote (remada unilateral)', ['serrote', 'remada unilateral', 'remada com halter', 'remada unilateral com halter', 'remada serrote', 'remada com halter unilateral', 'one arm row'], true),
    E('Remada inclinada', ['remada inclinada', 'remada no banco inclinado', 'remada inclinada com halteres', 'remada no banco', 'remada apoiada', 'remada apoiada no banco', 'remada peito apoiado', 'chest supported row']),
    E('Puxada triângulo', ['puxada triangulo', 'triangulo', 'puxada com triangulo', 'puxada no triangulo', 'puxada pegada fechada', 'puxada fechada', 'puxada neutra', 'pulldown com triangulo', 'puxada frontal com triangulo']),
    E('Remada cavalinho', ['remada cavalinho', 'cavalinho', 't bar', 'remada t', 'remada em t', 'remada no cavalinho', 't bar row']),
    E('Remada na máquina', ['remada na maquina', 'remada maquina', 'remada articulada', 'remada sentada na maquina', 'remada maquina articulada', 'remada hammer', 'remada no aparelho']),
    E('Pulldown braço reto', ['braco reto', 'pullover na polia', 'pulldown com braco reto', 'pulldown braco estendido', 'puxada com braco reto', 'puxada braco estendido', 'straight arm pulldown']),
    E('Levantamento terra', ['levantamento terra', 'terra', 'deadlift', 'terra convencional', 'levantamento terra convencional', 'terra com barra', 'levantamento de terra']),
    E('Hiperextensão lombar', ['hiperextensao', 'extensao lombar', 'lombar', 'hiperextensao lombar', 'banco romano', 'extensao de tronco', 'extensao lombar no banco', 'back extension']),
    E('Puxada supinada', ['puxada supinada', 'puxada com pegada supinada', 'puxada pegada supinada', 'puxada invertida', 'pulldown supinado']),
    E('Puxada atrás', ['puxada atras', 'puxada por tras', 'puxada nuca', 'puxada atras da nuca', 'puxada pela nuca']),
    E('Remada unilateral na polia', ['remada unilateral na polia', 'remada unilateral no cabo', 'remada na polia unilateral']),
    E('Remada', ['remada']),   // genérico: quando a pessoa fala só "remada"
  ],
  ombros: [
    E('Desenvolvimento com halteres', ['desenvolvimento com halter', 'desenvolvimento com halteres', 'desenvolvimento', 'desenvolvimento sentado com halteres', 'desenvolvimento de ombros com halteres', 'shoulder press'], true),
    E('Elevação lateral', ['elevacao lateral', 'lateral', 'elevacao lateral com halteres', 'elevacao lateral com halter', 'elevacao lateral na polia', 'abducao de ombros', 'lateral raise', 'elevacao lateral unilateral', 'elevacao lateral sentado', 'elevacao lateral na maquina'], true),
    E('Elevação frontal', ['elevacao frontal', 'frontal', 'elevacao frontal com halteres', 'elevacao frontal com halter', 'elevacao frontal com barra', 'elevacao frontal com anilha', 'front raise'], true),
    E('Desenvolvimento militar', ['desenvolvimento militar', 'militar', 'desenvolvimento com barra', 'desenvolvimento militar com barra', 'desenvolvimento em pe', 'overhead press', 'press militar'], true),
    E('Crucifixo invertido', ['crucifixo invertido', 'voador invertido', 'peck deck invertido', 'posterior de ombro', 'crucifixo inverso', 'voador inverso', 'peck deck inverso', 'elevacao posterior', 'reverse fly']),
    E('Desenvolvimento na máquina', ['desenvolvimento na maquina', 'desenvolvimento maquina', 'desenvolvimento articulado', 'desenvolvimento no aparelho', 'desenvolvimento sentado na maquina', 'shoulder press maquina']),
    E('Arnold press', ['arnold', 'arnold press', 'desenvolvimento arnold', 'press arnold', 'desenvolvimento rotativo']),
    E('Face pull', ['face pull', 'facepull', 'puxada para o rosto', 'puxada na face', 'puxada para a testa', 'face pull na corda']),
    E('Remada alta', ['remada alta', 'remada alta com barra', 'remada alta com halteres', 'remada alta na polia', 'remada vertical', 'upright row']),
  ],
  trapezio: [
    E('Encolhimento com halteres', ['encolhimento com halter', 'encolhimento com halteres', 'encolhimento', 'encolhimento de ombros com halteres', 'encolhimento de ombros', 'shrug', 'encolhimento de trapezio', 'dumbbell shrug'], true),
    E('Encolhimento com barra', ['encolhimento com barra', 'encolhimento de ombros com barra', 'encolhimento barra', 'encolhimento de trapezio com barra', 'shrug com barra', 'barbell shrug'], true),
    E('Encolhimento na máquina', ['encolhimento na maquina', 'encolhimento maquina', 'encolhimento no smith', 'encolhimento no aparelho', 'encolhimento na polia']),
    E('Caminhada do fazendeiro', ['farmer', 'caminhada do fazendeiro', 'farmer walk', 'farmers walk', 'farmer carry', 'caminhada com halteres', 'caminhada com peso', 'passeio do fazendeiro']),
  ],
  biceps: [
    E('Rosca direta', ['rosca direta', 'rosca direto', 'rosca com barra', 'rosca na barra', 'rosca barra', 'rosca direta com barra', 'rosca direta barra reta', 'rosca biceps com barra', 'barbell curl', 'flexao de cotovelo com barra'], true),
    E('Rosca direta com halteres', ['rosca direta com halteres', 'rosca direta com halter', 'rosca direto com halteres', 'rosca direto com halter', 'rosca com halteres', 'rosca com halter'], true),
    E('Rosca alternada', ['rosca alternada', 'alternada', 'rosca alternada com halteres', 'rosca alternada com halter', 'rosca biceps alternada'], true),
    E('Rosca martelo', ['rosca martelo', 'martelo', 'rosca martelo com halteres', 'rosca martelo com halter', 'hammer curl', 'rosca neutra'], true),
    E('Rosca inclinada', ['rosca inclinada', 'rosca inclinada com halteres', 'rosca inclinada com halter', 'rosca no banco inclinado'], true),
    E('Rosca Scott', ['rosca scott', 'scott', 'rosca scott com barra', 'rosca scott com halter', 'rosca no banco scott', 'preacher curl'], true),
    // (23/12, Élton) martelo também se faz no banco Scott
    E('Rosca martelo no Scott', ['rosca martelo no scott', 'martelo no scott', 'rosca martelo scott', 'martelo scott', 'rosca scott martelo', 'scott martelo', 'rosca scott com martelo', 'rosca martelo no banco scott', 'martelo no banco scott', 'rosca scott com pegada neutra', 'rosca scott pegada neutra', 'hammer preacher curl']),
    E('Rosca concentrada', ['rosca concentrada', 'concentrada', 'rosca concentrada com halter', 'concentration curl', 'rosca concentrada sentado']),
    E('Rosca na polia', ['rosca na polia', 'rosca no cabo', 'rosca polia', 'rosca direta na polia', 'rosca no pulley', 'rosca pulley', 'rosca biceps na polia', 'cable curl', 'rosca na polia baixa']),
    E('Rosca W', ['rosca w', 'barra w', 'rosca com barra w', 'rosca barra w', 'rosca direta com barra w', 'rosca direta barra w', 'ez bar curl']),
    E('Rosca inversa', ['rosca inversa', 'rosca pronada', 'rosca invertida', 'rosca com pegada pronada', 'reverse curl']),
    E('Rosca 21', ['rosca 21', 'rosca vinte e um', 'rosca vinte e uma']),
    E('Rosca', ['rosca']),     // genérico
  ],
  triceps: [
    E('Tríceps na polia com barra', ['triceps na polia', 'triceps pulley', 'triceps polia', 'triceps barra', 'pulley de triceps', 'triceps na polia com barra', 'triceps na polia com a barra', 'triceps polia com barra', 'triceps pulley com barra', 'triceps com barra', 'triceps com a barra', 'triceps na barra', 'triceps de barra', 'polia com barra', 'pulley com barra', 'extensao de triceps na polia', 'extensao de triceps na polia com barra', 'extensao de cotovelo na polia', 'triceps pushdown', 'pushdown', 'triceps puxada', 'triceps no pulley', 'triceps no cabo', 'triceps no cabo com barra', 'triceps pulley barra reta', 'triceps barra v', 'triceps com barra v'], true),
    E('Tríceps na polia com corda', ['triceps corda', 'triceps na corda', 'corda', 'triceps na polia com corda', 'triceps na polia com a corda', 'triceps polia com corda', 'triceps pulley com corda', 'triceps com corda', 'triceps com a corda', 'triceps de corda', 'polia com corda', 'pulley com corda', 'extensao de triceps na polia com corda', 'extensao de triceps com corda', 'triceps pushdown com corda', 'pushdown com corda', 'triceps no cabo com corda', 'triceps pulley corda'], true),
    E('Tríceps testa', ['triceps testa', 'testa', 'triceps testa com barra', 'triceps testa com barra w', 'triceps testa com halteres', 'extensao de triceps deitado', 'skull crusher', 'rosca testa'], true),
    // Élton, 18/11: "tríceps testa na polia" é outro exercício (deitado, puxando o cabo)
    E('Tríceps testa na polia', ['triceps testa na polia', 'testa na polia', 'triceps testa no cabo', 'testa no cabo', 'triceps testa na polia com barra', 'triceps testa na polia com corda', 'triceps testa no crossover', 'extensao de triceps deitado na polia', 'triceps testa polia']),
    // (23/12, Élton) em pé, de costas pra polia, puxando o cabo por cima da cabeça
    E('Tríceps testa em pé na polia', ['triceps testa em pe na polia', 'triceps testa de pe na polia', 'triceps testa na polia em pe', 'triceps testa na polia de pe', 'testa em pe na polia', 'testa de pe na polia', 'testa na polia em pe', 'testa na polia de pe', 'triceps testa em pe no cabo', 'triceps testa em pe com corda', 'triceps testa em pe na polia com corda']),
    E('Tríceps francês', ['triceps frances', 'frances', 'triceps frances com halter', 'triceps frances com halteres', 'extensao de triceps acima da cabeca', 'extensao de triceps sentado', 'triceps overhead', 'triceps frances na polia'], true),
    E('Mergulho no banco', ['mergulho no banco', 'triceps banco', 'triceps no banco', 'mergulho entre bancos', 'triceps mergulho', 'tricep dips', 'dips no banco']),
    E('Tríceps coice', ['triceps coice', 'coice', 'kickback', 'triceps coice com halter', 'triceps coice na polia', 'extensao de triceps unilateral curvado']),
    E('Supino fechado', ['supino fechado', 'supino com pegada fechada', 'supino pegada fechada', 'close grip']),
    E('Tríceps unilateral na polia', ['triceps unilateral', 'triceps unilateral na polia', 'triceps invertido', 'triceps supinado', 'triceps pegada invertida', 'triceps na polia unilateral']),
    E('Tríceps na máquina', ['triceps na maquina', 'triceps maquina', 'triceps articulado', 'mergulho na maquina', 'triceps no aparelho']),
    E('Flexão diamante', ['flexao diamante', 'flexao fechada', 'flexao de braco fechada', 'flexao com maos juntas', 'diamond push up']),
  ],
  abdomen: [
    E('Abdominal', ['abdominal', 'crunch', 'abdominal supra', 'abdominal reto', 'abdominal no solo', 'crunch abdominal', 'abdominal tradicional', 'abdominal curto', 'abdominal na maquina'], true),
    E('Prancha', ['prancha', 'prancha abdominal', 'prancha frontal', 'prancha isometrica', 'plank', 'isometria abdominal', 'prancha com cotovelos'], true),
    E('Elevação de pernas', ['elevacao de pernas', 'elevacao de perna', 'elevacao de pernas na barra', 'elevacao de pernas suspenso', 'abdominal na barra', 'leg raise'], true),
    E('Abdominal infra', ['abdominal infra', 'infra', 'abdominal inferior', 'infra abdominal', 'abdominal infra no banco', 'abdominal infra no solo', 'elevacao de quadril no solo', 'reverse crunch']),
    E('Abdominal oblíquo', ['abdominal obliquo', 'obliquo', 'obliquos', 'abdominal lateral', 'abdominal cruzado', 'obliquo cruzado', 'abdominal obliquo no solo', 'russian twist', 'rotacao russa', 'giro russo']),
    E('Abdominal na polia', ['abdominal na polia', 'abdominal no cabo', 'abdominal ajoelhado na polia', 'abdominal na corda', 'abdominal no pulley', 'cable crunch']),
    E('Roda abdominal', ['roda abdominal', 'rodinha', 'rodinha abdominal', 'roda de abdominal', 'ab wheel', 'rolinho abdominal']),
    E('Prancha lateral', ['prancha lateral', 'side plank', 'prancha de lado']),
    E('Abdominal bicicleta', ['abdominal bicicleta', 'abdominal bike', 'bicicleta no solo', 'bicycle crunch']),
    E('Abdominal canivete', ['abdominal canivete', 'canivete', 'v up', 'abdominal em v']),
    E('Abdominal remador', ['abdominal remador', 'remador abdominal', 'remador no solo']),
    E('Escalador', ['escalador', 'mountain climber']),
  ],
  gluteo: [
    E('Elevação pélvica', ['elevacao pelvica', 'pelvica', 'hip thrust', 'elevacao pelvica com barra', 'elevacao de quadril', 'ponte com barra'], true),
    E('Glúteo na polia', ['gluteo na polia', 'gluteo no cabo', 'coice na polia', 'extensao de quadril na polia', 'gluteo kickback na polia', 'coice de gluteo na polia'], true),
    E('Abdutora', ['abdutora', 'abducao', 'cadeira abdutora', 'maquina abdutora', 'abducao de quadril', 'abdutor', 'cadeira de abducao'], true),
    E('Agachamento sumô', ['agachamento sumo', 'sumo', 'agachamento sumo com halter', 'agachamento sumo com halteres', 'agachamento sumo com kettlebell', 'sumo squat', 'agachamento afastado', 'agachamento com pernas afastadas']),
    E('Glúteo 4 apoios', ['quatro apoios', '4 apoios', 'gluteo quatro apoios', 'gluteo 4 apoios', 'coice quatro apoios', 'coice 4 apoios', 'extensao de quadril em quatro apoios', 'gluteo de quatro', 'gluteo caneleira', 'gluteo com caneleira']),
    E('Ponte', ['ponte', 'ponte de gluteo', 'ponte gluteo', 'elevacao pelvica no solo', 'glute bridge', 'ponte unilateral']),
    E('Glúteo na máquina', ['gluteo na maquina', 'gluteo maquina', 'coice na maquina', 'extensao de quadril na maquina', 'gluteo no aparelho']),
  ],
  quadriceps: [
    E('Agachamento livre', ['agachamento livre', 'agachamento', 'agachamento livre com barra', 'agachamento com barra', 'agachamento back squat', 'back squat', 'squat', 'agachamento costas', 'agachamento com barra nas costas'], true),
    E('Leg press', ['leg press', 'leg', 'leg press 45', 'leg 45', 'leg press horizontal', 'prensa de pernas', 'leg press inclinado'], true),
    E('Cadeira extensora', ['cadeira extensora', 'extensora', 'extensao de joelhos', 'extensora de pernas', 'leg extension', 'cadeira extensora unilateral'], true),
    E('Afundo (passada)', ['afundo', 'passada', 'avanco', 'avanco com halteres', 'passada com halteres', 'lunge', 'afundo com halteres', 'avanco caminhando', 'avanco com barra', 'passada com barra', 'afundo estatico', 'lunge com halteres'], true),
    E('Hack', ['hack machine', 'hack', 'agachamento hack', 'hack squat', 'hack agachamento', 'agachamento no hack']),
    E('Agachamento no Smith', ['agachamento no smith', 'smith', 'agachamento smith', 'agachamento na barra guiada', 'barra guiada', 'smith machine']),
    E('Agachamento búlgaro', ['agachamento bulgaro', 'bulgaro', 'bulgaro com halteres', 'afundo bulgaro', 'agachamento bulgaro com halteres', 'agachamento unilateral no banco', 'bulgarian split squat', 'split squat']),
    E('Agachamento goblet', ['goblet', 'agachamento goblet', 'agachamento com halter', 'agachamento com halter na frente', 'agachamento com kettlebell', 'goblet squat', 'agachamento taca']),
    E('Agachamento frontal', ['agachamento frontal', 'agachamento frontal com barra', 'front squat', 'agachamento com barra na frente']),
    E('Subida no banco', ['subida no banco', 'subida no step', 'step up', 'subida na caixa', 'subida no caixote']),
    E('Adutora', ['adutora', 'cadeira adutora', 'maquina adutora', 'aducao de quadril', 'aducao', 'adutor']),
    E('Agachamento sissy', ['sissy', 'agachamento sissy', 'sissy squat']),
  ],
  posterior: [
    E('Mesa flexora', ['mesa flexora', 'flexora deitada', 'flexora', 'flexao de joelhos deitado', 'mesa flexora deitada', 'leg curl'], true),
    E('Cadeira flexora', ['cadeira flexora', 'flexora sentada', 'flexao de joelhos sentado', 'flexora sentado'], true),
    E('Stiff', ['stiff', 'stiff com barra', 'stiff com halteres', 'levantamento terra stiff', 'terra stiff', 'stiff com pernas estendidas', 'levantamento terra com pernas estendidas'], true),
    E('Terra romeno', ['terra romeno', 'levantamento terra romeno', 'romeno', 'rdl', 'romanian deadlift', 'stiff romeno']),
    E('Flexora em pé', ['flexora em pe', 'flexora de pe', 'cadeira flexora em pe', 'flexao de joelho em pe', 'flexora unilateral em pe', 'flexora em pe unilateral', 'flexora na polia']),
    E('Good morning', ['good morning', 'flexao de quadril com barra', 'good morning com barra']),
    E('Stiff unilateral', ['stiff unilateral', 'stiff com uma perna', 'terra unilateral', 'stiff em uma perna']),
  ],
  panturrilha: [
    E('Panturrilha em pé', ['panturrilha em pe', 'gemeos em pe', 'panturrilha na maquina', 'elevacao de panturrilha em pe', 'gemeos em pe na maquina', 'panturrilha no smith', 'flexao plantar em pe'], true),
    E('Panturrilha sentado', ['panturrilha sentado', 'panturrilha sentada', 'gemeos sentado', 'elevacao de panturrilha sentado', 'flexao plantar sentado', 'panturrilha no banco'], true),
    E('Panturrilha no leg press', ['panturrilha no leg', 'panturrilha no leg press', 'panturrilha no leg press 45', 'gemeos no leg', 'gemeos no leg press', 'flexao plantar no leg press']),
    E('Panturrilha unilateral', ['panturrilha unilateral', 'panturrilha com uma perna', 'panturrilha no step', 'gemeos unilateral']),
  ],
};

// Nome técnico (Élton, 04/11): o Pet grava o técnico com o popular junto,
// "Extensão de tríceps deitado (tríceps testa)". O `nome` continua sendo a
// chave (treinos antigos e a conta por exercício não mudam).
export const TECNICO = {
  'Crossover': 'Crucifixo na polia',
  'Peck deck (voador)': 'Crucifixo na máquina',
  'Paralelas': 'Mergulho nas paralelas',
  'Remada baixa': 'Remada sentada na polia',
  'Serrote (remada unilateral)': 'Remada unilateral com halter',
  'Remada cavalinho': 'Remada em T',
  'Puxada triângulo': 'Puxada com pegada neutra',
  'Pulldown braço reto': 'Pulldown com braços estendidos',
  'Hiperextensão lombar': 'Extensão de tronco no banco romano',
  'Desenvolvimento militar': 'Desenvolvimento com barra em pé',
  'Arnold press': 'Desenvolvimento Arnold',
  'Face pull': 'Puxada na polia para o rosto',
  'Rosca martelo': 'Rosca com pegada neutra',
  'Rosca martelo no Scott': 'Rosca Scott com pegada neutra',
  'Tríceps na polia com barra': ['Extensão de tríceps na polia com barra', 'tríceps pulley'],
  'Tríceps na polia com corda': ['Extensão de tríceps na polia com corda', 'tríceps corda'],
  'Tríceps testa': 'Extensão de tríceps deitado',
  'Tríceps testa na polia': ['Extensão de tríceps deitado na polia', 'tríceps testa na polia'],
  'Tríceps testa em pé na polia': ['Extensão de tríceps em pé na polia', 'tríceps testa em pé na polia'],
  'Tríceps francês': 'Extensão de tríceps acima da cabeça',
  'Tríceps coice': 'Extensão de tríceps unilateral curvado',
  'Supino fechado': 'Supino com pegada fechada',
  'Tríceps unilateral na polia': ['Extensão de tríceps unilateral na polia', 'tríceps unilateral'],
  'Tríceps na máquina': ['Extensão de tríceps na máquina', 'tríceps máquina'],
  'Flexão diamante': 'Flexão de braço com mãos juntas',
  'Abdominal': 'Abdominal supra',
  'Abdominal infra': 'Abdominal invertido',
  'Roda abdominal': 'Rolamento abdominal com roda',
  'Abdominal canivete': 'Abdominal em V',
  'Glúteo na polia': 'Extensão de quadril na polia',
  'Abdutora': 'Abdução de quadril na máquina',
  'Glúteo 4 apoios': 'Extensão de quadril em quatro apoios',
  'Ponte': 'Elevação pélvica no solo',
  'Glúteo na máquina': 'Extensão de quadril na máquina',
  'Cadeira extensora': 'Extensão de joelhos na cadeira',
  'Hack': 'Agachamento no hack',
  'Adutora': 'Adução de quadril na máquina',
  'Mesa flexora': 'Flexão de joelhos deitado',
  'Cadeira flexora': 'Flexão de joelhos sentado',
  'Flexora em pé': 'Flexão de joelho em pé',
  'Stiff': 'Levantamento terra stiff',
  'Good morning': 'Flexão de quadril com barra',
  'Panturrilha em pé': 'Flexão plantar em pé',
  'Panturrilha sentado': 'Flexão plantar sentado',
  'Panturrilha no leg press': 'Flexão plantar no leg press',
  'Panturrilha unilateral': 'Flexão plantar unilateral',
};
const _min = (s) => s.charAt(0).toLowerCase() + s.slice(1);
export function nomeExibido(nome) {
  const pop = String(nome || '').replace(/\s*\(.*\)$/, '');
  // [técnico, popular curto] quando o técnico já contém o nome popular
  const [t, p = pop] = [].concat(TECNICO[nome] || []);
  return t ? `${t} (${_min(p)})` : pop;
}

// Nome genérico ("Rosca", "Remada"): só serve pro Pet quando a pessoa não diz qual
export const GENERICOS = new Set(['Rosca', 'Remada']);

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: ACHAR EXERCÍCIOS NUM TEXTO (já sem acento e em minúsculas)
// ═══════════════════════════════════════════════════════════════
// [{ m, nome, ini, fim }] na ordem do texto. O jeito de falar mais longo
// ganha ("remada inclinada" e não "remada"; "puxada frontal" e não "frontal").
const _ALIAS = Object.entries(EXERCICIOS).flatMap(([m, lista]) => lista.flatMap(e => e.al.map(a => ({ a, m, nome: e.nome }))))
  .sort((x, y) => y.a.length - x.a.length);
export function acharExercicios(t) {
  const achados = [];
  const livre = (i, f) => !achados.some(x => i < x.fim && f > x.ini);
  for (const { a, m, nome } of _ALIAS) {
    const re = new RegExp(`(^|[^a-z0-9])(${a.replace(/ /g, '\\s+')})(?=$|[^a-z0-9])`, 'g');
    let r;
    while ((r = re.exec(t))) {
      const ini = r.index + r[1].length, fim = ini + r[2].length;
      if (livre(ini, fim)) achados.push({ m, nome, ini, fim });
    }
  }
  return achados.sort((x, y) => x.ini - y.ini);
}
