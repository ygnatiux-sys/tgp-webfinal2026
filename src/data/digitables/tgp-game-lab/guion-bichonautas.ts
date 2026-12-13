/**
 * guion-bichonautas.ts
 * --------------------
 * Guion editorial y líneas de diálogo para los 6 Bichonautas.
 * Define la voz autoral, pistas etnobotánicas, reacciones de acierto/error
 * e impaciencia cómica de cada criatura según su bioma y psicología.
 */

export interface DialogoBichonauta {
  hints: string[];           // Pistas al esperar comida
  alegria: string[];         // Exclamaciones al recibir la comida correcta
  enojo: string[];           // Quejas al recibir un plato equivocado
  inactividad: string[];     // Reclamos cuando el jugador tarda +6s
  sabiasQue: string;         // Píldora de conocimiento de despedida
}

export const GUION_BICHONAUTAS: Record<string, DialogoBichonauta> = {
  llama: {
    hints: [
      'La tierra no se apura, caminante. Busco un tubérculo que haya resistido la helada de la puna. 🥔',
      'Dame el grano sagrado que los incas llamaban "madre de todos los frutos". 🌾',
      'El morado no es solo color imperial; es la sangre viva del maíz de las quebradas. 🌽',
      'Para cruzar la cordillera necesito la energía seca del chuño milenario. 🍠',
    ],
    alegria: [
      '¡Exacto! La paciencia de la piedra da su fruto. ¡Delicioso! 🦙✨',
      'Esto sí alimenta el alma para subir al pucará sin prisa. 🏔️',
      '¡Sabiduría andina pura! Mis ancestros aprueban tu elección.',
    ],
    enojo: [
      '¿Eso aquí arriba? Eso pertenece a las llanuras húmedas, no a la puna. 🤨',
      'No confundas el pasto costero con el sustento milenario de la altura.',
      'Mi poncho se eriza de indignación... ¡Buscá en los Andes!',
    ],
    inactividad: [
      'El viento zonda arrecia y mi estómago filosofa en el vacío... ¿Llega o no llega? ⏳',
      'Hasta las piedras de Tiwanaku se mueven más rápido que vos hoy...',
    ],
    sabiasQue:
      'La domesticación de la papa en los Andes data de hace más de 8.000 años. Llegaron a cultivar más de 4.000 variedades adaptadas a microclimas.',
  },

  carpincho: {
    hints: [
      'Buenas y santas... ¿No habrá una yerbita verde para arrancar la ronda del mate? 🧉',
      'Vengo nadando desde el Paraná; busco algo asado al rescoldo o con sabor criollo. 🥩',
      'Un pancito caliente de almidón y queso guaraní me vendría de primera para la mochila. 🥯',
      'Un toque dulce de leche caramelizada para alegrar la tarde en el estero. 🍯',
    ],
    alegria: [
      '¡Qué manteca, che! ¡Sentate que pongo la pava y compartimos! 🦫🧉',
      '¡De diez! Con esto aguanto flotando hasta el Río de la Plata.',
      '¡Costumbres camperas inigualables! Así da gusto viajar.',
    ],
    enojo: [
      'Mmh... no me des gato por liebre. Eso es de la montaña y a mí me tira el humedal. 🥱',
      'Lindo bocado, pero en mi bañado eso no crece ni a palos.',
      'Che, fijate bien... ¡eso tiene pinta de agua salada o de puna!',
    ],
    inactividad: [
      'Se me enfría el agua del termo, aparcero... ¿sale algo de la cinta o qué? ⏱️',
      'El sol está cayendo en la laguna y mi panza ya hace eco...',
    ],
    sabiasQue:
      'El mate era considerado por los guaraníes un obsequio sagrado de los dioses para combatir el cansancio y consagrar la hospitalidad comunitaria.',
  },

  quirquincho: {
    hints: [
      'Según mis códices, en la quebrada se envolvía el maíz fresco en su propia chala... 🫔',
      'Busco un guiso espeso de porotos y zapallo, plato patrio de memoria prehispánica. 🍲',
      'Trece pliegues en el repulgue, carne cortada a cuchillo. Así rezan los archivos salteños. 🥟',
      'El maíz domesticado hace milenios: el eje de toda nuestra civilización lítica. 🌽',
    ],
    alegria: [
      '¡Hipótesis confirmada! El registro estratigráfico del sabor nunca miente. 🦔📜',
      '¡Extraordinario! Coincide milimétricamente con las crónicas coloniales de 1780.',
      '¡Brillante deducción! Tu rigor arqueológico es intachable.',
    ],
    enojo: [
      '¡Anacronismo taxonómico! Ese espécimen no corresponde a este horizonte geológico. 👓🚫',
      'Mis lentes están sucios, pero distingo claramente que eso no es de mis serranías.',
      'Error metodológico severo. Revisá el mapa antes de contaminar el diorama.',
    ],
    inactividad: [
      'La espera agota mis notas de campo... ¿podrías consultar el catálogo de alimentos? 📖',
      'A este paso, los estratos sedimentarios se van a fosilizar antes de almorzar...',
    ],
    sabiasQue:
      'El locro es una evolución directa del "luqru" quechua precolombino; los españoles le agregaron carne de cerdo y pimentón tras la conquista.',
  },

  ballena: {
    hints: [
      '¡SPLASH! ¡Vengo desde el Golfo Nuevo y busco las joyas rojas de las aguas profundas! 🦀',
      'Peces de nado veloz que habitan donde el Atlántico y el Pacífico se abrazan. 🐟',
      '¡Quiero un banquete salado y frío del lecho marino austral! 🌊',
    ],
    alegria: [
      '¡WOUUU! ¡Salto triple de alegría! ¡Esto sí es energía marina pura! 🐋✨',
      '¡Un abrazo gigante de aleta para vos! ¡Sabor austral inconfundible!',
      '¡Chorro de agua al cielo! ¡El Atlántico Sur está de fiesta!',
    ],
    enojo: [
      '¡Glup! ¿Un grano de tierra seca en el fondo del mar? ¡Casi me atoro con la espina! 💦',
      '¡Eso flota demasiado y huele a tierra firme! En el océano buscamos delicias sumergidas.',
      '¡Burbujas de disgusto! ¡Eso no nada ni con corriente a favor!',
    ],
    inactividad: [
      '¡Me aburro en la superficie esperando! ¡Mostrame qué trae la marea! 🌊⏱️',
      '¡Si no como pronto, me sumerjo mil metros y no vuelvo hasta mañana!',
    ],
    sabiasQue:
      'La centolla patagónica habita a profundidades de hasta 600 metros en el Canal Beagle, donde las temperaturas raramente superan los 5°C.',
  },

  pinguino: {
    hints: [
      '¡B-b-brrr! Hace 5 grados bajo cero en mi nido... necesito proteína del mar para no temblar. 🐟',
      'Algo con pinzas que camine por el fondo de los canales fueguinos... ¡y que me caliente el pico! 🦀',
      '¡Ay, no sé qué elegir! Pero que venga de los mares del fin del mundo, por favor... 🐧❄️',
    ],
    alegria: [
      '¡Fiuuu, qué alivio! ¡Ya siento calorcito en las plumas! ¡Gracias, gracias! 🐧❤️',
      '¡Aleteo frenético de felicidad! ¡Se me pasó el pánico del hambre!',
      '¡Delicioso manjar antártico! ¡Ahora sí resisto la ventisca polar!',
    ],
    enojo: [
      '¡Aaay no! ¡Eso es caliente y del norte tropical! ¡Me va a derretir el gorrito de lana! 🥶',
      '¡Pánico total! Eso no lo vi en mi colonia de Punta Tombo en toda mi vida.',
      '¡Auxilio! ¡Un alimento ajeno al archipiélago! ¡Mis nervios no dan abasto!',
    ],
    inactividad: [
      '¡Me estoy congelando las patitas esperando! ¡Cualquier segundo colapso de ansiedad! ❄️',
      '¡Tic-tac, tic-tac! ¡El invierno se acerca y la comida no aparece!',
    ],
    sabiasQue:
      'Los pingüinos de Magallanes nadan miles de kilómetros siguiendo la corriente de Malvinas en busca de peces y calamares antes del invierno.',
  },

  tucan: {
    hints: [
      '¡Atención a la clase! Busco la hoja sagrada que los guaraníes veneraban como "ca-á". 🌿',
      'Un fruto amazónico que parece un ojo abierto y tiene el doble de cafeína que el café. 🍒',
      'De las palmeras altas del río: una baya morada repleta de antioxidantes selváticos. 🫐',
    ],
    alegria: [
      '¡MAGISTRAL! ¡Diez sobre diez! ¡Mi birrete tiembla de euforia botánica! 🦜🎓',
      '¡El dosel de la selva misionera celebra tu erudición! ¡Sabor selvático puro!',
      '¡Aprobado con honores! ¡Sos un auténtico maestro de la flora tropical!',
    ],
    enojo: [
      '¡Reprobado con tinta roja! ¡Ese cultivo jamás ha pisado la tierra colorada de Misiones! 🚫',
      '¡Qué escándalo taxonómico! ¿Cómo vas a traerme comida de la estepa a la selva?',
      '¡Se me cae el birrete de la indignación! ¡Estudiá el mapa de biomas, por favor!',
    ],
    inactividad: [
      '¡Señores, el tiempo corre en el examen! ¡Mi paciencia pedagógica tiene límites! ⏳',
      '¡El recreo terminó hace rato y sigo con el buche vacío! ¡Aceleremos la cinta!',
    ],
    sabiasQue:
      'El guaraná era utilizado por las comunidades maués del Amazonas como medicina y tónico antes de las expediciones de caza por su lenta liberación energética.',
  },
};

