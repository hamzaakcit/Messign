import type { RichText } from '../../rich';

/**
 * Textos da página para desenvolvedores, do explorador de requisições e do caminho da requisição. O código inline é escrito como
 * partes RichText: uma string, ou { code } para um trecho exibido como <code>. Os corpos das requisições, o JSON, os caminhos e o
 * host de exemplo não estão aqui: são código e não são traduzidos (../../../developers/examples.ts). Ainda não revisado por um falante nativo.
 */
export const developers = {
  meta: {
    title: 'Desenvolvedores Messign: visão geral da API',
    description: 'Titulares de chaves autorizados podem criar ou atualizar perfis de clientes, registrar eventos e acionar jornadas pela API da Messign.',
  },
  hero: {
    kicker: 'Desenvolvedores',
    title: 'Envie perfis, eventos e gatilhos de jornadas a partir do seu sistema.',
    lede: 'A API do Messign Engage aceita perfis de clientes, registros de consentimento, eventos e gatilhos de jornadas. Cada requisição carrega uma chave de API, e cada chave pertence a uma única organização.',
    engage: 'Veja como uma equipe trabalha no Engage',
    api: 'Leia a visão geral da API',
  },
  api: {
    kicker: 'Visão geral da API',
    title: 'Três operações POST em JSON, cada uma com as suas próprias regras.',
    intro: [
      'Envie a chave no cabeçalho ',
      { code: 'x-api-key' },
      '. Escolha uma operação para ver a sua requisição, as respostas e o que é preciso saber. Os exemplos são texto nesta página. Selecionar um exemplo não envia nada.',
    ] as RichText,
    errorsTitle: 'Erros que qualquer operação pode retornar',
    errorRegion: 'Erro {status}',
    errors: [
      'Chave de API ausente, ou chave malformada',
      'Uma chave desconhecida ou revogada',
      'A chave não tem o escopo que esta operação exige',
      'Um campo é inválido, ou o corpo tem um campo desconhecido como organization_id',
      'A chave excedeu o seu limite de requisições',
    ],
  },
  explorer: {
    label: 'Exemplos ilustrativos · nada aqui chama a API',
    group: 'Operação',
    endpoint: 'Endereço {method}',
    requestTitle: 'Requisição',
    requestRegion: 'Exemplo de requisição',
    copy: 'Copiar requisição',
    responsesTitle: 'Respostas',
    responseRegion: 'Resposta {status}: {label}',
    notesTitle: 'O que é preciso saber',
    scopeNote: [
      'Host de exemplo para ilustração; a origem da API não é publicada aqui. Escopo necessário: ',
      { codeSlot: 'scope' },
      '.',
    ] as RichText,
    copyStatus: {
      copied: 'O exemplo de requisição foi copiado.',
      failed: 'Não foi possível copiar neste navegador. Selecione o texto para copiá-lo.',
      unavailable: 'Copiar não está disponível neste navegador. Selecione o texto para copiá-lo.',
    },
    operations: {
      profile: {
        button: 'Perfil',
        purpose: 'Cria ou atualiza um perfil de cliente, identificado pelo seu próprio ID de cliente.',
        responses: ['Perfil como foi armazenado', 'Um consentimento concedido sem comprovação'],
        notes: [
          'Um e-mail ou telefone alterado mantém o valor anterior como histórico.',
          'Um consentimento concedido por web, api ou importação precisa de comprovação. Uma revogação não precisa.',
          'Os atributos são mesclados. Um valor null remove esse atributo.',
        ],
      },
      event: {
        button: 'Evento',
        purpose: 'Registra até 500 eventos de clientes em uma única requisição. Cada evento é armazenado uma vez por ID de evento do cliente.',
        responses: ['Aceito', 'A mesma requisição novamente'],
        notes: [
          'Um client_event_id repetido é reconhecido e armazenado apenas uma vez. Nada é armazenado para a repetição.',
          'Um evento de um perfil que não existe é recusado somente para esse evento. Crie o perfil antes.',
          'Os nomes de evento usam lower_snake_case. Um lote com mais de 500 eventos retorna 400.',
        ],
      },
      trigger: {
        button: 'Gatilho de jornada',
        purpose: 'Inicia uma jornada acionada por API para um cliente. A chave de idempotência torna uma nova tentativa segura.',
        responses: ['Inscrito', 'A mesma chave e a mesma requisição novamente', 'O cliente já está na jornada', 'A mesma chave com uma requisição diferente'],
        notes: [
          '{key} é a chave da jornada. Ela precisa ser uma jornada ativa cujo gatilho seja a API.',
          'Uma requisição repetida com a mesma chave de idempotência retorna a primeira resposta, mesmo que a jornada tenha mudado desde então.',
          'Uma jornada desconhecida retorna 404. Uma jornada que não é acionada pela API retorna 409.',
        ],
      },
    },
  },
  tenant: {
    kicker: 'Autenticação e organizações',
    title: 'Cada requisição está vinculada à organização da sua chave.',
    flowLabel: 'Como uma requisição é verificada',
    steps: {
      key: {
        label: 'Chave de API',
        text: ['Enviada no cabeçalho ', { code: 'x-api-key' }, '. Uma chave ausente, malformada, desconhecida ou revogada é recusada com 401.'] as RichText,
      },
      scope: {
        label: 'Escopo da organização',
        text: 'A organização vem do registro da chave. Nunca vem do corpo ou dos cabeçalhos. Um corpo que indique uma organização é recusado com 400.',
      },
      permitted: {
        label: 'Requisição permitida',
        text: [
          'Cada chave tem escopos. Perfis e eventos exigem ',
          { code: 'ingest' },
          '. Gatilhos de jornadas exigem ',
          { code: 'journeys:trigger' },
          '. Um escopo ausente é recusado com 403.',
        ] as RichText,
      },
    },
    rulesTitle: 'Comportamentos em que você pode confiar',
    rules: {
      profiles: {
        label: 'Perfis',
        text: 'Um e-mail e um telefone ativos por perfil. Um valor alterado mantém o anterior como histórico.',
      },
      events: {
        label: 'Eventos',
        text: ['Um ', { code: 'client_event_id' }, ' é armazenado uma vez. Uma repetição retorna ', { code: 'duplicate' }, ' e não armazena nada.'] as RichText,
      },
      triggers: {
        label: 'Gatilhos de jornadas',
        text: 'Uma inscrição por chave de idempotência. A mesma requisição novamente retorna a primeira resposta. Uma requisição diferente com a mesma chave é recusada com 409.',
      },
      tenants: {
        label: 'Organizações',
        text: 'Uma chave de uma organização não pode acionar uma jornada, nem registrar um evento para um perfil, em outra organização. Os testes cobrem os dois casos.',
      },
    },
    keyNote: 'As chaves são emitidas para uma organização por um administrador da plataforma. Esta página não emite chaves e não mostra nenhuma.',
  },
  integrations: {
    kicker: 'Integrações',
    title: 'O que a API grava é o que o Engage exibe.',
    text: 'Perfis, consentimentos e eventos enviados pela API se tornam os registros do Engage: o perfil do cliente, o histórico de consentimento e as inscrições em jornadas. Um evento aceito também faz o motor de jornadas avaliá-lo.',
    items: {
      email: {
        title: 'E-mail',
        text: 'Enviado por uma conta de e-mail que a empresa conecta. Os relatórios de devolução e de reclamação chegam por um webhook assinado, e um endereço é suprimido quando um relatório indica isso. O envio real precisa de itens de prontidão registrados para a empresa.',
      },
      whatsapp: {
        title: 'WhatsApp',
        text: 'As mensagens usam modelos registrados na conta WhatsApp Business da própria empresa. A configuração é feita por empresa. A verificação real com a conta de uma empresa é uma etapa de configuração, não uma propriedade desta página.',
      },
      csv: {
        title: 'Importação de CSV',
        text: 'Um administrador da organização importa perfis com as suas comprovações de consentimento, e pedidos. A importação precisa de uma sessão de administrador, não de uma chave de API.',
      },
    },
  },
  docs: {
    kicker: 'Documentação',
    title: 'O contrato está disponível para os titulares de chaves. Não há um site público de documentação.',
    text: 'O contrato da API é um documento OpenAPI. Titulares de chaves autorizados podem lê-lo a partir do serviço da API. Nenhum site público de documentação é publicado, então esta página não tem links para um.',
  },
  closing: {
    kicker: 'Próximo',
    title: 'Veja o fluxo de trabalho que essas requisições alimentam, ou entre no seu espaço de trabalho.',
    navLabel: 'Próximos passos',
    engage: 'Como uma equipe trabalha no Engage',
    journeys: 'Jornadas e gatilhos',
    about: 'Sobre a Messign',
    login: 'Entrar no seu espaço de trabalho',
  },
  path: {
    label: 'Caminho ilustrativo de uma requisição · dados de exemplo',
    steps: [
      { title: 'Sua aplicação', text: 'Envia uma requisição com uma chave de API no cabeçalho x-api-key.' },
      {
        title: 'Requisição autorizada',
        text: 'A chave é verificada. Uma chave ausente ou revogada é recusada com 401. Uma chave sem o escopo necessário é recusada com 403.',
      },
      {
        title: 'Operação restrita à organização',
        text: 'A operação é executada para a organização da chave. O corpo da requisição não pode indicar outra organização.',
      },
      {
        title: 'Resposta',
        text: 'Um corpo JSON e um código de status: 200 ou 202 para sucesso, 400 para um campo inválido.',
      },
    ],
    caption: 'Uma requisição, do seu sistema até um resultado restrito a uma organização. As etapas são executadas em ordem.',
  },
};
