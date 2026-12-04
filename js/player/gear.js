/**
 * Cards absorbed that aren't creatures: Equipment, Auras and spells. Plain data,
 * no DOM: tests can import it. Rules in DESIGN.md, section 5.
 *
 *   Equipment  the player equips it on absorbing it and gets what it grants. It
 *              stays its own object, so something can destroy it.
 *              player.equipment: [{ id, name, off, destroyed, x }]
 *              x is the X picked for an Equipment with {X} in its cost (Sigil of Distinction).
 *   Items      other artifacts and enchantments that aren't Auras (like Seal of Fire):
 *              kept with the Equipment. Sacrificing one only lasts the combat (its toggle).
 *   Auras      a permanent bonus: the player enchants themselves.
 *              player.auras: [{ id, name, off, destroyed }]
 *   off        an Equipment, item or Aura with a `toggle` (rules/cards.js) can be taken off
 *              for the rest of the combat, like Blinding Powder ("Unattach"), Carapace
 *              or Seal of Fire ("Sacrificed");
 *              while off it grants nothing, and "Combat over" puts it back.
 *   destroyed  any Equipment, item or Aura can be destroyed ("Destroy"): it grants nothing
 *              until combat is over, and then it's back. One whose grants say
 *              `indestructible` (Darksteel Axe) has no "Destroy" button.
 *   removed    on an entry of player.absorbed: an Equipment, item or Aura the player
 *              removed from their card for good ("Remove"). It's off its list too.
 *   Spells     join the spell list. Each can be cast once per combat; after that it's
 *              in the graveyard until combat is over. A spell with a `recast` in
 *              rules/spells.js (Flashback...) can be cast once more from the graveyard,
 *              and then it's exiled until combat is over.
 *              player.spells: [{ id, name, manaCost, typeLine, text, cast, exiled }]
 *              Its text is the one in rules/spells.js, or the printed one (`text`).
 *
 * What an Equipment or an Aura grants is its `grants` entry in rules/cards.js, worked
 * out each time the card is drawn (so a bonus "for each of its colors" follows the colors).
 */

import { CARD_RULES } from '../rules/cards.js';
import { SPELL_RULES } from '../rules/spells.js';
import { addKeywords, parseKeyword } from '../rules/keywords.js';

/**
 * 'creature', 'equipment', 'aura', 'spell', 'item' (an artifact or enchantment that
 * isn't an Equipment or Aura) or 'other' (not absorbable yet), from the front face.
 */
export function kindOf(card) {
  const face = card.faces && card.faces.length ? card.faces[0] : card;
  const typeLine = String(face.typeLine || card.typeLine || '');
  const [types, subtypes = ''] = typeLine.split(' — ');
  if (/\bCreature\b/.test(types)) return 'creature';
  if (/\bEquipment\b/.test(subtypes)) return 'equipment';
  if (/\bAura\b/.test(subtypes)) return 'aura';
  if (/\b(Instant|Sorcery)\b/.test(types)) return 'spell';
  if (/\b(Artifact|Enchantment)\b/.test(types)) return 'item';
  return 'other';
}

/** What an Equipment or Aura grants (rules/cards.js), or null when nobody decided yet. */
export function grantsOf(name) {
  const rules = Object.hasOwn(CARD_RULES, name) ? CARD_RULES[name] : null;
  return rules && rules.grants ? rules.grants : null;
}

const COLOR_NAMES = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };

/** "+2", "-1", "+0" */
const signed = (n) => (n < 0 ? String(n) : `+${n}`);
const stats = (power, toughness) => `${signed(power || 0)}/${signed(toughness || 0)}`;
/** "a Human or an Angel", "black or green" */
const anyOf = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} or ${words.at(-1)}` : words[0]);
const article = (word) => `${/^[AEIOU]/i.test(word) ? 'an' : 'a'} ${word}`;

/**
 * Whether a `when` condition of a grant holds for the player. Only one of:
 *   colors     the player is any of these colors. "As long as you control a red or
 *              white permanent" reads this way: absorbing a card adds its colors to the
 *              player, so they have every color of every permanent they control.
 *   types      the player is any of these creature types
 *   legendary  the player is legendary
 * self is { colors, types, allTypes, legendary }.
 */
function holds(condition, self) {
  if (condition.colors) return condition.colors.some((color) => self.colors.includes(color));
  if (condition.types) return self.allTypes || condition.types.some((type) => self.types.includes(type));
  if (condition.legendary) return self.legendary;
  return false;
}

/** "as long as you're black or green" */
function describeCondition(condition) {
  if (condition.colors) return `as long as you're ${anyOf(condition.colors.map((color) => COLOR_NAMES[color]))}`;
  if (condition.types) return `as long as you're ${anyOf(condition.types.map(article))}`;
  if (condition.legendary) return 'as long as you\'re legendary';
  return '';
}

