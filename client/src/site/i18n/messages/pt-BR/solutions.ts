/** Páginas de soluções, uma por identificador. As rotas e os links relacionados estão em ../../content.ts; aqui ficam só as palavras. Ainda não revisado por um falante nativo. */
export const solutions = {
  kicker: 'Soluções',
  pages: {
    engagement: {
      title: 'Engajamento de clientes para equipes que aprovam as próprias mensagens',
      description:
        'Perfis, consentimento, segmentos, modelos e jornadas, com aprovação antes de uma jornada ser executada e decisões de envio nas mensagens de marketing.',
      lede: 'O Engage reúne em um só espaço de trabalho os perfis de clientes, o consentimento e as jornadas. As jornadas aguardam aprovação, e uma mensagem de marketing só é enviada quando uma decisão de envio a permite.',
      sections: [
        {
          heading: 'Para quem é',
          body: 'Para uma empresa que mantém os próprios clientes, a própria identidade de remetente e os próprios registros de consentimento. A Messign fornece o software. A empresa é a remetente.',
        },
        {
          heading: 'O que uma equipe faz',
          body: 'Carrega ou adiciona perfis de clientes, registra consentimentos, cria um segmento, escreve um modelo e monta uma jornada. Um administrador aprova a jornada antes que ela possa ser ativada.',
        },
        {
          heading: 'O que a equipe controla',
          body: 'Aprovação antes da ativação, decisões de envio nas mensagens de marketing, cancelamento de inscrição em um clique nos e-mails de marketing e um interruptor de envio que começa desativado para a empresa.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'O fluxo de trabalho completo, do perfil do cliente à mensagem aprovada.' },
        developers: { label: 'Desenvolvedores', detail: 'A API para perfis, eventos e gatilhos de jornadas.' },
      },
    },
    automation: {
      title: 'Jornadas que aguardam aprovação antes de serem executadas',
      description:
        'Versões de jornadas, gatilhos, esperas e desvios, com uma etapa de aprovação antes da ativação e um controle para desativar.',
      lede: 'Uma jornada tem versões. Uma versão não aprovada não pode ser ativada, e uma jornada ativa pode ser desativada a qualquer momento.',
      sections: [
        {
          heading: 'Gatilhos e etapas',
          body: 'Uma jornada pode começar com um evento, uma chamada de API, um atributo de data ou um segmento. As etapas podem esperar, desviar, enviar uma mensagem e encerrar. Um grupo de retenção pode ser mantido para comparar resultados.',
        },
        {
          heading: 'Rascunhos de texto',
          body: 'Um administrador pode pedir um rascunho para uma etapa de mensagem. O rascunho é verificado e aguarda aprovação. Ele não envia nada.',
        },
      ],
      related: {
        journeys: { label: 'Jornadas', detail: 'Versões, gatilhos e etapas.' },
        approval: { label: 'Aprovação antes da ativação', detail: 'Como uma versão de jornada é aprovada.' },
      },
    },
    enterprise: {
      title: 'Controles que você pode verificar, sob a responsabilidade da empresa que envia',
      description:
        'Separação entre organizações, decisões de envio nas mensagens de marketing, um interruptor de envio que começa desativado e limites de função para administradores e membros.',
      lede: 'Esta página descreve controles técnicos. As obrigações legais que acompanham o envio continuam sob a responsabilidade da empresa que envia as mensagens.',
      sections: [
        {
          heading: 'Separação entre organizações',
          body: 'Cada chave de API pertence a uma única organização, e uma requisição que indique outra organização é recusada. Os dados das organizações são separados por design.',
        },
        {
          heading: 'Controles de envio',
          body: 'Consentimento, supressões, horários de silêncio, frequência e limites de orçamento são verificados antes do envio de uma mensagem de marketing. Para o envio real, os itens de prontidão também precisam estar registrados. O envio de uma organização começa desativado e pode ser desativado a qualquer momento.',
        },
        {
          heading: 'Quem pode alterar o quê',
          body: 'Os administradores gerenciam as configurações de envio, os modelos e as jornadas. Os membros podem ver perfis e resultados, mas não podem alterar os controles de envio.',
        },
      ],
      related: {
        decisions: { label: 'Engage', detail: 'A decisão de envio, passo a passo.' },
        developers: { label: 'Desenvolvedores', detail: 'A API e a forma como as chaves são emitidas.' },
      },
    },
    wholesale: {
      title: 'A infraestrutura de mensageria é tratada por meio de acordos de parceria',
      description: 'Parcerias de infraestrutura de mensageria. Esta página não publica cobertura, tarifas nem números de entrega.',
      lede: 'A infraestrutura de mensageria é oferecida por meio de acordos de parceria por escrito. Este site não publica cobertura, operadoras, tarifas nem números de entrega.',
      sections: [
        {
          heading: 'Como é oferecida',
          body: 'Cada acordo é negociado por escrito com a parte que o contrata. Não é uma compra de autoatendimento.',
        },
        {
          heading: 'O que este site não publica',
          body: 'Cobertura, operadoras, tarifas, números de entrega e uma interface pública de solicitação. Esses dados dependem do acordo.',
        },
        {
          heading: 'Como se relaciona com o Engage',
          body: 'O Engage é um software que uma empresa usa para os próprios clientes. As parcerias de infraestrutura são um assunto comercial separado.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'O espaço de trabalho de engajamento de clientes.' },
      },
    },
  },
};
