// ═══════════════════════════════════════════════════════════════
// VISÃO · Textos legais (Termos + Privacidade)
// Centralizados aqui pra reaproveitar nas telas /termos, /privacidade
// e no modal de aceite.
// IMPORTANTE: ao alterar conteúdo legal, incrementar TERMS_VERSION
// em lgpd-consentimentos.js pra forçar re-aceite.
// ═══════════════════════════════════════════════════════════════
// ─── ÍNDICE ──────────────────────────────────────────────────
// Arquivo único: Exporta textos completos dos Termos de Uso e Política de Privacidade
// ─────────────────────────────────────────────────────────────

export const VIGENCIA = '25 de dezembro de 2026';   // Termos
export const CONTATO_DPO = 'elton.longaray483@gmail.com';
export const RESPONSAVEL = 'Élton de Oliveira Longaray';


// ═══════════════════════════════════════════════════════════════
// TERMOS DE USO
// ═══════════════════════════════════════════════════════════════
export const TERMOS_HTML = `
  <h1>Termos de Uso · Falcon</h1>
  <p class="legal-meta">Publicados em 18 de dezembro de 2026 · Valem a partir de ${VIGENCIA}</p>

  <h2>1. O que é o Falcon</h2>
  <p>
    O Falcon é um aplicativo para organizar a sua rotina, a sua saúde, o seu
    dinheiro e o seu negócio.
  </p>

  <h2>2. Cadastro e Conta</h2>
  <ul>
    <li>Você deve ter pelo menos <strong>18 anos</strong> pra usar o Falcon.</li>
    <li>Você é responsável pela veracidade dos dados que cadastrar.</li>
    <li>Você é responsável pela segurança do seu e-mail e senha. Não compartilhe sua senha com terceiros.</li>
    <li>Se desconfiar de acesso indevido, troque sua senha imediatamente.</li>
  </ul>

  <h2>3. Uso permitido</h2>
  <p>
    Você pode usar o Falcon na sua vida pessoal e no seu negócio. Não é permitido
    revender o acesso nem emprestar a sua conta. Se você guarda dados de clientes,
    é responsável por ter autorização deles e por usar esses dados conforme a lei.
  </p>
  <p>É proibido:</p>
  <ul>
    <li>Tentar acessar dados de outros usuários ou burlar a autenticação.</li>
    <li>Copiar, redistribuir ou fazer engenharia reversa do código do app.</li>
    <li>Usar o app pra qualquer atividade ilegal.</li>
  </ul>

  <h2>4. Planos e pagamento</h2>
  <p>
    O Falcon tem planos pagos. O preço e o que está incluído aparecem antes da
    contratação. Você pode cancelar quando quiser e continua usando até o fim do
    período já pago. Se contratou pela internet, pode desistir em até 7 dias e
    receber o dinheiro de volta. Se o preço mudar, avisamos com pelo menos 30 dias
    de antecedência. Quem usa uma conta gratuita só passa a pagar se contratar um
    plano.
  </p>

  <h2>5. Conteúdo do usuário</h2>
  <p>
    Todo conteúdo que você cadastra no app (atividades, reflexões, rotinas) é seu.
    Você nos concede apenas o necessário pra exibir esse conteúdo pra você mesmo
    e gerar os gráficos/insights do app.
  </p>

  <h2>6. Disponibilidade do serviço</h2>
  <p>
    O Falcon é oferecido <strong>"como está"</strong>. Não garantimos disponibilidade
    100% do tempo nem ausência de bugs. Em caso de manutenção ou falhas, faremos
    o possível pra resolver rapidamente, mas não nos responsabilizamos por perdas
    de dados decorrentes de problemas técnicos ou força maior.
  </p>

  <h2>7. Encerramento</h2>
  <p>
    Você pode encerrar sua conta a qualquer momento pela tela de Ajustes do app
    ("Excluir minha conta"). Após o encerramento, todos os seus dados são
    removidos do nosso banco.
  </p>
  <p>
    Reservamo-nos o direito de suspender contas que violem estes Termos,
    com aviso prévio quando possível.
  </p>

  <h2>8. Alterações nos Termos</h2>
  <p>
    Podemos atualizar estes Termos a qualquer momento. Mudanças relevantes
    serão comunicadas com pelo menos <strong>7 dias de antecedência</strong>
    e exigirão novo aceite na próxima entrada do app.
  </p>

  <h2>9. Lei e Foro</h2>
  <p>
    Estes Termos seguem as leis brasileiras (Marco Civil da Internet, LGPD e
    Código de Defesa do Consumidor quando aplicável). Foro eleito: comarca de
    Porto Alegre/RS.
  </p>

  <h2>10. Contato</h2>
  <p>
    Para dúvidas, sugestões ou exercer seus direitos:
    <a href="mailto:${CONTATO_DPO}">${CONTATO_DPO}</a>
  </p>
`;


