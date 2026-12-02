/** Páginas de soluciones, una por identificador. Las rutas y los enlaces relacionados están en ../../content.ts; aquí solo hay palabras. Pendiente de revisión lingüística nativa. */
export const solutions = {
  kicker: 'Soluciones',
  pages: {
    engagement: {
      title: 'Interacción con clientes para equipos que aprueban sus propios mensajes',
      description:
        'Perfiles, consentimiento, segmentos, plantillas y recorridos, con aprobación antes de que un recorrido se ejecute y decisiones de envío en los mensajes de marketing.',
      lede: 'Engage reúne en un solo espacio de trabajo los perfiles de cliente, el consentimiento y los recorridos. Los recorridos esperan aprobación, y un mensaje de marketing solo se envía cuando una decisión de envío lo permite.',
      sections: [
        {
          heading: 'Para quién es',
          body: 'Para una empresa que conserva sus propios clientes, su propia identidad de remitente y sus propios registros de consentimiento. Messign ofrece el software. La empresa es la remitente.',
        },
        {
          heading: 'Qué hace un equipo',
          body: 'Carga o añade perfiles de cliente, registra consentimientos, crea un segmento, escribe una plantilla y construye un recorrido. Un administrador aprueba el recorrido antes de que pueda activarse.',
        },
        {
          heading: 'Qué controla el equipo',
          body: 'Aprobación antes de la activación, decisiones de envío en los mensajes de marketing, baja en un clic en el correo de marketing, y un interruptor de envío que la empresa tiene desactivado al inicio.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'El flujo de trabajo completo, desde el perfil del cliente hasta el mensaje aprobado.' },
        developers: { label: 'Desarrolladores', detail: 'La API para perfiles, eventos y disparadores de recorridos.' },
      },
    },
    automation: {
      title: 'Recorridos que esperan aprobación antes de ejecutarse',
      description:
        'Versiones de recorridos, disparadores, esperas y bifurcaciones, con un paso de aprobación antes de la activación y un control para desactivar.',
      lede: 'Un recorrido tiene versiones. Una versión sin aprobar no puede activarse, y un recorrido activo puede desactivarse en cualquier momento.',
      sections: [
        {
          heading: 'Disparadores y pasos',
          body: 'Un recorrido puede empezar con un evento, una llamada a la API, un atributo de fecha o un segmento. Los pasos pueden esperar, bifurcarse, enviar un mensaje y salir. Puede mantenerse un grupo de control para comparar resultados.',
        },
        {
          heading: 'Borradores de texto',
          body: 'Un administrador puede pedir un borrador para un paso de mensaje. El borrador se revisa y espera aprobación. No envía nada.',
        },
      ],
      related: {
        journeys: { label: 'Recorridos', detail: 'Versiones, disparadores y pasos.' },
        approval: { label: 'Aprobación antes de la activación', detail: 'Cómo se aprueba una versión de recorrido.' },
      },
    },
    enterprise: {
      title: 'Controles que puede verificar, a cargo de la empresa que envía',
      description:
        'Separación entre organizaciones, decisiones de envío en los mensajes de marketing, un interruptor de envío que empieza desactivado, y límites de funciones para administradores y miembros.',
      lede: 'Esta página describe controles técnicos. Las obligaciones legales que conlleva el envío siguen a cargo de la empresa que envía los mensajes.',
      sections: [
        {
          heading: 'Separación entre organizaciones',
          body: 'Cada clave de API pertenece a una sola organización, y una solicitud que indique otra organización se rechaza. Los datos de cada organización están separados por diseño.',
        },
        {
          heading: 'Controles de envío',
          body: 'El consentimiento, las supresiones, las horas de silencio, la frecuencia y los límites de presupuesto se comprueban antes de enviar un mensaje de marketing. Para el envío real, también deben estar registrados los elementos de preparación. El envío de una organización empieza desactivado y puede desactivarse en cualquier momento.',
        },
        {
          heading: 'Quién puede cambiar qué',
          body: 'Los administradores gestionan la configuración de envío, las plantillas y los recorridos. Los miembros pueden ver perfiles y resultados, pero no cambiar los controles de envío.',
        },
      ],
      related: {
        decisions: { label: 'Engage', detail: 'La decisión de envío, paso a paso.' },
        developers: { label: 'Desarrolladores', detail: 'La API, y cómo se emiten las claves.' },
      },
    },
    wholesale: {
      title: 'La infraestructura de mensajería se trata mediante acuerdos de colaboración',
      description: 'Asociaciones de infraestructura de mensajería. Esta página no publica cobertura, tarifas ni cifras de entrega.',
      lede: 'La infraestructura de mensajería se ofrece mediante acuerdos de colaboración por escrito. Este sitio no publica cobertura, operadores, tarifas ni cifras de entrega.',
      sections: [
        {
          heading: 'Cómo se ofrece',
          body: 'Cada acuerdo se negocia por escrito con la parte que lo contrata. No es una compra en línea de autoservicio.',
        },
        {
          heading: 'Lo que este sitio no publica',
          body: 'Cobertura, operadores, tarifas, cifras de entrega y una interfaz pública de solicitud. Esos datos dependen del acuerdo.',
        },
        {
          heading: 'Cómo se relaciona con Engage',
          body: 'Engage es un software que una empresa usa para sus propios clientes. Las asociaciones de infraestructura son un asunto comercial aparte.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'El espacio de trabajo de interacción con clientes.' },
      },
    },
  },
};
