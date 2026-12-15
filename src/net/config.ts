/**
 * The shared realtime project. Broadcast and presence only: nothing here reads or writes a table,
 * signs anyone in, calls a function or touches storage.
 */
export const SUPABASE_URL = 'https://qhiddojozadcdafzaptx.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_CLr8K1b9RJwGGDkqMtnQYg__fYYarZa';
/** Every channel this game opens starts with this. Never use another game's prefix. */
export const CHANNEL_PREFIX = 'tunnelrats:';

export const MAX_PLAYERS = 4;
export const MIN_TO_START = 2;
/** Most messages a client sends in one second. Positions and world changes ride in one batch. */
export const SEND_HZ = 12;
export const CODE_LENGTH = 4;

export const roomChannel = (code: string): string => `${CHANNEL_PREFIX}room:coop:${code}`;