// ═══════════════════════════════════════════════════════════════
// POLÍTICA DE PRIVACIDADE
// ═══════════════════════════════════════════════════════════════
// Mesmo texto da página pública /privacidade.html (a que o Google e a Meta leem):
// mudou aqui, mude lá.
export const PRIVACIDADE_HTML = `
  <h1>Política de Privacidade · Falcon</h1>
  <p class="legal-meta">Publicada em 18 de dezembro de 2026 · Vale a partir de 25 de dezembro de 2026 · Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018)</p>

  <div>
    <strong>Em poucas palavras</strong>
    <ul>
      <li>O que você guarda no Falcon é seu.</li>
      <li>Não vendemos seus dados e não usamos o que você guarda para mostrar anúncio a você.</li>
      <li>Contas do Google, da Meta e do Mercado Pago só são ligadas se você quiser, e você desliga quando quiser.</li>
      <li>Você pode pedir para apagar tudo.</li>
    </ul>
  </div>

  <h2>1. Quem cuida dos dados</h2>
  <p>O responsável é <strong>Élton de Oliveira Longaray</strong>, criador do Falcon (Estilo Falcon), que também responde pelos pedidos sobre privacidade: <a href="mailto:elton.longaray483@gmail.com">elton.longaray483@gmail.com</a>.</p>

  <h2>2. O que o Falcon guarda</h2>
  <h3>Sua conta</h3>
  <p>E-mail e, se você informar, nome, apelido, foto, data de nascimento e WhatsApp. Entrando com o Google, recebemos dele seu nome, e-mail e foto.</p>
  <h3>Sua rotina e sua saúde</h3>
  <p>Tarefas, compromissos, sono, água, treinos, peso, medidas, fotos de evolução, reflexões, desafios e mensagens do chat. Dados de saúde são sensíveis pela lei: só guardamos o que você registra, com a sua autorização.</p>
  <h3>Seu dinheiro e seu negócio</h3>
  <p>Ganhos, gastos, saldos que você informa, clientes, serviços, vendas, agenda, fichas de atendimento e campanhas.</p>
  <h3>Dados técnicos</h3>
  <p>A sessão de login, o endereço que permite enviar avisos ao seu aparelho e suas preferências. Sua digital e seu rosto nunca saem do celular: quem confere é o próprio aparelho.</p>

  <h2>3. Para que usamos</h2>
  <ul>
    <li>Fazer o app funcionar: mostrar sua rotina, sua agenda, suas contas e seus resultados.</li>
    <li>Enviar os avisos que você ligou.</li>
    <li>Responder ao que você pede ao assistente.</li>
    <li>Dar suporte e falar com você, quando você informa um contato.</li>
    <li>Melhorar o app e cumprir a lei.</li>
  </ul>
  <p>Usamos esses dados com base na sua autorização, no contrato de uso do app e nas obrigações da lei.</p>

  <h2>4. Contas que você pode conectar</h2>
  <p>Nenhuma é obrigatória. A conexão é feita na página da própria empresa, e o Falcon nunca vê a sua senha.</p>

  <h3>Google Ads</h3>
  <p>Lemos a lista das suas contas de anúncio, as campanhas, os textos dos anúncios, as buscas bloqueadas e os resultados (valor gasto, saldo, exibições, cliques e contatos). Serve para mostrar suas campanhas dentro do Falcon.</p>

  <h3>Google Drive</h3>
  <p>Usado para guardar, no seu próprio Drive, os vídeos dos desafios. O Falcon só enxerga os arquivos que ele mesmo criou. O resto do seu Drive fica fora do nosso alcance.</p>

  <h3>Regras do Google</h3>
  <p>O uso e a transferência, pelo Falcon, de informações recebidas das APIs do Google seguem a <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener">Política de Dados do Usuário dos Serviços de API do Google</a>, incluindo os requisitos de Uso Limitado. Não usamos esses dados para publicidade nem para treinar inteligência artificial, e não os vendemos.</p>

  <h3>Meta (Facebook e Instagram)</h3>
  <p>Lemos a lista das suas contas de anúncio, as campanhas e os resultados (valor gasto, alcance, cliques, conversas, cadastros e em qual rede o anúncio apareceu). Serve para mostrar suas campanhas dentro do Falcon. Não lemos suas mensagens, seus amigos nem suas publicações pessoais.</p>

  <h3>Mercado Pago</h3>
  <p>Lemos os valores que entram e saem, a data, a forma de pagamento e a descrição, para montar seu extrato. Se você usa a rifa, o Falcon também gera a cobrança Pix que os participantes pagam direto na sua conta. O Falcon não retira nem transfere o seu dinheiro.</p>

  <h3>O que o Falcon muda nas suas campanhas</h3>
  <p>Hoje, nada: ele só lê. Se um dia puder criar ou alterar anúncios, isso só vai acontecer depois que você vir o valor na tela e confirmar.</p>

  <h3>Como desconectar</h3>
  <p>No Falcon, abra a conexão e toque em <strong>Desconectar</strong>. A autorização guardada é apagada. Você também pode retirar o acesso na sua <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener">conta do Google</a>, nas <a href="https://www.facebook.com/settings?tab=business_tools" target="_blank" rel="noopener">integrações comerciais do Facebook</a> ou no Mercado Pago.</p>

  <h2>5. O assistente do Falcon</h2>
  <p>O que você escreve ou fala para o assistente é processado por inteligência artificial na Cloudflare, só para entender e responder o seu pedido. Quando ele não sabe atender, guardamos o texto da frase, sem seu nome e sem ligação com a sua conta, para ensinar essa função a ele. Evite escrever senhas ou documentos nessa conversa.</p>

  <h2>6. Se você é cliente de um profissional que usa o Falcon</h2>
  <p>Quando você agenda um horário ou responde a uma ficha, seus dados vão para o profissional que atende você. É ele quem decide o que pedir e como usar. O Falcon guarda essas informações em nome dele. Para ver, corrigir ou apagar, fale com o profissional. Se precisar, fale também com a gente.</p>
  <p>Algumas páginas de agendamento usam a etiqueta do Google, que conta quantas pessoas vieram de um anúncio do profissional.</p>

  <h2>7. Com quem os dados são divididos</h2>
  <p>Não vendemos dados. Para o app funcionar, usamos estas empresas:</p>
  <ul>
    <li><strong>Supabase:</strong> banco de dados (em São Paulo), login e arquivos.</li>
    <li><strong>Cloudflare:</strong> avisos, vídeos, assistente e cópias de segurança.</li>
    <li><strong>Google:</strong> hospedagem do app, login e as conexões que você ligar.</li>
    <li><strong>Meta e Mercado Pago:</strong> só se você conectar.</li>
    <li><strong>CallMeBot:</strong> aviso de novo agendamento no WhatsApp do profissional que ligar essa opção.</li>
  </ul>
  <p>Algumas dessas empresas podem processar dados fora do Brasil.</p>
  <p>Uma agência ou mentor só vê informações do seu negócio se você autorizar. O que você publica nos desafios e no mural do chat aparece para quem participa deles. O administrador do Falcon pode acessar o banco para manutenção e suporte. Também entregamos dados quando a lei ou a Justiça obriga.</p>

  <h2>8. Por quanto tempo guardamos</h2>
  <ul>
    <li><strong>Dados da conta:</strong> enquanto ela existir.</li>
    <li><strong>Mensagens do chat:</strong> 7 dias.</li>
    <li><strong>Vídeos dos desafios:</strong> até 7 dias depois do fim do desafio.</li>
    <li><strong>Cópias de segurança:</strong> até 60 dias. Depois disso são apagadas.</li>
  </ul>

  <h2 id="excluir">9. Como apagar seus dados</h2>
  <div>
    <p><strong>Pelo app:</strong> Ajustes → Conta → <strong>Excluir minha conta</strong>.</p>
    <p><strong>Por e-mail:</strong> escreva para <a href="mailto:elton.longaray483@gmail.com?subject=Excluir%20meus%20dados%20do%20Falcon">elton.longaray483@gmail.com</a>, do mesmo e-mail da sua conta, com o assunto "Excluir meus dados do Falcon".</p>
    <p>Apagamos a conta, os registros, as fotos, os arquivos e as autorizações do Google, da Meta e do Mercado Pago em até 15 dias. Nas cópias de segurança, eles somem em até 60 dias.</p>
    <p>Um desafio que você criou e que tem outras pessoas continua para elas, sem a sua participação.</p>
  </div>
  <p>Para apagar só o que veio da Meta ou do Google, basta desconectar a conta (item 4).</p>

  <h2>10. Seus direitos</h2>
  <p>Você pode confirmar se guardamos seus dados, ver, corrigir, baixar, apagar e retirar a autorização. Faça isso pelo app, em Ajustes, ou pelo e-mail acima. Você também pode reclamar na <a href="https://www.gov.br/anpd" target="_blank" rel="noopener">ANPD</a>.</p>

  <h2>11. Segurança</h2>
  <p>A conexão é criptografada, cada pessoa só acessa a própria conta e as autorizações das contas conectadas ficam em uma área que o app não consegue abrir. Nenhum sistema é totalmente à prova de falhas. Se algo acontecer com os seus dados e trouxer risco a você, avisaremos você e a ANPD.</p>

  <h2>12. Idade e mudanças</h2>
  <p>O Falcon é para maiores de 18 anos. Se esta política mudar de forma importante, avisamos no app com pelo menos 7 dias de antecedência.</p>
`;


// ═══════════════════════════════════════════════════════════════
// TEXTO RESUMO PARA O MODAL DE ACEITE (signup + retroativo)
// ═══════════════════════════════════════════════════════════════
export const RESUMO_CONSENT = `
  Ao continuar você declara que tem 18 anos ou mais e concorda com os
  <strong>Termos de Uso</strong> e a <strong>Política de Privacidade</strong>,
  incluindo o tratamento de <strong>dados sensíveis de saúde</strong>
  (sono, hidratação, rotinas) necessários pra uso do app.
`;

export const RESUMO_PESSOAL = `
  Esta seção coleta dados sobre suas <strong>rotinas, sono e hidratação</strong> —
  considerados <strong>dados sensíveis de saúde</strong> pela LGPD.
  Eles serão usados apenas pra mostrar seus gráficos e insights.
  Você pode exportar ou apagar tudo a qualquer momento.
`;