/** "+2/+2 and vigilance": stats and keywords of a grant, or of one branch of a condition. */
function describePart(part) {
  const parts = [];
  if (part.power || part.toughness) parts.push(stats(part.power, part.toughness));
  parts.push(...(part.keywords || []).map((keyword) => keyword.toLowerCase()));
  return parts.join(' and ');
}

/** Every keyword a grant can give, those under a condition included (for the absorb screen). */
export function grantedKeywords(grants) {
  if (!grants) return [];
  const conditional = (grants.when || []).flatMap((condition) => [
    ...(condition.then?.keywords || []),
    ...(condition.otherwise?.keywords || []),
  ]);
  return [...new Set([...(grants.keywords || []), ...conditional])];
}

/**
 * What everything attached to the player adds to their card:
 * { power, toughness, keywords, abilities, types, legendary, loses } to add on top of the rest.
 *   types      creature types it makes the player ("is a Knight in addition to its other types")
 *   legendary  true when something attached makes the player legendary
 *   loses      keywords the player loses, even if something else gives them (Colossus Hammer)
 * colors are the player's colors (for bonuses "for each of its colors" and conditions).
 */
export function attachedEffects(player, colors = player.colors || []) {
  const attached = [...(player.equipment || []), ...(player.auras || [])];
  const on = attached
    .filter(({ off, destroyed }) => !off && !destroyed)
    .map((entry) => ({ entry, grants: grantsOf(entry.name) }))
    .filter(({ grants }) => grants);
  // A destroyed Aura isn't on the battlefield until combat is over.
  const enchantments = (player.auras || []).filter((aura) => !aura.destroyed).length;
  // "Each Aura and Equipment attached to it": what the player has on right now.
  // (An item from an older pool, like Seal of Fire, is kept with the Equipment and counts too.)
  const attachments = on.length;

  // First what the attachments make the player, since conditions ask about it.
  const types = [];
  let legendary = false;
  let allTypes = false;
  for (const { grants } of on) {
    for (const type of grants.types || []) if (!(player.types || []).includes(type) && !types.includes(type)) types.push(type);
    if (grants.legendary) legendary = true;
    if (grants.allTypes) allTypes = true;
  }
  const self = {
    colors,
    types: [...(player.types || []), ...types],
    allTypes,
    legendary: legendary || (player.cardTypes || []).includes('Legendary'),
  };

  let power = 0;
  let toughness = 0;
  let keywords = [];
  const abilities = [];
  const loses = [];
  const add = (part) => {
    power += part.power || 0;
    toughness += part.toughness || 0;
    keywords = addKeywords(keywords, part.keywords || []);
    for (const ability of part.abilities || []) if (!abilities.includes(ability)) abilities.push(ability);
  };
  for (const { entry, grants } of on) {
    add(grants);
    const per = [
      [grants.perColor, colors.length],
      [grants.perEnchantment, enchantments],
      [grants.perAttachment, attachments],
      [grants.perX, entry.x || 0],
    ];
    for (const [bonus, count] of per) {
      if (!bonus) continue;
      power += bonus.power * count;
      toughness += bonus.toughness * count;
    }
    for (const condition of grants.when || []) {
      const part = holds(condition, self) ? condition.then : condition.otherwise;
      if (part) add(part);
    }
    for (const keyword of grants.loses || []) if (!loses.includes(keyword)) loses.push(keyword);
  }
  return { power, toughness, keywords: withoutKeywords(keywords, loses), abilities, types, legendary, loses };
}

/** The keywords without the ones lost (by name: losing "Flying" takes away "Flying"). */
export function withoutKeywords(keywords, loses) {
  return loses.length ? keywords.filter((keyword) => !loses.includes(parseKeyword(keyword).name)) : keywords;
}

/**
 * "+2/+2, vigilance": a short line about what one Equipment or Aura grants.
 * x is the X picked for a card with {X} (Sigil of Distinction), if known.
 */
