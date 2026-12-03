/** Textos de la página de inicio. Los ejemplos de código no están aquí: no se traducen (../../../compositions.tsx). Pendiente de revisión lingüística nativa. */
export const home = {
  cinema: {
    title: "La historia de Alex",
    reminder: "Alex, tus zapatillas siguen en el carrito.",
    buyNow: "Comprar ahora",
    replay: "Volver a ver la historia",
    shoeReminder: "Las Sapphire Runner siguen esperándote.",
    summary: "Alex deja unas zapatillas, recibe un recordatorio del carrito y vuelve para completar su pedido.",
    placeOrder: "Confirmar pedido",
    confirmed: "Pedido confirmado",
    poweredBy: "Con tecnología de Messign",
    variant: "Zafiro / Naranja · US 6",
    choose: "¿Con qué canal quieres empezar?",
    demo: "Ejemplo de recuperación de carritos",
    back: "Volver a los canales",
    email: "Correo electrónico",
    popup: "Ventana emergente",
    push: "Notificaciones push",
    voice: "Llamada de voz",
  },
  meta: {
    title: 'Messign: mensajes a clientes, aprobados antes de ejecutarse',
    description:
      'Cree recorridos para sus clientes, haga que su equipo los apruebe y revise cada decisión de envío registrada y los motivos de cualquier bloqueo o aplazamiento.',
  },
  hero: {
    kicker: 'Interacción con clientes',
    title: 'Mensajes a clientes, aprobados antes de ejecutarse.',
    lede: 'Cree recorridos para sus clientes, haga que su equipo los apruebe y revise cada decisión de envío registrada y los motivos de cualquier bloqueo o aplazamiento.',
    explore: 'Explorar Engage',
    howItWorks: 'Lea cómo funciona',
  },
  workflow: {
    kicker: 'Cómo trabaja un equipo',
    title: 'Del perfil de un cliente a un mensaje aprobado.',
    lede: 'Siete pasos, en el orden en que los usa el equipo. Cada paso abre su sección en la página de Engage.',
    steps: {
      profiles: { title: 'Perfil', text: 'Un registro por cliente, con su historial.' },
      consent: { title: 'Consentimiento', text: 'Registrado para cada canal y finalidad.' },
      segments: { title: 'Segmento', text: 'Reglas sobre atributos e historial de pedidos.' },
      templates: {
        title: 'Plantilla',
        text: 'Las variables se completan al crear el mensaje. Un mensaje que no puede completarse se bloquea, no se envía en blanco.',
      },
      journeys: { title: 'Recorrido', text: 'Versiones, disparadores, esperas y bifurcaciones.' },
      approval: { title: 'Aprobación', text: 'Obligatoria antes de activar un recorrido.' },
      'send-decisions': { title: 'Decisión de envío', text: 'Permitido, bloqueado o aplazado. Cada decisión queda registrada.' },
    },
  },
  principles: {
    kicker: 'Control',
    title: 'Preparar, aprobar, explicar.',
    items: {
      prepare: { title: 'Preparar', text: 'Un equipo prepara el contexto del cliente, el segmento, la plantilla y el recorrido.' },
      approve: { title: 'Aprobar', text: 'Un recorrido espera la aprobación de un administrador antes de activarse.' },
      explain: {
        title: 'Explicar',
        text: 'La decisión de envío indica si un mensaje de marketing puede continuar, y da el motivo cuando se bloquea o se aplaza.',
      },
    },
    sender:
      'La empresa que usa Messign es el remitente. Sus cuentas de envío y sus credenciales pertenecen a esa empresa. El envío para una empresa empieza desactivado, y puede desactivarse en cualquier momento.',
  },
  developers: {
    kicker: 'Desarrolladores',
    title: 'Una API para perfiles, eventos y recorridos.',
    text: 'Los titulares de claves autorizados pueden crear o actualizar perfiles de cliente, registrar eventos y activar recorridos. Cada clave pertenece a una sola organización, y se rechaza cualquier solicitud que indique otra.',
    link: 'Resumen para desarrolladores',
  },
  controls: {
    kicker: 'Controles',
    title: 'Controles que puede verificar.',
    items: [
      { title: 'Separación entre organizaciones', text: 'Cada clave de API pertenece a una sola organización. Los datos de cada organización están separados por diseño.' },
      {
        title: 'Controles de envío',
        text: 'El consentimiento, las supresiones, las horas de silencio, la frecuencia y los límites de presupuesto se comprueban antes de enviar un mensaje de marketing.',
      },
      { title: 'Roles', text: 'Los administradores gestionan la configuración de envío, las plantillas y los recorridos. Los miembros pueden ver perfiles y resultados.' },
    ],
    link: 'Lea más sobre los controles',
  },
  start: {
    title: 'Vea el flujo de trabajo en Engage.',
    text: 'Empiece por el resumen de Engage. Si va a integrar el producto, lea el resumen para desarrolladores.',
    explore: 'Explorar Engage',
    developer: 'Resumen para desarrolladores',
    login: 'Iniciar sesión',
  },
  codeStage: {
    tablist: 'Ejemplos de solicitudes',
    tabs: {
      http: 'Crear o actualizar un perfil',
      track: 'Registrar eventos',
    },
  },
};
