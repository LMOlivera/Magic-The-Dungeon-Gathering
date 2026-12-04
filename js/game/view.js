/**
 * The Game screen: the dungeon, on the shared screen everyone at the table can see.
 *
 * A new game asks how many players are in the party; that sets how many creatures each
 * room has (game/encounter.js). Then it shows the current room, its monsters and how many
 * rooms were played. The players resolve the fights at the table: nothing here does. Under
 * each monster, the table keeps its current power and toughness; a monster at 0 toughness
 * is defeated, and "Next room" only works once every monster is (game/model.js).
 *
 * The run is saved in localStorage under GAME_KEY at every change, so it can be continued
 * later. Opening the Game screen with a run saved asks first: continue it, or start a new
 * game. The old run is only replaced once the new game starts.
 * The monsters are kept as ids and looked up in the monster pool when the page opens.
 */

import { $, el } from '../shared/dom.js';
import { loadPool, cardImageUrl } from '../shared/cards.js';
import { readJSON, writeJSON, storageWorks } from '../shared/storage.js';
import { withBusy } from '../shared/busy.js';
import { MIN_PLAYERS, MAX_PLAYERS, creatureCount } from './encounter.js';
import {
  MAX_STAT, MIN_POWER, newGame, nextRoom, roomMonsters, upgradeSave,
  changeStat, isDefeated, roomCleared, syncWithPool, xpReward,
} from './model.js';

export const GAME_KEY = 'mtdg.game';
const MONSTER_POOL_URL = 'data/akashicos.json'; // the monsters are its creatures (encounter.js)

let game = null; // the run saved in this browser, or null
let screen = 'setup'; // what the Game screen shows: 'resume' (continue or new game?), 'setup' or 'room'
let partySize = MIN_PLAYERS; // the setup screen's choice
let monsterPool = null;
let readOnly = false; // a save from a newer version: shown, never overwritten

function getMonsterPool() {
  if (!monsterPool) {
    monsterPool = loadPool(MONSTER_POOL_URL).catch((error) => {
      monsterPool = null; // try again next time
      throw error;
    });
  }
  return monsterPool;
}

function showError(message) {
  $('game-error').textContent = message;
  $('game-error').hidden = !message;
}

function save() {
  if (readOnly) return;
  writeJSON(GAME_KEY, game);
  // Ask the browser to keep the run when the device runs low on space, as the Player Card does.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/* ---------- Setup ---------- */

function renderSetup() {
  $('game-players').textContent = String(partySize);
  $('game-players-down').disabled = partySize <= MIN_PLAYERS;
  $('game-players-up').disabled = partySize >= MAX_PLAYERS;
  $('game-setup-note').textContent = `The first room has ${plural(creatureCount(partySize), 'creature')}.`;
  // A run is saved: it stays until the new game starts, and the players can go back to it.
  $('game-setup-replace').hidden = game == null;
  $('game-setup-back').hidden = game == null;
  if (game) $('game-setup-replace').textContent = `Starting replaces your run in room ${game.room}.`;
}

function setPartySize(count) {
  partySize = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, count));
  renderSetup();
}

async function startGame(event) {
  event.preventDefault();
  showError('');
  try {
    const pool = await withBusy('Opening the dungeon…', getMonsterPool);
    game = newGame(pool, partySize);
    save();
    await show('room');
  } catch {
    showError("The monsters didn't load. Check the connection and try again.");
  }
}

/* ---------- Room ---------- */

/**
 * A power or toughness tracker, like the Player Card's: a label, − and +, and the value.
 * Returns the row and a function that shows a value.
 */
function statTracker(cardName, index, stat) {
  const label = stat === 'power' ? 'Power' : 'Toughness';
  const row = el('div', 'stat');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', `${cardName}: ${label.toLowerCase()}`);
  const down = el('button', 'action stat__step', '−');
  down.type = 'button';
  down.setAttribute('aria-label', `Lower ${cardName}'s ${label.toLowerCase()}`);
  const value = el('output', 'stat__value');
  value.setAttribute('aria-live', 'polite');
  const up = el('button', 'action stat__step', '+');
  up.type = 'button';
  up.setAttribute('aria-label', `Raise ${cardName}'s ${label.toLowerCase()}`);
  down.addEventListener('click', () => changeMonster(index, stat, -1));
  up.addEventListener('click', () => changeMonster(index, stat, +1));
  row.append(el('span', 'stat__label', label), down, value, up);

  const show = (current) => {
    value.textContent = String(current);
    down.disabled = readOnly || current <= (stat === 'toughness' ? 0 : MIN_POWER);
    up.disabled = readOnly || current >= MAX_STAT;
  };
  return { row, show };
}

/** What each monster on screen shows, to update its values without reloading its image. */
let monsterViews = [];

