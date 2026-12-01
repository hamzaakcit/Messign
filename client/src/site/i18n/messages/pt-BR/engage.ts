/**
 * Textos da página Engage e das suas histórias interativas. Cada bloco leva o nome da seção a que serve.
 * O comportamento verificado é mantido com as mesmas distinções: uma permissão, um bloqueio, um adiamento, uma retenção,
 * uma aceitação pelo provedor e um relatório de entrega posterior são fatos diferentes, e nenhuma tradução pode uni-los.
 * Ainda não revisado por um falante nativo.
 */
export const engage = {
  meta: {
    title: 'Messign Engage: perfis, consentimento, jornadas e aprovação',
    description:
      'Perfis de clientes, histórico de consentimento, segmentos, modelos, jornadas, aprovação e a decisão de envio que verifica as mensagens antes do envio.',
  },
  hero: {
    kicker: 'Messign Engage',
    title: 'Do contexto a um envio controlado.',
    lede: 'As equipes trabalham com o contexto do cliente e o consentimento. As jornadas precisam da aprovação de um administrador antes de serem ativadas. Uma mensagem de marketing é verificada no momento do despacho, e uma decisão bloqueada ou adiada registra o motivo.',
    developer: 'Visão geral para desenvolvedores',
    howItWorks: 'Como uma equipe trabalha',
  },
  heroStage: {
    label: 'Pré-visualização ilustrativa · dados de exemplo',
    profile: {
      title: 'Perfil do cliente',
      value: 'Cliente de exemplo',
      externalId: 'ID externo',
      externalIdValue: 'customer-1001',
      consentLabel: 'Consentimento de marketing, e-mail:',
      consentValue: 'Não registrado',
    },
    journey: {
      title: 'Jornada: mensagem de acompanhamento',
      approved: 'Aprovada',
      approvedBy: 'por um administrador',
      active: 'Ativa',
      messageStep: 'Etapa de mensagem: e-mail, na fila',
    },
    decision: {
      title: 'Decisão de envio, no despacho',
      blocked: 'Bloqueado',
      reason: 'É necessário o consentimento de marketing antes que esta mensagem possa ser enviada.',
    },
    caption:
      'A ordem é aprovação, depois ativação e, por fim, a decisão de envio no despacho. Os três cartões descrevem o mesmo cliente de exemplo.',
  },
  profiles: {
    kicker: 'O que uma equipe organiza',
    title: 'Um perfil por cliente, com o histórico preservado.',
    text1:
      'Cada cliente tem um perfil. Um perfil mantém um e-mail e um telefone ativos. Quando um endereço ou número muda, o valor anterior permanece no histórico, para que o cliente continue podendo ser localizado.',
    text2: 'Os perfis são adicionados por importação de CSV ou pela API.',
    label: 'Pré-visualização ilustrativa · dados de exemplo',
    tablist: 'Contexto do cliente',
    tabs: {
      profile: 'Perfil',
      consent: 'Histórico de consentimento',
    },
    profilePanel: {
      title: 'Cliente de exemplo',
      note: 'Um exemplo genérico, não um cliente real.',
      facts: {
        externalId: 'ID externo',
        externalIdValue: 'customer-1001',
        email: 'E-mail (um endereço ativo)',
        emailValue: 'reader@example.com',
        earlier: 'Endereços anteriores',
        earlierValue: 'Um, mantido como histórico',
        consent: 'Consentimento de marketing, e-mail',
        consentValue: 'Revogado, segundo a entrada de consentimento mais recente',
      },
    },
    consentPanel: {
      title: 'Histórico de consentimento, e-mail, marketing',
      sourceLabel: 'Origem: {source}',
      statuses: {
        granted: 'Concedido',
        revoked: 'Revogado',
      },
      ledger: {
        revoked: {
          source: 'Link de cancelamento',
          note: 'Registrado como uma nova entrada. Para revogar o consentimento, não é necessária nenhuma comprovação.',
        },
        granted: {
          source: 'Formulário web',
          note: 'Uma concessão por formulário web registra a sua comprovação: a versão da política, a data e a hora, e o endereço IP ou o canal.',
        },
      },
      current: 'O estado atual é a entrada mais recente. As entradas anteriores não são editadas nem removidas.',
    },
  },
  consent: {
    kicker: 'Consentimento e histórico do cliente',
    title: 'O consentimento é registrado como histórico, e não é sobrescrito.',
    text1:
      'O consentimento é registrado para cada canal e finalidade, com a sua origem, a sua data e hora e a sua comprovação. Um consentimento que não veio pelo IYS precisa de comprovação. A revogação também é registrada, e não precisa de nenhuma comprovação.',
    text2: 'Cada mudança permanece no histórico do cliente, para que uma equipe possa ver quando e como o consentimento foi concedido ou revogado.',
    sourcesLabel: 'Origens de consentimento que o produto registra',
    sources: ['IYS', 'Formulário web', 'Importação', 'API', 'Link de cancelamento', 'Palavra-chave STOP'],
  },
  segments: {
    kicker: 'Segmentos',
    title: 'Um segmento define quem uma jornada alcança.',
    text1:
      'Um segmento é uma regra sobre atributos do cliente, histórico de pedidos, consentimento e dados de contato. Uma equipe pode ver quantos clientes correspondem antes de publicar uma versão do segmento.',
    text2: 'Uma execução programada do segmento adiciona cada cliente correspondente a uma jornada, uma vez por execução.',
    exampleLabel: 'Regra de exemplo · ilustrativa',
    rule: 'Clientes com pelo menos um pedido nos últimos 30 dias e com consentimento de e-mail concedido.',
    note: 'A pré-visualização conta os clientes correspondentes antes de uma versão ser publicada. Um cliente que teve os dados apagados nunca faz parte de um segmento.',
  },
  templates: {
    kicker: 'Modelos',
    title: 'Um modelo preenche as suas variáveis, ou não é enviado.',
    text1:
      'Os modelos de e-mail usam variáveis. Uma variável sem valor interrompe a geração: nenhuma mensagem sai com um campo em branco.',
    text2:
      'Um e-mail de marketing precisa incluir um link de cancelamento de inscrição em um clique. Sem ele, a decisão de envio recusa a mensagem.',
    exampleLabel: 'Modelo de exemplo · ilustrativo',
    note: 'Com um valor para first_name, o assunto é preenchido. Sem valor, é usado o padrão.',
  },
  journeys: {
    kicker: 'Montar a jornada',
    title: 'Uma jornada é uma sequência de etapas, cada uma com uma única função.',
    text: 'Uma jornada tem versões. Uma versão tem um gatilho, as suas etapas e, se desejar, um grupo de retenção. Selecione uma etapa para ver o que ela faz.',
    label: 'Sequência ilustrativa · dados de exemplo',
    stepsLabel: 'Etapas da jornada',
    note: 'Um único caminho ilustrado, para ser lido em ordem. Desvios, esperas por eventos e grupos de retenção não aparecem nesta sequência.',
    steps: {
      trigger: {
        label: 'Gatilho',
        example: 'Exemplo: um evento de pedido realizado',
        purpose: 'Decide quais clientes iniciam a jornada.',
        behaviour: [
          'O gatilho é um evento, uma chamada de API, um atributo de data ou um segmento.',
          'Um cliente que já está na jornada não é inscrito de novo. A reinscrição fica desativada, a menos que a jornada a permita.',
          'Um gatilho de segmento inscreve cada cliente correspondente uma vez por execução programada.',
        ],
      },
      wait: {
        label: 'Espera',
        example: 'Exemplo: esperar 60 minutos',
        purpose: 'Pausa a execução do cliente antes da próxima etapa.',
        behaviour: [
          'Uma espera fixa dura pelo menos um minuto.',
          'Uma espera por evento termina quando o evento chega, ou quando o seu prazo expira. Então a jornada continua ou sai, conforme a configuração.',
        ],
      },
      message: {
        label: 'Mensagem',
        example: 'Exemplo: um e-mail a partir de um modelo',
        purpose: 'Cria uma mensagem para o cliente, a partir de um modelo aprovado.',
        behaviour: [
          'Criar a mensagem não a envia. A mensagem entra na fila, e o portão de envio decide no despacho.',
          'A etapa usa a única conta ativa da empresa para esse canal. Sem conta, ou com mais de uma, a etapa falha em vez de adivinhar.',
          'Um cliente do grupo de retenção tem esta etapa registrada como retida, e nenhuma mensagem é criada.',
        ],
      },
      exit: {
        label: 'Saída',
        example: 'Exemplo: a execução termina',
        purpose: 'Encerra a execução do cliente nesta jornada.',
        behaviour: ['A execução do cliente termina aqui. Um gatilho posterior só pode iniciar a jornada de novo se a reinscrição for permitida.'],
      },
    },
  },
  approval: {
    kicker: 'Aprovação antes da ativação',
    title: 'Nada é executado até que um administrador aprove e ative.',
    text: 'Uma versão de jornada precisa ser aprovada antes de poder ser ativada. A aprovação e a ativação são registradas com quem as fez e quando. Uma jornada ativa pode ser desativada a qualquer momento.',
    timelineLabel: 'Do rascunho à decisão de envio',
    moments: {
      draft: { title: 'Versão em rascunho', text: 'Uma equipe monta a versão. Um rascunho não executa nenhuma etapa.' },
      approval: { title: 'Aprovação', text: 'Um administrador aprova a versão. Quem aprovou e quando ficam registrados.' },
      activation: { title: 'Ativação', text: 'A versão fica ativa. A ativação é recusada enquanto a versão ainda for um rascunho.' },
      dispatch: { title: 'Despacho da mensagem', text: 'Uma mensagem na fila chega ao portão de envio antes de qualquer envio.', note: 'Criar uma mensagem não a envia.' },
      decision: { title: 'Decisão de envio', text: 'O portão registra o resultado para esta mensagem.', outcome: ': {decision}' },
    },
    note: 'Para esta versão da jornada, nada é executado antes da ativação, então as suas etapas de mensagem ainda não têm decisões. Outras jornadas e mensagens têm as suas próprias decisões.',
  },
  decisions: {
    kicker: 'Decisão de envio',
    title: 'Uma mensagem de marketing só é enviada depois que uma decisão de envio a permite.',
    text: 'Escolha um resultado para ver o que o portão registra para uma mensagem de exemplo.',
    label: 'Pré-visualização ilustrativa · dados de exemplo',
    groupLabel: 'Resultado a examinar',
    codeLabel: 'Código: {code}',
    reasonsHeading: 'Motivos registrados',
    noReasons: 'Nenhum motivo é listado. A decisão traz o código allowed e uma lista de motivos vazia.',
    messageLabel: 'Mensagem:',
    inspectHeading: 'O que a equipe pode consultar depois',
    consentInForce: 'Consentimento vigente no momento da decisão: {consent}',
    checksHeading: 'O que a decisão de envio verifica',
    checks: [
      'Antes de enviar uma mensagem, a decisão de envio verifica as supressões e o limite de orçamento.',
      'Antes de enviar uma mensagem de marketing, ela também verifica o consentimento do cliente, os horários de silêncio e o limite de frequência.',
      'Para o envio real, ela verifica ainda os itens de prontidão.',
      'Uma mensagem que não passa em uma verificação é bloqueada. Os horários de silêncio e o limite de 24 horas do WhatsApp por destinatário podem adiá-la em vez disso.',
      'O histórico do cliente registra cada decisão, com os motivos de qualquer bloqueio ou adiamento. Uma empresa pode desativar o envio a qualquer momento.',
    ],
    hold: 'Enquanto o envio estiver desativado, nada é despachado e nenhuma linha de decisão é gravada. Isso é uma retenção, não uma decisão.',
    outcomes: {
      blocked: {
        button: 'Bloqueado: sem consentimento de marketing',
        decision: 'Bloqueado',
        code: 'no_consent',
        reasons: ['Consentimento: não há consentimento de marketing registrado para este cliente e canal.'],
        messageStatus: 'Bloqueado. A mensagem não é enviada.',
        consent: 'Nenhum registrado',
        trail: [
          'Decisão: deny, código no_consent, com o motivo listado',
          'Evento da mensagem: bloqueado, com o mesmo código',
          'Etapa de mensagem: a mensagem foi criada na fila antes de a verificação ser executada',
        ],
      },
      defer: {
        button: 'Adiado: horários de silêncio',
        decision: 'Adiado',
        code: 'quiet_hours',
        reasons: ['Horários de silêncio: os horários de silêncio da empresa estão em vigor, no fuso horário dela.'],
        retry: 'Horário da nova tentativa: o fim dos horários de silêncio, registrado com a decisão.',
        messageStatus: 'Continua na fila. É verificada novamente no horário da nova tentativa.',
        consent: 'Concedido (entrada de exemplo)',
        trail: [
          'Decisão: defer, código quiet_hours, com o horário da nova tentativa registrado',
          'Mensagem: continua na fila. Nenhum evento de mensagem é gravado para um adiamento',
          'Etapa de mensagem: a mensagem foi criada na fila',
        ],
      },
      allow: {
        button: 'Permitido: todas as verificações passam',
        decision: 'Permitido',
        code: 'allowed',
        messageStatus: 'Permitido para envio. O envio é tentado em seguida, e o seu resultado é registrado separadamente.',
        note: 'Uma decisão permitida não comprova que o provedor aceitou a mensagem, nem que ela foi entregue.',
        consent: 'Concedido (entrada de exemplo)',
        trail: [
          'Decisão: allow, código allowed, com uma lista de motivos vazia',
          'Tentativa de envio: registrada como enviada somente se o provedor aceitar. Caso contrário, registra-se uma nova tentativa ou uma falha',
          'Relatório de entrega: um relatório separado do provedor, se chegar depois',
        ],
      },
    },
  },
  email: {
    kicker: 'E-mail',
    title: 'O e-mail sai da própria conta da empresa, com cancelamento de inscrição em um clique.',
    flowLabel: 'Como um e-mail de marketing passa pelo Engage',
    steps: {
      account: { title: 'Conta', text: 'A empresa conecta a sua conta de e-mail. O e-mail é enviado a partir dessa conta.' },
      template: { title: 'Modelo', text: 'Um e-mail de marketing inclui um link de cancelamento em um clique.' },
      decision: {
        title: 'Decisão de envio',
        text: 'Um e-mail de marketing sem o link é recusado. O envio real também verifica os itens de prontidão registrados para a empresa.',
      },
      feedback: {
        title: 'Retorno',
        text: 'Os relatórios de devolução e de reclamação chegam por um webhook assinado. Um endereço é suprimido quando um relatório indica isso.',
      },
    },
    note: 'O envio real precisa de itens de prontidão registrados para a empresa. Esta página não afirma que o envio real esteja disponível.',
  },
  closing: {
    kicker: 'Próximo',
    title: 'Leia a visão geral para desenvolvedores, ou entre no seu espaço de trabalho.',
    navLabel: 'Próximos passos',
    developer: 'Visão geral para desenvolvedores',
    login: 'Entrar no seu espaço de trabalho',
    howItWorks: 'Como uma equipe trabalha',
  },
};
