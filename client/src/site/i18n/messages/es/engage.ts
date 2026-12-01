/**
 * Textos de la página Engage y de sus historias interactivas. Cada bloque lleva el nombre de la sección a la que sirve.
 * El lenguaje de comportamiento verificado se mantiene tal cual: una permisión, un bloqueo, un aplazamiento, una retención,
 * una aceptación por el proveedor y un informe de entrega posterior son hechos distintos, y ninguna traducción puede fundirlos.
 * Pendiente de revisión lingüística nativa.
 */
export const engage = {
  meta: {
    title: 'Messign Engage: perfiles, consentimiento, recorridos y aprobación',
    description:
      'Perfiles de cliente, historial de consentimiento, segmentos, plantillas, recorridos, aprobación y la decisión de envío que revisa los mensajes antes de enviarse.',
  },
  hero: {
    kicker: 'Messign Engage',
    title: 'Del contexto a un envío controlado.',
    lede: 'Los equipos trabajan con el contexto del cliente y su consentimiento. Los recorridos necesitan la aprobación de un administrador antes de activarse. Un mensaje de marketing se revisa cuando se despacha, y una decisión bloqueada o aplazada registra su motivo.',
    developer: 'Resumen para desarrolladores',
    howItWorks: 'Cómo trabaja un equipo',
  },
  heroStage: {
    label: 'Vista previa ilustrativa · datos de ejemplo',
    profile: {
      title: 'Perfil de cliente',
      value: 'Cliente de ejemplo',
      externalId: 'ID externo',
      externalIdValue: 'customer-1001',
      consentLabel: 'Consentimiento de marketing, correo electrónico:',
      consentValue: 'No registrado',
    },
    journey: {
      title: 'Recorrido: mensaje de seguimiento',
      approved: 'Aprobado',
      approvedBy: 'por un administrador',
      active: 'Activo',
      messageStep: 'Paso de mensaje: correo, en cola',
    },
    decision: {
      title: 'Decisión de envío, al despachar',
      blocked: 'Bloqueado',
      reason: 'Se requiere consentimiento de marketing antes de poder enviar este mensaje.',
    },
    caption:
      'El orden es aprobación, luego activación y después la decisión de envío al despachar. Las tres tarjetas describen al mismo cliente de ejemplo.',
  },
  profiles: {
    kicker: 'Lo que organiza un equipo',
    title: 'Un perfil por cliente, con su historial conservado.',
    text1:
      'Cada cliente tiene un perfil. Un perfil conserva una dirección de correo electrónico activa y un número de teléfono activo. Cuando cambia una dirección o un número, el valor anterior queda en el historial, para que el cliente siga siendo localizable.',
    text2: 'Los perfiles se añaden mediante importación CSV o a través de la API.',
    label: 'Vista previa ilustrativa · datos de ejemplo',
    tablist: 'Contexto del cliente',
    tabs: {
      profile: 'Perfil',
      consent: 'Historial de consentimiento',
    },
    profilePanel: {
      title: 'Cliente de ejemplo',
      note: 'Un ejemplo genérico, no un cliente real.',
      facts: {
        externalId: 'ID externo',
        externalIdValue: 'customer-1001',
        email: 'Correo electrónico (una dirección activa)',
        emailValue: 'reader@example.com',
        earlier: 'Direcciones anteriores',
        earlierValue: 'Una, conservada como historial',
        consent: 'Consentimiento de marketing, correo electrónico',
        consentValue: 'Revocado, según la entrada de consentimiento más reciente',
      },
    },
    consentPanel: {
      title: 'Historial de consentimiento, correo electrónico, marketing',
      sourceLabel: 'Origen: {source}',
      statuses: {
        granted: 'Otorgado',
        revoked: 'Revocado',
      },
      ledger: {
        revoked: {
          source: 'Enlace de baja',
          note: 'Se registra como una entrada nueva. Para retirar el consentimiento no hace falta ninguna prueba.',
        },
        granted: {
          source: 'Formulario web',
          note: 'Un consentimiento otorgado desde un formulario web registra su prueba: la versión de la política, la fecha y la dirección IP o el canal.',
        },
      },
      current: 'El estado actual es la entrada más reciente. Las entradas anteriores no se editan ni se eliminan.',
    },
  },
  consent: {
    kicker: 'Consentimiento e historial del cliente',
    title: 'El consentimiento se registra como historial, no se sobrescribe.',
    text1:
      'El consentimiento se registra para cada canal y finalidad, con su origen, su fecha y su prueba. Un consentimiento que no llegó a través de IYS necesita prueba. La retirada también se registra, y no necesita ninguna prueba.',
    text2: 'Cada cambio se conserva en el historial del cliente, para que un equipo pueda ver cuándo y cómo se otorgó o se retiró el consentimiento.',
    sourcesLabel: 'Orígenes de consentimiento que registra el producto',
    sources: ['IYS', 'Formulario web', 'Importación', 'API', 'Enlace de baja', 'Palabra clave STOP'],
  },
  segments: {
    kicker: 'Segmentos',
    title: 'Un segmento decide a quién llega un recorrido.',
    text1:
      'Un segmento es una regla sobre atributos del cliente, historial de pedidos, consentimiento y datos de contacto. Un equipo puede ver cuántos clientes coinciden antes de publicar una versión del segmento.',
    text2: 'Una ejecución programada del segmento añade a cada cliente que coincida a un recorrido, una vez por ejecución.',
    exampleLabel: 'Regla de ejemplo · ilustrativa',
    rule: 'Clientes con al menos un pedido en los últimos 30 días y con consentimiento de correo electrónico otorgado.',
    note: 'La vista previa cuenta los clientes que coinciden antes de publicar una versión. Un cliente que ha sido borrado nunca forma parte de un segmento.',
  },
  templates: {
    kicker: 'Plantillas',
    title: 'Una plantilla completa sus variables, o no se envía.',
    text1:
      'Las plantillas de correo electrónico usan variables. Una variable sin valor detiene la generación, así que ningún mensaje sale con un campo en blanco.',
    text2:
      'El correo de marketing debe incluir un enlace de baja en un clic. Sin él, la decisión de envío rechaza el mensaje.',
    exampleLabel: 'Plantilla de ejemplo · ilustrativa',
    note: 'Con un valor para first_name, el asunto se completa. Sin valor, se usa el valor por defecto.',
  },
  journeys: {
    kicker: 'Construir el recorrido',
    title: 'Un recorrido es una secuencia de pasos, cada uno con una sola función.',
    text: 'Un recorrido tiene versiones. Una versión tiene un disparador, sus pasos y, si se desea, un grupo de control. Seleccione un paso para ver qué hace.',
    label: 'Secuencia ilustrativa · datos de ejemplo',
    stepsLabel: 'Pasos del recorrido',
    note: 'Una ruta ilustrada, leída en orden. Las bifurcaciones, las esperas por eventos y los grupos de control no se muestran en esta secuencia.',
    steps: {
      trigger: {
        label: 'Disparador',
        example: 'Ejemplo: un evento de pedido realizado',
        purpose: 'Decide qué clientes inician el recorrido.',
        behaviour: [
          'El disparador es un evento, una llamada a la API, un atributo de fecha o un segmento.',
          'Un cliente que ya está en el recorrido no se inscribe de nuevo. La reinscripción está desactivada salvo que el recorrido la permita.',
          'Un disparador por segmento inscribe a cada cliente coincidente una vez por ejecución programada.',
        ],
      },
      wait: {
        label: 'Espera',
        example: 'Ejemplo: esperar 60 minutos',
        purpose: 'Pausa la ejecución del cliente antes del siguiente paso.',
        behaviour: [
          'Una espera fija dura al menos un minuto.',
          'Una espera por evento termina cuando llega el evento, o cuando vence su tiempo límite. Entonces el recorrido continúa o sale, según la configuración.',
        ],
      },
      message: {
        label: 'Mensaje',
        example: 'Ejemplo: un correo a partir de una plantilla',
        purpose: 'Crea un mensaje para el cliente, a partir de una plantilla aprobada.',
        behaviour: [
          'Crear el mensaje no lo envía. El mensaje queda en cola y la puerta de envío decide al despachar.',
          'El paso usa la única cuenta activa de la empresa para ese canal. Si no hay ninguna, o hay más de una, el paso falla en lugar de adivinar.',
          'Un cliente del grupo de control tiene este paso registrado como excluido, y no se crea ningún mensaje.',
        ],
      },
      exit: {
        label: 'Salida',
        example: 'Ejemplo: la ejecución termina',
        purpose: 'Termina la ejecución del cliente en este recorrido.',
        behaviour: ['La ejecución del cliente termina aquí. Un disparador posterior solo puede volver a iniciar el recorrido si la reinscripción está permitida.'],
      },
    },
  },
  approval: {
    kicker: 'Aprobación antes de la activación',
    title: 'Nada se ejecuta hasta que un administrador lo haya aprobado y activado.',
    text: 'Una versión de recorrido debe aprobarse antes de poder activarse. La aprobación y la activación quedan registradas con quién las realizó y cuándo. Un recorrido activo puede desactivarse en cualquier momento.',
    timelineLabel: 'Del borrador a la decisión de envío',
    moments: {
      draft: { title: 'Versión en borrador', text: 'Un equipo construye la versión. Un borrador no ejecuta ningún paso.' },
      approval: { title: 'Aprobación', text: 'Un administrador aprueba la versión. Se registran quién la aprobó y cuándo.' },
      activation: { title: 'Activación', text: 'La versión pasa a estar activa. La activación se rechaza mientras la versión siga en borrador.' },
      dispatch: { title: 'Despacho del mensaje', text: 'Un mensaje en cola llega a la puerta de envío antes de cualquier envío.', note: 'Crear un mensaje no lo envía.' },
      decision: { title: 'Decisión de envío', text: 'La puerta registra el resultado de este mensaje.', outcome: ': {decision}' },
    },
    note: 'Para esta versión del recorrido, nada se ejecuta antes de la activación, así que sus pasos de mensaje aún no tienen decisiones. Otros recorridos y mensajes tienen sus propias decisiones.',
  },
  decisions: {
    kicker: 'Decisión de envío',
    title: 'Un mensaje de marketing solo se envía cuando una decisión de envío lo permite.',
    text: 'Elija un resultado para ver lo que registra la puerta para un mensaje de ejemplo.',
    label: 'Vista previa ilustrativa · datos de ejemplo',
    groupLabel: 'Resultado a inspeccionar',
    codeLabel: 'Código: {code}',
    reasonsHeading: 'Motivos registrados',
    noReasons: 'No se muestra ningún motivo. La decisión lleva el código allowed y una lista de motivos vacía.',
    messageLabel: 'Mensaje:',
    inspectHeading: 'Lo que el equipo puede revisar después',
    consentInForce: 'Consentimiento vigente en el momento de la decisión: {consent}',
    checksHeading: 'Lo que comprueba la decisión de envío',
    checks: [
      'Antes de enviar un mensaje, la decisión de envío comprueba las supresiones y el límite de presupuesto.',
      'Antes de enviar un mensaje de marketing, también comprueba el consentimiento del cliente, las horas de silencio y el límite de frecuencia.',
      'Para el envío real, también comprueba los elementos de preparación.',
      'Un mensaje que no supera una comprobación se bloquea. Las horas de silencio y el límite de 24 horas de WhatsApp por destinatario pueden hacer que espere en su lugar.',
      'El registro del cliente guarda cada decisión, con los motivos de cualquier bloqueo o espera. Una empresa puede desactivar su envío en cualquier momento.',
    ],
    hold: 'Mientras el envío está desactivado, no se despacha nada y no se escribe ninguna fila de decisión. Eso es una retención, no una decisión.',
    outcomes: {
      blocked: {
        button: 'Bloqueado: sin consentimiento de marketing',
        decision: 'Bloqueado',
        code: 'no_consent',
        reasons: ['Consentimiento: no hay consentimiento de marketing registrado para este cliente y canal.'],
        messageStatus: 'Bloqueado. El mensaje no se envía.',
        consent: 'Ninguno registrado',
        trail: [
          'Decisión: deny, código no_consent, con su motivo indicado',
          'Evento del mensaje: bloqueado, con el mismo código',
          'Paso de mensaje: el mensaje se creó como en cola antes de ejecutar la comprobación',
        ],
      },
      defer: {
        button: 'Aplazado: horas de silencio',
        decision: 'Aplazado',
        code: 'quiet_hours',
        reasons: ['Horas de silencio: las horas de silencio de la empresa están activas, en su zona horaria.'],
        retry: 'Hora de reintento: el fin de las horas de silencio, registrada con la decisión.',
        messageStatus: 'Sigue en cola. Se vuelve a comprobar en la hora de reintento.',
        consent: 'Otorgado (entrada de ejemplo)',
        trail: [
          'Decisión: defer, código quiet_hours, con la hora de reintento registrada',
          'Mensaje: sigue en cola. No se escribe ningún evento de mensaje por una espera',
          'Paso de mensaje: el mensaje se creó como en cola',
        ],
      },
      allow: {
        button: 'Permitido: todas las comprobaciones se cumplen',
        decision: 'Permitido',
        code: 'allowed',
        messageStatus: 'Permitido para enviar. El envío se intenta a continuación, y su resultado se registra por separado.',
        note: 'Una decisión permitida no demuestra que el proveedor haya aceptado el mensaje, ni que se haya entregado.',
        consent: 'Otorgado (entrada de ejemplo)',
        trail: [
          'Decisión: allow, código allowed, con una lista de motivos vacía',
          'Intento de envío: se registra como enviado solo si el proveedor lo acepta. En caso contrario se registra un reintento o un fallo',
          'Informe de entrega: un informe separado del proveedor, si llega más tarde',
        ],
      },
    },
  },
  email: {
    kicker: 'Correo electrónico',
    title: 'El correo sale desde la cuenta propia de la empresa, con baja en un clic.',
    flowLabel: 'Cómo recorre un correo de marketing Engage',
    steps: {
      account: { title: 'Cuenta', text: 'La empresa conecta su cuenta de correo electrónico. El correo se envía desde esa cuenta.' },
      template: { title: 'Plantilla', text: 'Un correo de marketing incluye un enlace de baja en un clic.' },
      decision: {
        title: 'Decisión de envío',
        text: 'Un correo de marketing sin el enlace se rechaza. El envío real también comprueba los elementos de preparación registrados para la empresa.',
      },
      feedback: {
        title: 'Retroalimentación',
        text: 'Los informes de rebote y de queja llegan mediante un webhook firmado. Una dirección se suprime cuando un informe lo indica.',
      },
    },
    note: 'El envío real necesita elementos de preparación registrados para la empresa. Esta página no afirma que el envío real esté disponible.',
  },
  closing: {
    kicker: 'Siguiente',
    title: 'Lea el resumen para desarrolladores, o inicie sesión en su espacio de trabajo.',
    navLabel: 'Siguientes pasos',
    developer: 'Resumen para desarrolladores',
    login: 'Inicie sesión en su espacio de trabajo',
    howItWorks: 'Cómo trabaja un equipo',
  },
};
