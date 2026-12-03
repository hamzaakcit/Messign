/** Textos da página inicial. Os exemplos de código não estão aqui: não são traduzidos (../../../compositions.tsx). Ainda não revisado por um falante nativo. */
export const home = {
  cinema: {
    title: "A história de Alex",
    reminder: "Alex, seus tênis ainda estão no carrinho.",
    buyNow: "Comprar agora",
    replay: "Rever a história",
    shoeReminder: "O Sapphire Runner ainda está esperando por você.",
    summary: "Alex deixa um par de tênis, recebe um lembrete do carrinho e volta para concluir a compra.",
    placeOrder: "Fazer pedido",
    confirmed: "Pedido confirmado",
    poweredBy: "Com tecnologia Messign",
    variant: "Safira / Laranja · US 6",
    choose: "Por qual canal você quer começar?",
    demo: "Exemplo de recuperação de carrinho",
    back: "Voltar aos canais",
    email: "E-mail",
    popup: "Pop-up",
    push: "Notificações push",
    voice: "Chamada de voz",
  },
  meta: {
    title: 'Messign: mensagens para clientes, aprovadas antes de serem executadas',
    description:
      'Crie jornadas para os seus clientes, faça a sua equipe aprová-las e acompanhe cada decisão de envio registrada, com os motivos de qualquer bloqueio ou adiamento.',
  },
  hero: {
    kicker: 'Engajamento de clientes',
    title: 'Mensagens para clientes, aprovadas antes de serem executadas.',
    lede: 'Crie jornadas para os seus clientes, faça a sua equipe aprová-las e acompanhe cada decisão de envio registrada, com os motivos de qualquer bloqueio ou adiamento.',
    explore: 'Conheça o Engage',
    howItWorks: 'Veja como funciona',
  },
  workflow: {
    kicker: 'Como uma equipe trabalha',
    title: 'Do perfil do cliente à mensagem aprovada.',
    lede: 'Sete etapas, na ordem em que a equipe as usa. Cada etapa abre a sua seção na página do Engage.',
    steps: {
      profiles: { title: 'Perfil', text: 'Um registro por cliente, com o seu histórico.' },
      consent: { title: 'Consentimento', text: 'Registrado para cada canal e finalidade.' },
      segments: { title: 'Segmento', text: 'Regras sobre atributos e histórico de pedidos.' },
      templates: {
        title: 'Modelo',
        text: 'As variáveis são preenchidas ao criar a mensagem. Uma mensagem que não pode ser preenchida é bloqueada, não enviada em branco.',
      },
      journeys: { title: 'Jornada', text: 'Versões, gatilhos, esperas e desvios.' },
      approval: { title: 'Aprovação', text: 'Necessária antes de ativar uma jornada.' },
      'send-decisions': { title: 'Decisão de envio', text: 'Permitido, bloqueado ou adiado. Cada decisão é registrada.' },
    },
  },
  principles: {
    kicker: 'Controle',
    title: 'Preparar, aprovar, explicar.',
    items: {
      prepare: { title: 'Preparar', text: 'Uma equipe prepara o contexto do cliente, o segmento, o modelo e a jornada.' },
      approve: { title: 'Aprovar', text: 'Uma jornada aguarda a aprovação de um administrador antes de poder ser ativada.' },
      explain: {
        title: 'Explicar',
        text: 'A decisão de envio indica se uma mensagem de marketing pode seguir em frente e dá o motivo quando ela é bloqueada ou adiada.',
      },
    },
    sender:
      'A empresa que usa a Messign é a remetente. As contas de envio e as credenciais pertencem a essa empresa. O envio para uma empresa começa desativado e pode ser desativado a qualquer momento.',
  },
  developers: {
    kicker: 'Desenvolvedores',
    title: 'Uma API para perfis, eventos e jornadas.',
    text: 'Titulares de chaves autorizados podem criar ou atualizar perfis de clientes, registrar eventos e acionar jornadas. Cada chave pertence a uma organização, e qualquer requisição que indique outra organização é recusada.',
    link: 'Visão geral para desenvolvedores',
  },
  controls: {
    kicker: 'Controles',
    title: 'Controles que você pode verificar.',
    items: [
      { title: 'Separação entre organizações', text: 'Cada chave de API pertence a uma única organização. Os dados das organizações são separados por design.' },
      {
        title: 'Controles de envio',
        text: 'Consentimento, supressões, horários de silêncio, frequência e limites de orçamento são verificados antes do envio de uma mensagem de marketing.',
      },
      { title: 'Funções', text: 'Os administradores gerenciam as configurações de envio, os modelos e as jornadas. Os membros podem ver perfis e resultados.' },
    ],
    link: 'Saiba mais sobre os controles',
  },
  start: {
    title: 'Veja o fluxo de trabalho no Engage.',
    text: 'Comece pela visão geral do Engage. Se você vai integrar, leia a visão geral para desenvolvedores.',
    explore: 'Conheça o Engage',
    developer: 'Visão geral para desenvolvedores',
    login: 'Entrar',
  },
  codeStage: {
    tablist: 'Exemplos de requisições',
    tabs: {
      http: 'Criar ou atualizar um perfil',
      track: 'Registrar eventos',
    },
  },
};
