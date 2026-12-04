import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { MIN_PLAYERS, MAX_PLAYERS, clampPlayers, creatureCount, isMonster, pickRandom, makeEncounter } from '../js/game/encounter.js';
import {
  SAVE_VERSION, MAX_STAT, MIN_POWER, printedStat, newGame, nextRoom, roomMonsters, upgradeSave,
  changeStat, isDefeated, roomCleared, syncWithPool, xpReward,
} from '../js/game/model.js';

/** A repeatable stand-in for Math.random. */
function fakeRandom(seed = 1) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const creature = (id, power = '2', toughness = '3') => ({ id, name: `Creature ${id}`, typeLine: 'Legendary Creature — Spirit', power, toughness, faces: [] });
const pool = Array.from({ length: 20 }, (_, i) => creature(`c${i}`));

test('one player fights 2 creatures, and each player after the first adds one', () => {
  assert.equal(creatureCount(1), 2);
  assert.equal(creatureCount(2), 3);
  assert.equal(creatureCount(3), 4);
  assert.equal(creatureCount(MAX_PLAYERS), MAX_PLAYERS + 1);
});

test('the party size stays between the limits', () => {
  assert.equal(clampPlayers(0), MIN_PLAYERS);
  assert.equal(clampPlayers(-3), MIN_PLAYERS);
  assert.equal(clampPlayers(99), MAX_PLAYERS);
  assert.equal(clampPlayers('3'), 3);
  assert.equal(clampPlayers(undefined), MIN_PLAYERS);
});

test('only creatures are monsters', () => {
  assert.ok(isMonster(creature('a')));
  assert.ok(isMonster({ typeLine: 'Legendary Artifact Creature — Golem' }));
  assert.ok(!isMonster({ typeLine: 'Instant' }));
  assert.ok(!isMonster({ typeLine: 'Artifact — Equipment' }));
  assert.ok(isMonster({ typeLine: 'Enchantment // Creature', faces: [{ typeLine: 'Enchantment' }, { typeLine: 'Creature — Elf' }] }));
});

test('an encounter has different creatures from the pool, as many as the party needs', () => {
  for (let players = MIN_PLAYERS; players <= MAX_PLAYERS; players++) {
    for (let seed = 1; seed <= 50; seed++) {
      const monsters = makeEncounter(pool, players, fakeRandom(seed));
      assert.equal(monsters.length, creatureCount(players));
      assert.equal(new Set(monsters).size, monsters.length, 'no repeats');
      for (const card of monsters) assert.ok(pool.includes(card));
    }
  }
});

test('an encounter leaves out what is not a creature, and a small pool gives what it has', () => {
  const mixed = [creature('a'), { id: 's', typeLine: 'Sorcery' }, creature('b')];
  const monsters = makeEncounter(mixed, 8, fakeRandom(3));
  assert.deepEqual(monsters.map((card) => card.id).sort(), ['a', 'b']);
  assert.deepEqual(pickRandom([], 3), []);
});

test('every creature can come up', () => {
  const seen = new Set();
  const random = fakeRandom(42);
  for (let i = 0; i < 500; i++) for (const card of makeEncounter(pool, 1, random)) seen.add(card.id);
  assert.equal(seen.size, pool.length);
});

test('the real monster pool has enough creatures for the biggest party', () => {
  const real = JSON.parse(readFileSync(new URL('../data/akashicos.json', import.meta.url))).cards;
  assert.ok(real.filter(isMonster).length >= creatureCount(MAX_PLAYERS));
});

/** Brings every monster of the game to 0 toughness. */
function defeatAll(game) {
  let result = game;
  result.monsters.forEach((monster, index) => { result = changeStat(result, index, 'toughness', -MAX_STAT); });
  return result;
}

test('printed values become numbers; values that depend on the text start at 0', () => {
  assert.equal(printedStat('3'), 3);
  assert.equal(printedStat('-2'), -2);
  assert.equal(printedStat('0'), 0);
  assert.equal(printedStat('*'), 0);
  assert.equal(printedStat('1+*'), 0);
  assert.equal(printedStat(null), 0);
});

test('a new game starts in room 1 with the party and its monsters at their printed values', () => {
  const game = newGame(pool, 3, fakeRandom(5));
  assert.equal(game.version, SAVE_VERSION);
  assert.equal(game.players, 3);
  assert.equal(game.room, 1);
  assert.equal(game.monsters.length, 4);
  for (const monster of game.monsters) assert.deepEqual({ power: monster.power, toughness: monster.toughness }, { power: 2, toughness: 3 });
  assert.deepEqual(roomMonsters(game, pool).map((entry) => entry.card.id), game.monsters.map((monster) => monster.id));
  assert.deepEqual(roomMonsters(game, pool).map((entry) => entry.index), [0, 1, 2, 3]);
});

test('a printed negative toughness starts at 0', () => {
  const game = newGame([creature('odd', '-2', '-1')], 1, fakeRandom(1));
  assert.deepEqual(game.monsters[0], { id: 'odd', power: -2, toughness: 0 });
});

