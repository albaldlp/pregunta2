// Cartas especiales que aparecen en las preguntas 5, 10, 15, 20…
export const CARD_INFO = {
  reverse: {
    icon: '↩️',
    title: '¡Al revés!',
    short: 'Vota a quien sea MENOS probable.',
    description: 'Esta vez gana quien reciba menos votos. Piensa bien: no votes a la persona que mejor encaja, sino a la que menos encaja. Esta ronda no suma a la clasificación final.'
  },
  imitation: {
    icon: '🎭',
    title: 'Imitación',
    short: 'La persona ganadora tendrá que imitarlo.',
    description: 'Votad como siempre. Cuando salga la persona ganadora, tendrá que imitar cómo reaccionaría en esa situación.'
  },
  anecdote: {
    icon: '🎙️',
    title: 'Anécdota relámpago',
    short: 'Habrá que contar una historia real en 20 segundos.',
    description: 'Votad como siempre. Después, la persona ganadora o un voluntario contará una vez en la que aquello ocurrió de verdad.'
  },
  duel: {
    icon: '⚔️',
    title: 'Duelo',
    short: 'Las personas más votadas se enfrentarán en una segunda votación.',
    description: 'Primero votad como siempre. Después, las personas finalistas podrán defenderse o contar una anécdota y habrá una segunda votación solo entre ellas.'
  },
  family: {
    icon: '💌',
    title: 'Pregunta de la familia',
    short: 'Esta pregunta la ha escrito alguien de la familia.',
    description: 'Alguien propuso esta pregunta antes de empezar y el administrador la aprobó sin saber quién la escribió. ¡A votar!'
  }
};

export const cardInfo = (type) => CARD_INFO[type] ?? null;
