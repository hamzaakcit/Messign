/** Cabeçalho comum do site público: link de atalho, cabeçalho, menu móvel, rodapé e os menus usados por ambos. Ainda não revisado por um falante nativo. */
export const chrome = {
  skipToContent: 'Pular para o conteúdo',
  brand: 'Messign',
  homeLabel: 'Início do Messign',
  primaryNav: 'Principal',
  login: 'Entrar',
  workspace: 'Espaço de trabalho',
  exploreEngage: 'Conheça o Engage',
  openMenu: 'Abrir menu',
  closeMenu: 'Fechar menu',
  mobileDialog: 'Menu',
  footerTagline: 'Messign. O cliente é o remetente.',
  menus: {
    products: {
      label: 'Produtos',
      links: {
        engage: { label: 'Engage', detail: 'Perfis de clientes, consentimento, segmentos, modelos e jornadas em um só espaço de trabalho.' },
        email: { label: 'E-mail', detail: 'Modelos e campanhas de e-mail, com cancelamento de inscrição em um clique nos e-mails de marketing.' },
        journeys: { label: 'Jornadas', detail: 'Versões, gatilhos e etapas, com aprovação antes que uma jornada possa ser executada.' },
        profiles: { label: 'Perfis de clientes', detail: 'Um perfil por cliente, com o seu consentimento e o seu histórico.' },
      },
    },
    developers: {
      label: 'Desenvolvedores',
      links: {
        api: { label: 'Visão geral da API', detail: 'Perfis, eventos e gatilhos de jornadas, para os titulares de chaves autorizados.' },
        integrations: { label: 'Integrações', detail: 'E-mail, modelos de WhatsApp e importação de CSV.' },
      },
    },
    company: {
      label: 'Empresa',
      links: {
        about: { label: 'Sobre', detail: 'O que a Messign desenvolve e quem envia as mensagens.' },
        login: { label: 'Entrar', detail: 'Entre no seu espaço de trabalho da Messign.' },
      },
    },
  },
};
