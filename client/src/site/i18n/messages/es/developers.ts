import type { RichText } from '../../rich';

/**
 * Textos de la página para desarrolladores, del explorador de solicitudes y de la ruta de la solicitud. El código inline se
 * escribe como partes RichText: una cadena, o { code } para un tramo que se muestra como <code>. Los cuerpos de solicitud,
 * el JSON, las rutas y el servidor de marcador de posición no están aquí: son código, y no se traducen (../../../developers/examples.ts).
 * Pendiente de revisión lingüística nativa.
 */
export const developers = {
  meta: {
    title: 'Desarrolladores de Messign: resumen de la API',
    description: 'Los titulares de claves autorizados pueden crear o actualizar perfiles de cliente, registrar eventos y activar recorridos mediante la API de Messign.',
  },
  hero: {
    kicker: 'Desarrolladores',
    title: 'Envíe perfiles, eventos y disparadores de recorridos desde su sistema.',
    lede: 'La API de Messign Engage acepta perfiles de cliente, registros de consentimiento, eventos y disparadores de recorridos. Cada solicitud lleva una clave de API, y cada clave pertenece a una sola organización.',
    engage: 'Vea cómo trabaja un equipo en Engage',
    api: 'Lea el resumen de la API',
  },
  api: {
    kicker: 'Resumen de la API',
    title: 'Tres operaciones POST en JSON, cada una con sus propias reglas.',
    intro: [
      'Envíe la clave en la cabecera ',
      { code: 'x-api-key' },
      '. Elija una operación para ver su solicitud, sus respuestas y lo que debe saber. Los ejemplos son texto de esta página. Seleccionar uno no envía nada.',
    ] as RichText,
    errorsTitle: 'Errores que puede devolver cualquier operación',
    errorRegion: 'Error {status}',
    errors: [
      'Falta la clave de API, o la clave tiene un formato incorrecto',
      'Una clave desconocida o revocada',
      'La clave no tiene el ámbito que necesita esta operación',
      'Un campo no es válido, o el cuerpo contiene un campo desconocido como organization_id',
      'La clave supera su límite de solicitudes por tiempo',
    ],
  },
  explorer: {
    label: 'Ejemplos ilustrativos · nada de aquí llama a la API',
    group: 'Operación',
    endpoint: '{method} dirección',
    requestTitle: 'Solicitud',
    requestRegion: 'Ejemplo de solicitud',
    copy: 'Copiar solicitud',
    responsesTitle: 'Respuestas',
    responseRegion: 'Respuesta {status}: {label}',
    notesTitle: 'Qué debe saber',
    scopeNote: [
      'Servidor de marcador de posición para ilustrar; el origen de la API no se publica aquí. Ámbito necesario: ',
      { codeSlot: 'scope' },
      '.',
    ] as RichText,
    copyStatus: {
      copied: 'Se copió el ejemplo de solicitud.',
      failed: 'Copiar no funcionó en este navegador. Seleccione el texto para copiarlo.',
      unavailable: 'Copiar no está disponible en este navegador. Seleccione el texto para copiarlo.',
    },
    operations: {
      profile: {
        button: 'Perfil',
        purpose: 'Crea o actualiza un perfil de cliente, identificado por su propio ID de cliente.',
        responses: ['Perfil tal como se guardó', 'Un consentimiento otorgado sin prueba'],
        notes: [
          'Un correo electrónico o teléfono modificado conserva el valor anterior como historial.',
          'Un consentimiento otorgado desde web, api o importación necesita prueba. Una retirada no necesita ninguna.',
          'Los atributos se combinan. Un valor null elimina ese atributo.',
        ],
      },
      event: {
        button: 'Evento',
        purpose: 'Registra hasta 500 eventos de cliente en una sola solicitud. Cada evento se guarda una vez por ID de evento de cliente.',
        responses: ['Aceptado', 'La misma solicitud otra vez'],
        notes: [
          'Un client_event_id repetido se reconoce y se guarda una sola vez. No se guarda nada por la repetición.',
          'Un evento de un perfil que no existe se rechaza solo para ese evento. Cree primero el perfil.',
          'Los nombres de evento van en lower_snake_case. Un lote de más de 500 eventos es un 400.',
        ],
      },
      trigger: {
        button: 'Disparador de recorrido',
        purpose: 'Inicia un recorrido activado por API para un cliente. La clave de idempotencia hace que un reintento sea seguro.',
        responses: ['Inscrito', 'La misma clave y la misma solicitud otra vez', 'El cliente ya está en el recorrido', 'La misma clave con una solicitud distinta'],
        notes: [
          '{key} es la clave del recorrido. Debe ser un recorrido activo cuyo disparador sea la API.',
          'Una solicitud repetida con la misma clave de idempotencia devuelve la primera respuesta, incluso si el recorrido ha cambiado desde entonces.',
          'Un recorrido desconocido es un 404. Un recorrido que no se activa por API es un 409.',
        ],
      },
    },
  },
  tenant: {
    kicker: 'Autenticación y organizaciones',
    title: 'Cada solicitud está vinculada a la organización de su clave.',
    flowLabel: 'Cómo se comprueba una solicitud',
    steps: {
      key: {
        label: 'Clave de API',
        text: ['Se envía en la cabecera ', { code: 'x-api-key' }, '. Una clave que falta, tiene un formato incorrecto, es desconocida o está revocada se rechaza con 401.'] as RichText,
      },
      scope: {
        label: 'Ámbito de la organización',
        text: 'La organización procede del registro de la clave. Nunca procede del cuerpo ni de las cabeceras. Un cuerpo que indique una organización se rechaza con 400.',
      },
      permitted: {
        label: 'Solicitud permitida',
        text: [
          'Cada clave tiene ámbitos. Los perfiles y eventos necesitan ',
          { code: 'ingest' },
          '. Los disparadores de recorridos necesitan ',
          { code: 'journeys:trigger' },
          '. Un ámbito que falta se rechaza con 403.',
        ] as RichText,
      },
    },
    rulesTitle: 'Comportamiento en el que puede confiar',
    rules: {
      profiles: {
        label: 'Perfiles',
        text: 'Un correo electrónico y un teléfono activos por perfil. Un valor modificado conserva el anterior como historial.',
      },
      events: {
        label: 'Eventos',
        text: ['Un ', { code: 'client_event_id' }, ' se guarda una vez. Una repetición devuelve ', { code: 'duplicate' }, ' y no guarda nada.'] as RichText,
      },
      triggers: {
        label: 'Disparadores de recorridos',
        text: 'Una inscripción por clave de idempotencia. La misma solicitud otra vez devuelve la primera respuesta. Una solicitud distinta con la misma clave se rechaza con 409.',
      },
      tenants: {
        label: 'Organizaciones',
        text: 'Una clave de una organización no puede disparar un recorrido, ni registrar un evento para un perfil, en otra organización. Las pruebas cubren ambos casos.',
      },
    },
    keyNote: 'Un administrador de la plataforma emite las claves para una organización. Esta página no emite claves y no muestra ninguna.',
  },
  integrations: {
    kicker: 'Integraciones',
    title: 'Lo que escribe la API es lo que muestra Engage.',
    text: 'Los perfiles, el consentimiento y los eventos enviados por la API se convierten en los registros de Engage: el perfil del cliente, el historial de consentimiento y las inscripciones en recorridos. Un evento aceptado también hace que el motor de recorridos lo evalúe.',
    items: {
      email: {
        title: 'Correo electrónico',
        text: 'Se envía desde una cuenta de correo electrónico que conecta la empresa. Los informes de rebote y de queja llegan mediante un webhook firmado, y una dirección se suprime cuando un informe lo indica. El envío real necesita elementos de preparación registrados para la empresa.',
      },
      whatsapp: {
        title: 'WhatsApp',
        text: 'Los mensajes usan plantillas registradas en la cuenta de WhatsApp Business de la propia empresa. La configuración es por empresa. La verificación real con la cuenta de una empresa es un paso de configuración, no una propiedad de esta página.',
      },
      csv: {
        title: 'Importación CSV',
        text: 'Un administrador de la organización importa perfiles con sus pruebas de consentimiento, y pedidos. La importación necesita una sesión de administrador, no una clave de API.',
      },
    },
  },
  docs: {
    kicker: 'Documentación',
    title: 'El contrato está disponible para los titulares de claves. No hay un sitio público de documentación.',
    text: 'El contrato de la API es un documento OpenAPI. Los titulares de claves autorizados pueden leerlo desde el servicio de la API. No se publica ningún sitio público de documentación, así que esta página no enlaza a ninguno.',
  },
  closing: {
    kicker: 'Siguiente',
    title: 'Vea el flujo de trabajo que alimentan estas solicitudes, o inicie sesión en su espacio de trabajo.',
    navLabel: 'Siguientes pasos',
    engage: 'Cómo trabaja un equipo en Engage',
    journeys: 'Recorridos y disparadores',
    about: 'Acerca de Messign',
    login: 'Inicie sesión en su espacio de trabajo',
  },
  path: {
    label: 'Ruta ilustrativa de una solicitud · datos de ejemplo',
    steps: [
      { title: 'Su aplicación', text: 'Envía una solicitud con una clave de API en la cabecera x-api-key.' },
      {
        title: 'Solicitud autorizada',
        text: 'Se comprueba la clave. Una clave que falta o está revocada se rechaza con 401. Una clave sin el ámbito necesario se rechaza con 403.',
      },
      {
        title: 'Operación dentro de la organización',
        text: 'La operación se ejecuta para la organización de la clave. El cuerpo de la solicitud no puede indicar otra organización.',
      },
      {
        title: 'Respuesta',
        text: 'Un cuerpo JSON y un código de estado: 200 o 202 para un éxito, 400 para un campo no válido.',
      },
    ],
    caption: 'Una solicitud, desde su sistema hasta un resultado dentro de una organización. Los pasos se ejecutan en orden.',
  },
};
