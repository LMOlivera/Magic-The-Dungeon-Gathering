/**
 * The game on the Game screen as plain data, and its save migrations. No DOM or saving here.
 *
 * A game:
 *   version   SAVE_VERSION
 *   players   how many players are in the party (encounter.js clamps it)
 *   room      the room being played, from 1. The rooms played before it are room - 1.
 *   monsters  the current room's creatures: { id, power, toughness }
 *             id        the card's id in the monster pool
 *             power     its current power and toughness, which the table changes as it
 *             toughness fights. They start at the printed values (printedStat). null means
 *                       "not known yet" (a version 1 save): syncWithPool fills it from the pool.
 *
 * A monster is defeated at 0 toughness, and the party can only leave a room once every
 * monster in it is defeated.
 */

import { clampPlayers, makeEncounter } from './encounter.js';

export const SAVE_VERSION = 2;

/** How far the table can push a value, so a slip of the finger stays readable. */
export const MAX_STAT = 99;
export const MIN_POWER = -99;

/**
 * A printed power or toughness as a number. A value that depends on the card's text
 * ("*", "1+*") starts at 0: the table works it out and sets it.
 */
export function printedStat(value) {
  return /^-?\d+$/.test(String(value ?? '').trim()) ? Number(value) : 0;
}

function freshMonster(card) {
  return { id: card.id, power: printedStat(card.power), toughness: Math.max(0, printedStat(card.toughness)) };
}

/** A new game for this party, in its first room. */
export function newGame(pool, players, random = Math.random) {
  const party = clampPlayers(players);
  return {
    version: SAVE_VERSION,
    players: party,
    room: 1,
    monsters: makeEncounter(pool, party, random).map(freshMonster),
  };
}

/**
 * The XP a monster gives the player who defeats it: its mana value. An {X} in the cost
 * counts as 0, as on the printed card (Mikaeus, the Lunarch, {X}{W}, gives 1).
 */
export function xpReward(card) {
  const value = Number(card?.manaValue);
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

export const isDefeated = (monster) => monster.toughness != null && monster.toughness <= 0;

/** The party can leave the room once every monster is at 0 toughness. */
export function roomCleared(game) {
  return game.monsters.every(isDefeated);
}

/** The party moves on: the next room, with new monsters. Only once the room is cleared. */
export function nextRoom(game, pool, random = Math.random) {
  if (!roomCleared(game)) return game;
  return {
    ...game,
    room: game.room + 1,
    monsters: makeEncounter(pool, game.players, random).map(freshMonster),
  };
}

/**
 * Changes a monster's power or toughness by `step`. stat is 'power' or 'toughness'.
 * Toughness stops at 0 (the monster is defeated); both stop at MAX_STAT, and power at MIN_POWER.
 */
export function changeStat(game, index, stat, step) {
  const monster = game.monsters[index];
  if (!monster || (stat !== 'power' && stat !== 'toughness')) return game;
  const low = stat === 'toughness' ? 0 : MIN_POWER;
  const value = Math.min(MAX_STAT, Math.max(low, (monster[stat] ?? 0) + step));
  if (value === monster[stat]) return game;
  const monsters = game.monsters.map((entry, i) => (i === index ? { ...entry, [stat]: value } : entry));
  return { ...game, monsters };
}

/**
 * The game checked against the monster pool once it loads: the values a version 1 save
 * didn't have come from the printed card, and a monster no longer in the pool is dropped,
 * since nobody could see or defeat it. Returns the same game if nothing changed.
 */
export function syncWithPool(game, pool) {
  const byId = new Map(pool.map((card) => [card.id, card]));
  const known = (monster) => byId.has(monster.id);
  const complete = (monster) => monster.power != null && monster.toughness != null;
  if (game.monsters.every((monster) => known(monster) && complete(monster))) return game;
  const monsters = game.monsters.filter(known).map((monster) => {
    if (complete(monster)) return monster;
    const printed = freshMonster(byId.get(monster.id));
    return { ...monster, power: monster.power ?? printed.power, toughness: monster.toughness ?? printed.toughness };
  });
  return { ...game, monsters };
}

/**
 * The current room's creatures with their current values: { card, monster, index }.
 * Monsters whose id is missing from the pool are skipped.
 */
export function roomMonsters(game, pool) {
  const byId = new Map(pool.map((card) => [card.id, card]));
  return game.monsters
    .map((monster, index) => ({ card: byId.get(monster.id), monster, index }))
    .filter((entry) => entry.card);
}

const statOrNull = (value, low) => (Number.isFinite(value) ? Math.min(MAX_STAT, Math.max(low, Math.round(value))) : null);

/**
 * A saved game, brought up to SAVE_VERSION. Returns null for anything that isn't a game,
 * and { newer: true } for a save from a newer version, which must not be touched.
 *   Version 1 kept only the monsters' ids. Version 2 adds their current power and
 *   toughness; a version 1 monster gets null for both, filled from the pool (syncWithPool).
 */
export function upgradeSave(saved) {
  if (!saved || typeof saved !== 'object') return null;
  if (saved.version > SAVE_VERSION) return { newer: true };
  if (saved.version !== 1 && saved.version !== 2) return null;
  const monsters = Array.isArray(saved.monsters) ? saved.monsters : [];
  return {
    version: SAVE_VERSION,
    players: clampPlayers(saved.players),
    room: Math.max(1, Math.round(Number(saved.room)) || 1),
    monsters: saved.version === 1
      ? monsters.filter((id) => typeof id === 'string').map((id) => ({ id, power: null, toughness: null }))
      : monsters
        .filter((monster) => monster && typeof monster.id === 'string')
        .map((monster) => ({ id: monster.id, power: statOrNull(monster.power, MIN_POWER), toughness: statOrNull(monster.toughness, 0) })),
  };
}
