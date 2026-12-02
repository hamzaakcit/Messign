/** Cabecera compartida del sitio público: enlace de salto, cabecera, menú móvil, pie y los menús que usan ambos. Pendiente de revisión lingüística nativa. */
export const chrome = {
  skipToContent: 'Saltar al contenido',
  brand: 'Messign',
  homeLabel: 'Inicio de Messign',
  primaryNav: 'Principal',
  login: 'Iniciar sesión',
  workspace: 'Espacio de trabajo',
  exploreEngage: 'Explorar Engage',
  openMenu: 'Abrir menú',
  closeMenu: 'Cerrar menú',
  mobileDialog: 'Menú',
  footerTagline: 'Messign. El cliente es el remitente.',
  menus: {
    products: {
      label: 'Productos',
      links: {
        engage: { label: 'Engage', detail: 'Perfiles de cliente, consentimiento, segmentos, plantillas y recorridos en un solo espacio de trabajo.' },
        email: { label: 'Correo electrónico', detail: 'Plantillas y campañas de correo, con baja en un clic en el correo de marketing.' },
        journeys: { label: 'Recorridos', detail: 'Versiones, disparadores y pasos, con aprobación antes de que un recorrido pueda ejecutarse.' },
        profiles: { label: 'Perfiles de cliente', detail: 'Un perfil por cliente, con su consentimiento y su historial.' },
      },
    },
    developers: {
      label: 'Desarrolladores',
      links: {
        api: { label: 'Resumen de la API', detail: 'Perfiles, eventos y disparadores de recorridos, para titulares de claves autorizados.' },
        integrations: { label: 'Integraciones', detail: 'Correo electrónico, plantillas de WhatsApp e importación CSV.' },
      },
    },
    company: {
      label: 'Empresa',
      links: {
        about: { label: 'Acerca de', detail: 'Qué construye Messign y quién envía los mensajes.' },
        login: { label: 'Iniciar sesión', detail: 'Inicie sesión en su espacio de trabajo de Messign.' },
      },
    },
  },
};
