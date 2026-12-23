// Lógica pura del juego: ranking, empates, porcentajes y duelo.
// Sin pantalla ni red, para poder probarla con Node.

const nameOf = (family, id) => family.find((f) => f.id === id)?.name ?? '';

// Ordena por votos (y por nombre si hay igualdad) y asigna posición con empates (1,1,3…).
export function rank(list, family) {
  const sorted = [...list].sort(
    (a, b) => b.votes - a.votes || nameOf(family, a.family_id).localeCompare(nameOf(family, b.family_id), 'es')
  );
  return sorted.map((r) => ({
    ...r,
    name: nameOf(family, r.family_id),
    rank: 1 + sorted.filter((o) => o.votes > r.votes).length
  }));
}

// En una ronda normal gana quien más votos recibe. En «Al revés» gana
// quien menos recibe, incluido cero, siempre que alguien haya votado.
export function roundSummary(results, family, reverse = false) {
  const total = results.reduce((s, r) => s + r.votes, 0);

  if (reverse) {
    const ranked = [...results]
      .map((r) => ({ ...r, name: nameOf(family, r.family_id) }))
      .sort((a, b) => a.votes - b.votes || a.name.localeCompare(b.name, 'es'));
    const bottom = ranked[0]?.votes ?? 0;
    const winners = total > 0 ? ranked.filter((r) => r.votes === bottom) : [];
    return {
      total,
      top: bottom,
      bottom,
      winners,
      rest: ranked.filter((r) => !winners.includes(r)),
      zero: []
    };
  }

  const ranked = rank(results, family);
  const top = ranked[0]?.votes ?? 0;
  const winners = total > 0 ? ranked.filter((r) => r.votes === top) : [];
  return {
    total,
    top,
    bottom: ranked.at(-1)?.votes ?? 0,
    winners,
    rest: ranked.filter((r) => r.votes > 0 && !winners.includes(r)),
    zero: ranked.filter((r) => r.votes === 0)
  };
}

// Finalistas del duelo: todas las personas empatadas en el primer puesto;
// si solo hay una primera, se añaden las empatadas en el segundo puesto.
export function duelFinalists(results) {
  const voted = results.filter((r) => r.votes > 0);
  if (!voted.length) return [];
  const levels = [...new Set(voted.map((r) => r.votes))].sort((a, b) => b - a);
  const first = voted.filter((r) => r.votes === levels[0]);
  const finalists = first.length > 1
    ? first
    : voted.filter((r) => r.votes === levels[0] || r.votes === levels[1]);
  return finalists.map((r) => r.family_id).sort((a, b) => a - b);
}

export const pct = (v, total) => (total ? ((v / total) * 100).toFixed(1).replace('.', ',') : '0') + ' %';
export const votesWord = (n) => (n === 1 ? 'voto' : 'votos');
export const joinNames = (names) =>
  names.length > 1 ? names.slice(0, -1).join(', ') + ' y ' + names.at(-1) : names[0] ?? '';
