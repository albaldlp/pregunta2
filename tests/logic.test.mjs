import test from 'node:test';
import assert from 'node:assert/strict';
import { roundSummary, duelFinalists, pct, shuffledForRound } from '../src/game/logic.js';

const family = [
  { id: 1, name: 'Alba' },
  { id: 2, name: 'Álex' },
  { id: 3, name: 'Ana' },
  { id: 4, name: 'Dani' }
];
const results = (votes) => votes.map((v, i) => ({ family_id: i + 1, votes: v, voters: [] }));

test('ronda normal: gana quien más votos recibe', () => {
  const s = roundSummary(results([3, 1, 0, 2]), family);
  assert.equal(s.total, 6);
  assert.deepEqual(s.winners.map((w) => w.family_id), [1]);
  assert.deepEqual(s.rest.map((r) => r.family_id), [4, 2]);
  assert.deepEqual(s.zero.map((r) => r.family_id), [3]);
});

test('ronda normal: empate en el primer puesto', () => {
  const s = roundSummary(results([2, 2, 1, 0]), family);
  assert.deepEqual(s.winners.map((w) => w.family_id), [1, 2]);
});

test('al revés: gana quien menos votos recibe, incluido cero', () => {
  const s = roundSummary(results([3, 0, 1, 0]), family, true);
  assert.deepEqual(s.winners.map((w) => w.family_id), [2, 4]);
  assert.deepEqual(s.rest.map((r) => r.family_id), [3, 1]);
});

test('sin votos no hay ganador ni siquiera al revés', () => {
  assert.deepEqual(roundSummary(results([0, 0, 0, 0]), family).winners, []);
  assert.deepEqual(roundSummary(results([0, 0, 0, 0]), family, true).winners, []);
});

test('duelo: primera persona y empatadas en segundo puesto', () => {
  assert.deepEqual(duelFinalists(results([4, 2, 2, 0])), [1, 2, 3]);
});

test('duelo: si hay empate en el primer puesto no entra el segundo', () => {
  assert.deepEqual(duelFinalists(results([3, 3, 1, 0])), [1, 2]);
});

test('duelo: no puede abrirse con una sola persona votada', () => {
  assert.deepEqual(duelFinalists(results([5, 0, 0, 0])), [1]);
  assert.deepEqual(duelFinalists(results([0, 0, 0, 0])), []);
});

test('porcentajes sin decimales', () => {
  assert.equal(pct(1, 3), '33 %');
  assert.equal(pct(2, 3), '67 %');
  assert.equal(pct(1, 2), '50 %');
  assert.equal(pct(0, 0), '0 %');
});

test('fotos mezcladas: mismo orden con la misma semilla y sin perder a nadie', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => ({ id: i + 1 }));
  const a = shuffledForRound(twelve, 'partida:4:vote').map((f) => f.id);
  const b = shuffledForRound(twelve, 'partida:4:vote').map((f) => f.id);
  const c = shuffledForRound(twelve, 'partida:5:vote').map((f) => f.id);
  assert.deepEqual(a, b);
  assert.deepEqual([...a].sort((x, y) => x - y), twelve.map((f) => f.id));
  assert.notDeepEqual(a, twelve.map((f) => f.id));
  assert.notDeepEqual(a, c);
});
