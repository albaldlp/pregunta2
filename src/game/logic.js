// Lógica pura del juego: ranking, empates y porcentajes (sin nada de pantalla ni red).

// Ordena por votos (y por nombre si hay igualdad) y asigna posición con empates (1,1,3…).
export function rank(list, family) {
  const name = (id) => family.find((f) => f.id === id)?.name ?? '';
  const sorted = [...list].sort((a, b) => b.votes - a.votes || name(a.family_id).localeCompare(name(b.family_id), 'es'));
  return sorted.map((r) => ({
    ...r,
    name: name(r.family_id),
    rank: 1 + sorted.filter((o) => o.votes > r.votes).length
  }));
}

export function roundSummary(results, family) {
  const ranked = rank(results, family);
  const total = ranked.reduce((s, r) => s + r.votes, 0);
  const top = ranked[0]?.votes ?? 0;
  const winners = total > 0 ? ranked.filter((r) => r.votes === top) : [];
  return {
    total, top, winners,
    rest: ranked.filter((r) => r.votes > 0 && !winners.includes(r)),
    zero: ranked.filter((r) => r.votes === 0)
  };
}

export const pct = (v, total) => (total ? ((v / total) * 100).toFixed(1).replace('.', ',') : '0') + ' %';
export const votesWord = (n) => (n === 1 ? 'voto' : 'votos');
export const joinNames = (names) =>
  names.length > 1 ? names.slice(0, -1).join(', ') + ' y ' + names.at(-1) : names[0] ?? '';