/** One monster: the whole card image from Scryfall (or its text if the image doesn't load), and its trackers. */
function monsterItem({ card, index }, position) {
  const item = el('li', 'monster');
  item.style.setProperty('--i', position);
  const frame = el('div', 'monster__card');
  frame.title = card.name;
  const img = el('img');
  const printed = card.power != null ? `, ${card.power}/${card.toughness}` : '';
  img.alt = `${card.name}, ${card.typeLine}${printed}`;
  img.width = 488;
  img.height = 680;
  img.addEventListener('load', () => frame.classList.add('is-loaded'));
  img.addEventListener('error', () => {
    // Offline or Scryfall unreachable: the players can still read the monster.
    img.remove();
    frame.classList.add('is-loaded');
    frame.append(
      el('span', 'monster__fallback-name', card.name),
      el('span', 'monster__fallback-type', card.typeLine),
      el('span', 'monster__fallback-stats', card.power != null ? `${card.power}/${card.toughness}` : ''),
      el('span', 'monster__fallback-note', "The image didn't load."),
    );
  });
  img.src = cardImageUrl(card, 0);
  // Shown once the monster is defeated: a reminder of the XP its killer earns (its mana value).
  const badge = el('span', 'monster__badge');
  badge.append(el('span', 'monster__badge-title', 'Defeated'), el('span', 'monster__xp', `+${xpReward(card)} XP to the killer`));
  frame.append(img, badge);

  const power = statTracker(card.name, index, 'power');
  const toughness = statTracker(card.name, index, 'toughness');
  const stats = el('div', 'monster__stats');
  stats.append(power.row, toughness.row);
  item.append(frame, stats);

  monsterViews[index] = {
    show(monster) {
      power.show(monster.power);
      toughness.show(monster.toughness);
      item.classList.toggle('is-defeated', isDefeated(monster));
    },
  };
  return item;
}

/** The values, the defeated monsters and whether the party can move on. */
function showStats() {
  game.monsters.forEach((monster, index) => monsterViews[index]?.show(monster));
  const cleared = roomCleared(game);
  $('game-next').disabled = readOnly || !cleared;
  const left = game.monsters.filter((monster) => !isDefeated(monster)).length;
  $('game-room-status').textContent = cleared
    ? 'Room cleared. On to the next one.'
    : `${plural(left, 'creature')} still standing. Bring every toughness to 0 to move on.`;
}

function changeMonster(index, stat, step) {
  const changed = changeStat(game, index, stat, step);
  if (changed === game) return;
  game = changed;
  save();
  showStats();
}

async function renderRoom() {
  $('game-room-number').textContent = String(game.room);
  const played = game.room - 1;
  $('game-room-meta').textContent = `Party of ${plural(game.players, 'player')} · ${plural(played, 'room')} played`;
  $('game-next').disabled = true; // until the monsters show

  let pool;
  try {
    pool = await getMonsterPool();
  } catch {
    $('game-monsters').replaceChildren();
    $('game-room-status').textContent = '';
    showError("The monsters didn't load. Check the connection and reload the page.");
    return;
  }
  const synced = syncWithPool(game, pool);
  if (synced !== game) {
    game = synced;
    save();
  }
  monsterViews = [];
  $('game-monsters').replaceChildren(...roomMonsters(game, pool).map(monsterItem));
  showStats();
}

async function goToNextRoom() {
  if (!roomCleared(game)) return;
  showError('');
  try {
    const pool = await getMonsterPool();
    game = nextRoom(game, pool);
    save();
    await renderRoom();
    $('game-room-title').focus({ preventScroll: true });
  } catch {
    showError("The monsters didn't load. Check the connection and try again.");
  }
}

/* ---------- Continue or new game ---------- */

function renderResume() {
  const left = game.monsters.filter((monster) => !isDefeated(monster)).length;
  const standing = roomCleared(game)
    ? 'Room cleared'
    : `${left} of ${plural(game.monsters.length, 'creature')} still standing`;
  $('game-resume-text').textContent = `Room ${game.room} · Party of ${plural(game.players, 'player')} · ${standing}`;
}

/** "New game", from the question or from the room: the setup screen, for the same party size. */
function setUpNewGame() {
  if (game) partySize = game.players;
  show('setup');
}

/* ---------- Screen ---------- */

const FOCUS = { resume: 'game-resume-title', room: 'game-room-title' };

/** Shows one of the Game screen's steps. focus moves the keyboard focus to its heading. */
async function show(next, focus = true) {
  screen = next === 'room' && !game ? 'setup' : next;
  showError('');
  $('game-resume').hidden = screen !== 'resume';
  $('game-setup').hidden = screen !== 'setup';
  $('game-room').hidden = screen !== 'room';
  if (screen === 'resume') renderResume();
  if (screen === 'setup') renderSetup();
  if (focus && screen !== 'setup') $(FOCUS[screen]).focus({ preventScroll: true });
  if (screen === 'room') await renderRoom();
}

/** Every time the Game screen opens: a run saved asks first, otherwise a new game. */
function onOpen() {
  if (readOnly) return;
  show(game ? 'resume' : 'setup', false);
}

export function initGameView() {
  $('game-storage-warning').hidden = storageWorks();

  const saved = upgradeSave(readJSON(GAME_KEY));
  if (saved?.newer) {
    readOnly = true;
    $('game-newer').hidden = false;
  } else {
    game = saved;
  }

  $('game-players-down').addEventListener('click', () => setPartySize(partySize - 1));
  $('game-players-up').addEventListener('click', () => setPartySize(partySize + 1));
  $('game-setup').addEventListener('submit', startGame);
  $('game-next').addEventListener('click', goToNextRoom);
  $('game-new').addEventListener('click', setUpNewGame);
  $('game-resume-continue').addEventListener('click', () => show('room'));
  $('game-resume-new').addEventListener('click', setUpNewGame);
  $('game-setup-back').addEventListener('click', () => show('room'));

  // How to play: a dialog from next to "Back to start". Escape closes it too.
  const instructions = $('game-instructions');
  $('game-instructions-open').addEventListener('click', () => instructions.showModal());
  $('game-instructions-close').addEventListener('click', () => instructions.close());

  if (readOnly) {
    // Nothing to show or play until the page has the newer version.
    $('game-resume').hidden = true;
    $('game-setup').hidden = true;
    $('game-room').hidden = true;
    return;
  }
  // main.js shows the view first (its hashchange listener is registered before this one).
  window.addEventListener('hashchange', () => {
    if (location.hash === '#game') onOpen();
  });
  onOpen();
}
