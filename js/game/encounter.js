/**
 * The dungeon's encounters as plain data. No DOM here, so it can be tested with `node --test`.
 *
 * An encounter is the monsters of one room: random creatures from the monster pool.
 * Its size depends on the party: 2 creatures for one player, and one more for each
 * player after that (3 players fight 4 creatures).
 */

/** How many players a party can have, typed on the Game screen when a game starts. */
export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 8;

/** One player fights this many creatures. */
export const BASE_CREATURES = 2;

export function clampPlayers(players) {
  const count = Math.round(Number(players));
  if (!Number.isFinite(count)) return MIN_PLAYERS;
  return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, count));
}

/** How many creatures a room has for this party: 2, plus 1 for each player after the first. */
export function creatureCount(players) {
  return BASE_CREATURES + clampPlayers(players) - 1;
}

/** Only creatures can be monsters, whatever else the pool holds. */
export function isMonster(card) {
  const types = [card.typeLine, ...(card.faces || []).map((face) => face.typeLine)];
  return types.some((typeLine) => /\bCreature\b/.test(typeLine || ''));
}

/**
 * Picks `count` different cards from the pool, each equally likely.
 * random is a function returning a number in [0, 1), like Math.random.
 * The pool itself is not changed. A pool smaller than `count` gives all of it.
 */
export function pickRandom(pool, count, random = Math.random) {
  const cards = [...pool];
  const size = Math.min(count, cards.length);
  for (let i = 0; i < size; i++) {
    const j = i + Math.floor(random() * (cards.length - i));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards.slice(0, size);
}

/** The monsters of a room for this party: creatureCount(players) different creatures from the pool. */
export function makeEncounter(pool, players, random = Math.random) {
  return pickRandom(pool.filter(isMonster), creatureCount(players), random);
}