test('power and toughness change one step at a time, within their limits', () => {
  let game = newGame(pool, 1, fakeRandom(2));
  game = changeStat(game, 0, 'power', +1);
  game = changeStat(game, 1, 'toughness', -1);
  assert.equal(game.monsters[0].power, 3);
  assert.equal(game.monsters[1].toughness, 2);
  assert.equal(changeStat(game, 1, 'toughness', -10).monsters[1].toughness, 0, 'toughness stops at 0');
  assert.equal(changeStat(game, 0, 'power', -500).monsters[0].power, MIN_POWER, 'power can go below 0');
  assert.equal(changeStat(game, 0, 'power', 500).monsters[0].power, MAX_STAT);
});

test('changing a value leaves the old game alone, and a change that does nothing gives the same game', () => {
  const game = newGame(pool, 1, fakeRandom(2));
  const changed = changeStat(game, 0, 'toughness', -1);
  assert.equal(game.monsters[0].toughness, 3);
  assert.notEqual(changed, game);
  const floored = changeStat(changed, 0, 'toughness', -10);
  assert.equal(changeStat(floored, 0, 'toughness', -1), floored);
  assert.equal(changeStat(game, 9, 'power', 1), game, 'no such monster');
  assert.equal(changeStat(game, 0, 'name', 1), game, 'no such value');
});

test('a monster at 0 toughness is defeated, and the room is cleared when all are', () => {
  let game = newGame(pool, 2, fakeRandom(4));
  assert.ok(!roomCleared(game));
  game = changeStat(game, 0, 'toughness', -3);
  assert.ok(isDefeated(game.monsters[0]));
  assert.ok(!roomCleared(game), 'the others still stand');
  game = defeatAll(game);
  assert.ok(roomCleared(game));
  assert.ok(roomCleared(changeStat(game, 0, 'power', 5)), 'power does not matter');
});

test('the party only moves on once the room is cleared', () => {
  const game = newGame(pool, 2, fakeRandom(5));
  assert.equal(nextRoom(game, pool, fakeRandom(6)), game, 'monsters still standing');
  const next = nextRoom(defeatAll(game), pool, fakeRandom(6));
  assert.equal(next.room, 2);
  assert.equal(next.players, 2);
  assert.equal(next.monsters.length, 3);
  assert.ok(next.monsters.every((monster) => monster.toughness === 3), 'fresh monsters');
});

test('checking against the pool fills missing values and drops monsters no longer in it', () => {
  const game = { version: SAVE_VERSION, players: 1, room: 3, monsters: [
    { id: 'c1', power: null, toughness: null },
    { id: 'gone', power: 1, toughness: 1 },
    { id: 'c2', power: 7, toughness: 0 },
  ] };
  const synced = syncWithPool(game, pool);
  assert.deepEqual(synced.monsters, [{ id: 'c1', power: 2, toughness: 3 }, { id: 'c2', power: 7, toughness: 0 }]);
  assert.equal(syncWithPool(synced, pool), synced, 'nothing to change');
});

test('saves are read back, cleaned up or refused', () => {
  assert.equal(upgradeSave(null), null);
  assert.equal(upgradeSave('nope'), null);
  assert.equal(upgradeSave({ version: 0 }), null);
  assert.deepEqual(upgradeSave({ version: SAVE_VERSION + 1 }), { newer: true });
  assert.deepEqual(
    upgradeSave({ version: 2, players: 3, room: 4, monsters: [{ id: 'a', power: 2, toughness: 0 }] }),
    { version: 2, players: 3, room: 4, monsters: [{ id: 'a', power: 2, toughness: 0 }] },
  );
  assert.deepEqual(
    upgradeSave({ version: 2, players: 40, room: -2, monsters: [{ id: 'a', power: -500, toughness: -3 }, { power: 1 }, null] }),
    { version: 2, players: MAX_PLAYERS, room: 1, monsters: [{ id: 'a', power: MIN_POWER, toughness: 0 }] },
  );
});

test('a version 1 save keeps its monsters, with their values to come from the pool', () => {
  const upgraded = upgradeSave({ version: 1, players: 2, room: 5, monsters: ['c1', 'c4', 7] });
  assert.deepEqual(upgraded, { version: 2, players: 2, room: 5, monsters: [
    { id: 'c1', power: null, toughness: null },
    { id: 'c4', power: null, toughness: null },
  ] });
  assert.ok(!roomCleared(upgraded), 'unknown values are not defeated');
  assert.ok(syncWithPool(upgraded, pool).monsters.every((monster) => monster.power === 2 && monster.toughness === 3));
});

test('a monster gives its killer XP equal to its mana value', () => {
  assert.equal(xpReward({ manaCost: '{1}{R}{R}', manaValue: 3 }), 3);
  assert.equal(xpReward({ manaCost: '{W}', manaValue: 1 }), 1);
  assert.equal(xpReward({ manaCost: '{X}{W}', manaValue: 1 }), 1, 'X counts as 0');
  assert.equal(xpReward({ manaCost: '', manaValue: 0 }), 0);
  assert.equal(xpReward({}), 0);
});
