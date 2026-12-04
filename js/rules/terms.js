/**
 * Phrases in card text that mean something particular in this game. On the
 * player's card (and the absorb screen) they get a tooltip, like keywords.
 * Rules in DESIGN.md, section 5 ("Rules text").
 *
 *   pattern  what to look for in an ability's text (no g flag and no capturing
 *            groups: use (?:...); the case is ignored)
 *   title    the tooltip's heading
 *   tip      what it means at the table
 *
 * Plain data, no DOM: tests can import it.
 */

/** Symbols in card text that mean something particular, keyed like mana symbols ({T} is 'T'). */
export const SYMBOLS = {
  T: {
    title: 'Tap',
    tip: 'You tap to use this ability, and that ends your turn. You also tap when you attack.',
  },
};

export const TERMS = [
  {
    // An Equipment or Aura the player has on enters with them, when combat starts.
    pattern: /\b(?:when|whenever) this (?:creature|Aura|Equipment) enters\b/i,
    title: 'Enters',
    tip: 'This happens when combat starts, and again each time you come back to the battlefield (for example after being exiled).',
  },
  {
    pattern: /\b(?:your|a full) party\b/i,
    title: 'Party',
    tip: 'Your party is the group of players. It counts up to one each of Cleric, Rogue, Warrior and Wizard among their creature types; a full party has all four.',
  },
  {
    pattern: /\byou control (?:[a-z]+ or more )?artifacts\b|\bartifacts you control\b/i,
    title: 'Your artifacts',
    tip: 'Only your own artifacts count: you, if you are an Artifact Creature, and the artifacts you absorbed.',
  },
  {
    pattern: /\benters tapped\b/i,
    title: 'Enters tapped',
    tip: 'You start each combat tapped: you pass your first turn.',
  },
  {
    pattern: /\bat the beginning of your upkeep\b/i,
    title: 'Upkeep',
    tip: 'Your upkeep is the start of your turn.',
  },
  {
    pattern: /\btarget creature can't block this turn\b/i,
    title: 'Can\'t block',
    tip: 'WIP',
  },
  // There's no blocking in this game yet (Flying and Reach are about defending).
  {
    pattern: /\b(?:un)?block(?:s|ed|ing|ers?|able)?\b/i,
    title: 'Block',
    tip: 'WIP: there\'s no blocking in this game yet.',
  },
  // Spells are cast on your own turn, so their "until end of turn" lasts the round.
  {
    pattern: /\buntil end of round\b|\bthis round\b/i,
    title: 'Round',
    tip: 'A round goes from your turn until your next one starts: every player and monster takes a turn in it.',
  },
  {
    pattern: /\bprepared\b/i,
    title: 'Prepared',
    tip: 'While prepared, you may cast a copy of this card\'s spell. A copy doesn\'t go to the graveyard like the spells on your list, so being prepared again lets you cast it again.',
  },
  {
    pattern: /\byou gain \d+ life\b|\bgained life\b/i,
    title: 'Gain life',
    tip: 'Gaining life heals you, but never above your toughness.',
  },
  {
    pattern: /\btransform (?:it|this creature)\b|\bflip this creature\b/i,
    title: 'Transform',
    tip: 'Use Transform under your card: it turns over to its other face until combat is over.',
  },
  {
    pattern: /\byour starting life total\b/i,
    title: 'Starting life',
    tip: 'Your toughness when combat started.',
  },
  {
    pattern: /\byour life total\b/i,
    title: 'Life',
    tip: 'Your life is your toughness, minus the damage you have taken this combat.',
  },
  {
    pattern: /\bsacrifice this creature\b/i,
    title: 'Sacrifice',
    tip: 'You sacrifice yourself: you die to use this ability.',
  },
  {
    pattern: /\b(?:your|each) end step\b/i,
    title: 'End step',
    tip: 'Your end step is the end of your turn. Each end step is the end of every turn, players\' and monsters\' alike.',
  },
  {
    pattern: /\bopponents?\b/i,
    title: 'Opponent',
    tip: 'An opponent is a monster.',
  },
  {
    pattern: /\b(?:a|each|any|that|target|second|third) player\b|\bplayers\b/i,
    title: 'Player',
    tip: 'Players and monsters alike.',
  },
  // Players have no deck, hand or graveyard yet: this text stays on the card for when they do.
  { pattern: /\b(?:draws?|drawn)\b/i, title: 'Draw', tip: 'WIP: players have no deck or hand yet.' },
  { pattern: /\bdiscard(?:s|ed)?\b/i, title: 'Discard', tip: 'WIP: players have no deck or hand yet.' },
  { pattern: /\bhands?\b/i, title: 'Hand', tip: 'WIP: players have no deck or hand yet.' },
  { pattern: /\blibrar(?:y|ies)\b/i, title: 'Library', tip: 'WIP: players have no deck or hand yet.' },
  { pattern: /\bscry\b/i, title: 'Scry', tip: 'WIP: players have no deck or hand yet.' },
  { pattern: /\bmill\b/i, title: 'Mill', tip: 'WIP: players have no deck or hand yet.' },
  { pattern: /\bexplores\b/i, title: 'Explore', tip: 'WIP: players have no deck or hand yet.' },
  {
    pattern: /\bgraveyards?\b/i,
    title: 'Graveyard',
    tip: 'WIP. For now only the spells you cast go to your graveyard, and they come back when combat is over.',
  },
  { pattern: /\bcommanders?\b/i, title: 'Commander', tip: 'WIP' },
];