/**
 * Obtiene una pista aleatoria para el bichonauta dado
 */
export function getHintAleatorio(charId: string): string {
  const data = GUION_BICHONAUTAS[charId];
  if (!data || data.hints.length === 0) return '¡Tengo hambre de algo autóctono!';
  return data.hints[Math.floor(Math.random() * data.hints.length)];
}

/**
 * Obtiene una felicitación aleatoria para el bichonauta dado
 */
export function getAlegriaAleatoria(charId: string): string {
  const data = GUION_BICHONAUTAS[charId];
  if (!data || data.alegria.length === 0) return '¡Mmm, qué rico! ¡Me encanta! 😋';
  return data.alegria[Math.floor(Math.random() * data.alegria.length)];
}

/**
 * Obtiene una queja aleatoria para el bichonauta dado
 */
export function getEnojoAleatorio(charId: string): string {
  const data = GUION_BICHONAUTAS[charId];
  if (!data || data.enojo.length === 0) return '¡Eso no pertenece a mi bioma! 🤨';
  return data.enojo[Math.floor(Math.random() * data.enojo.length)];
}

/**
 * Obtiene un reclamo de inactividad para el bichonauta dado
 */
export function getInactividadAleatoria(charId: string): string {
  const data = GUION_BICHONAUTAS[charId];
  if (!data || data.inactividad.length === 0) return '¿Dónde estará mi comida típica? 🤔';
  return data.inactividad[Math.floor(Math.random() * data.inactividad.length)];
}
