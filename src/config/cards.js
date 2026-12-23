// Cartas especiales que aparecen en las preguntas 5, 10, 15, 20…
export const CARD_INFO = {
  reverse: {
    icon: '↩️',
    title: '¡Al revés!',
    short: 'Vota a quien sea MENOS probable.',
    description: 'Esta vez gana quien reciba menos votos. Piensa bien: no votes a la persona que mejor encaja, sino a la que menos encaja. Esta ronda no suma a la clasificación final.'
  },
  anecdote: {
    icon: '🎙️',
    title: 'Prueba viviente',
    short: 'Habrá que demostrarlo con una anécdota real.',
    description: 'Votad a quien mejor encaja con la pregunta. Después, alguien contará en 20 segundos un momento real que demuestre por qué la persona ganadora encaja tan bien.'
  },
  duel: {
    icon: '⚔️',
    title: 'Duelo',
    short: 'Las personas más votadas se enfrentarán en una segunda votación.',
    description: 'Primero votad como siempre. Después, cada finalista podrá defender por qué encaja con la pregunta o contar una prueba viviente, y habrá una segunda votación solo entre las personas finalistas.'
  },
  family: {
    icon: '💌',
    title: 'Pregunta de la familia',
    short: 'Esta pregunta la ha escrito alguien de la familia.',
    description: 'Alguien propuso esta pregunta antes de empezar y el administrador la aprobó sin saber quién la escribió. ¡A votar!'
  }
};

export const cardInfo = (type) => CARD_INFO[type] ?? null;
