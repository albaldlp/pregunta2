// Conexión con la base de datos. Todo pasa por funciones RPC protegidas por token.
import { supabase } from './supabase.js';

const KEY = 'lds.token';
export const getToken = () => localStorage.getItem(KEY);
export const setToken = (t) => localStorage.setItem(KEY, t);
export const clearToken = () => { localStorage.removeItem(KEY); sessionStorage.removeItem('lds.family'); };

async function rpc(fn, args) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(/fetch|network/i.test(error.message) ? 'Sin conexión. Reintentando…' : error.message);
  return data;
}

export const createGame = (total) => rpc('create_game', { p_total: total });
export const joinGame = (code) => rpc('join_game', { p_code: code });
export const chooseIdentity = (token, id) => rpc('choose_identity', { p_token: token, p_family: id });
export const getState = (token) => rpc('get_state', { p_token: token });
export const startGame = (token) => rpc('start_game', { p_token: token });
export const castVote = (token, id) => rpc('cast_vote', { p_token: token, p_target: id });
export const closeVoting = (token) => rpc('close_voting', { p_token: token });
export const nextQuestion = (token) => rpc('next_question', { p_token: token });
export const kickPlayer = (token, id) => rpc('kick_player', { p_token: token, p_family: id });

// Nombres y fotos: se piden una vez y se guardan en memoria como blobs.
export async function getFamily(token) {
  let raw = null;
  try { raw = JSON.parse(sessionStorage.getItem('lds.family')); } catch { /* sin caché */ }
  if (!raw) {
    raw = await rpc('get_family', { p_token: token });
    try { sessionStorage.setItem('lds.family', JSON.stringify(raw)); } catch { /* demasiado grande: no pasa nada */ }
  }
  return Promise.all(raw.map(async (f) => ({
    id: f.id,
    name: f.name,
    photo: URL.createObjectURL(await (await fetch(f.photo)).blob())
  })));
}

// Tiempo real: un "aviso" por un canal con el id (secreto) de la partida.
// Los datos nunca viajan por el canal: al recibir el aviso se vuelve a pedir el estado.
let channel = null, channelId = null;
export function listen(gameId, onPing) {
  if (channelId === gameId) return;
  if (channel) supabase.removeChannel(channel);
  channelId = gameId;
  channel = supabase.channel('g-' + gameId).on('broadcast', { event: 'ping' }, onPing).subscribe();
}
export const notify = () => channel?.send({ type: 'broadcast', event: 'ping', payload: {} });
export function stopListening() {
  if (channel) supabase.removeChannel(channel);
  channel = null; channelId = null;
}