export function describeGrants(name, x) {
  const grants = grantsOf(name);
  if (!grants) return '';
  const parts = [];
  if (grants.power || grants.toughness) parts.push(stats(grants.power, grants.toughness));
  if (grants.perX) {
    parts.push(Number.isInteger(x)
      ? stats(grants.perX.power * x, grants.perX.toughness * x)
      : `+${grants.perX.power}/+${grants.perX.toughness} for each X`);
  }
  if (grants.perColor) parts.push(`${stats(grants.perColor.power, grants.perColor.toughness)} for each of your colors`);
  if (grants.perEnchantment) parts.push(`${stats(grants.perEnchantment.power, grants.perEnchantment.toughness)} for each of your Auras`);
  if (grants.perAttachment) parts.push(`${stats(grants.perAttachment.power, grants.perAttachment.toughness)} for each Aura and Equipment on you`);
  parts.push(...(grants.keywords || []).map((keyword) => keyword.toLowerCase()));
  for (const condition of grants.when || []) {
    parts.push(`${describePart(condition.then)} ${describeCondition(condition)}`);
    if (condition.otherwise) parts.push(`otherwise ${describePart(condition.otherwise)}`);
  }
  if (grants.legendary) parts.push('you\'re legendary');
  if ((grants.types || []).length) parts.push(`you're ${anyOf(grants.types.map(article)).replace(' or ', ' and ')} too`);
  parts.push(...(grants.loses || []).map((keyword) => `you lose ${keyword.toLowerCase()}`));
  if ((grants.abilities || []).length) parts.push(grants.abilities.length === 1 ? 'an ability' : `${grants.abilities.length} abilities`);
  return parts.join(', ');
}

/**
 * An Equipment, item ('equipment') or Aura ('auras') removed from the card for good: it comes
 * off its list and what it gave is lost. absorbedAt is its place in player.absorbed, which
 * stays (it was absorbed) but is marked `removed`. Its colors and cost stay, as with absorbing.
 */
export function withoutAttachment(player, list, index, absorbedAt) {
  return {
    ...player,
    [list]: (player[list] || []).filter((_, i) => i !== index),
    absorbed: (player.absorbed || []).map((entry, i) => (i === absorbedAt ? { ...entry, removed: true } : entry)),
  };
}

/** An Equipment, item ('equipment') or Aura ('auras') destroyed until combat is over, or restored. */
export function withDestroyed(player, list, index, destroyed) {
  return { ...player, [list]: (player[list] || []).map((entry, i) => (i === index ? { ...entry, destroyed: Boolean(destroyed) } : entry)) };
}

/** An Equipment ('equipment') or Aura ('auras') taken off for the rest of the combat, or put back. */
export function withOff(player, list, index, off) {
  return { ...player, [list]: (player[list] || []).map((entry, i) => (i === index ? { ...entry, off: Boolean(off) } : entry)) };
}

/** Combat is over: everything taken off or destroyed is back on. */
export function putBackOn(player) {
  const on = (entry) => ({ ...entry, off: false, destroyed: false });
  return { ...player, equipment: (player.equipment || []).map(on), auras: (player.auras || []).map(on) };
}

/** How a spell reads in this game (rules/spells.js), or its printed text. */
export function spellText(name, printed = '') {
  const rules = Object.hasOwn(SPELL_RULES, name) ? SPELL_RULES[name] : null;
  return rules && rules.text ? rules.text.join('\n') : printed;
}

/** 'Flashback', 'Escape'...: how the spell is cast again from the graveyard, or null. */
export function recastOf(name) {
  const rules = Object.hasOwn(SPELL_RULES, name) ? SPELL_RULES[name] : null;
  return (rules && rules.recast) || null;
}

/** How many more times the spell can be cast this combat, out of how many: { left, total }. */
export function spellUses(spell) {
  const total = recastOf(spell.name) ? 2 : 1;
  if (!spell.cast) return { left: total, total };
  return { left: total === 2 && !spell.exiled ? 1 : 0, total };
}

/** A spell was cast (it goes to the graveyard) or taken back (it's ready again). */
export function withSpellCast(player, index, cast) {
  return {
    ...player,
    spells: (player.spells || []).map((spell, i) => (i === index ? { ...spell, cast: Boolean(cast), exiled: false } : spell)),
  };
}

/**
 * A spell in the graveyard was cast again with its recast (Flashback...): it's exiled until
 * combat is over. With exiled false it's taken back to the graveyard.
 */
export function withSpellRecast(player, index, exiled) {
  return {
    ...player,
    spells: (player.spells || []).map((spell, i) => (i === index && spell.cast ? { ...spell, exiled: Boolean(exiled) } : spell)),
  };
}

/** Combat is over: every spell comes back from the graveyard and from exile. */
export function returnSpells(player) {
  return { ...player, spells: (player.spells || []).map((spell) => ({ ...spell, cast: false, exiled: false })) };
}
