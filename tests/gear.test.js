import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { absorbCard, absorbPreview, isAbsorbable } from '../js/player/absorb.js';
import { newPlayer, toCardData, upgradeSave, SAVE_VERSION } from '../js/player/model.js';
import {
  kindOf, withoutAttachment, withDestroyed, withOff, putBackOn, withSpellCast, returnSpells, describeGrants,
  spellText, recastOf, spellUses, withSpellRecast, grantsOf,
} from '../js/player/gear.js';
import { typeLineOf } from '../js/player/absorb.js';
import { SPELL_RULES } from '../js/rules/spells.js';

const card = (name, typeLine, manaCost, colors, text = '') => ({ id: `id-${name}`, name, typeLine, manaCost, colors, text, faces: [] });
const mace = card('+2 Mace', 'Artifact — Equipment', '{1}{W}', ['W'], 'Equipped creature gets +2/+2.');
const halberd = card('Kor Halberd', 'Artifact — Equipment', '{W}', ['W'], 'Equipped creature gets +1/+1 and has vigilance.');
const flight = card('Arcane Flight', 'Enchantment — Aura', '{U}', ['U'], 'Enchant creature\nEnchanted creature gets +1/+1 and has flying.');
const blessing = card('Blessing of the Nephilim', 'Enchantment — Aura', '{W}', ['W'], 'Enchanted creature gets +1/+1 for each of its colors.');
const bolt = card('Burst Lightning', 'Instant', '{R}', ['R'], 'Burst Lightning deals 2 damage to any target.');
const desert = card('Desert', 'Land — Desert', '', [], '{T}: Add {C}.');

test('cards are sorted by what absorbing them does', () => {
  assert.equal(kindOf(mace), 'equipment');
  assert.equal(kindOf(flight), 'aura');
  assert.equal(kindOf(bolt), 'spell');
  assert.equal(kindOf(desert), 'other');
  assert.equal(kindOf(card('Ornithopter', 'Artifact Creature — Thopter', '{0}', [])), 'creature');
  assert.equal(isAbsorbable(desert), false);
  assert.equal(isAbsorbable(card('Some Aura', 'Enchantment — Aura', '{G}', ['G'])), false, 'no rules yet');
  assert.equal(kindOf(card('Seal of Fire', 'Enchantment', '{R}', ['R'])), 'item');
  assert.equal(isAbsorbable(mace), true);
});

test('an Equipment adds its color and cost, and the player wears it', () => {
  const player = absorbCard(newPlayer('Ana'), mace);
  assert.deepEqual(player.colors, ['W']);
  assert.equal(player.manaCost, '{1}{W}');
  assert.deepEqual(player.types, ['Human'], 'no types');
  assert.deepEqual(player.cardTypes, [], 'not an Artifact Creature');
  assert.deepEqual(player.equipment, [{ id: 'id-+2 Mace', name: '+2 Mace' }]);
  assert.equal(player.power, 1, 'the bonus stays on the Equipment');
  const data = toCardData(player);
  assert.equal(`${data.power}/${data.toughness}`, '3/3');
  assert.equal(describeGrants('+2 Mace'), '+2/+2');
});

test('a destroyed Equipment gives nothing until combat is over', () => {
  const player = absorbCard(absorbCard(newPlayer('Ana'), mace), halberd);
  assert.deepEqual(toCardData(player).keywords, ['Vigilance']);
  assert.equal(`${toCardData(player).power}/${toCardData(player).toughness}`, '4/4');
  const destroyed = withDestroyed(player, 'equipment', 1, true);
  assert.deepEqual(toCardData(destroyed).keywords, []);
  assert.equal(`${toCardData(destroyed).power}/${toCardData(destroyed).toughness}`, '3/3');
  assert.equal(destroyed.equipment.length, 2, 'still on the card');
  const back = putBackOn(destroyed);
  assert.equal(back.equipment[1].destroyed, false, 'back when combat is over');
  assert.equal(`${toCardData(back).power}/${toCardData(back).toughness}`, '4/4');
  assert.equal(`${toCardData(withDestroyed(destroyed, 'equipment', 1, false)).power}`, '4', 'restored by hand');
});

test('an Aura can be destroyed too, and no longer counts as an enchantment meanwhile', () => {
  const ethereal = card('Ethereal Armor', 'Enchantment — Aura', '{W}', ['W']);
  const player = absorbCard(absorbCard(newPlayer('Ana'), flight), ethereal);
  // 1/1, +1/+1 Arcane Flight, +2/+2 Ethereal Armor (two Auras)
  assert.equal(`${toCardData(player).power}/${toCardData(player).toughness}`, '4/4');
  const destroyed = withDestroyed(player, 'auras', 0, true);
  // 1/1, +1/+1 Ethereal Armor (one Aura left)
  assert.equal(`${toCardData(destroyed).power}/${toCardData(destroyed).toughness}`, '2/2');
});

test('removing an attachment takes it off for good, keeping its colors, cost and place among the absorbed', () => {
  const player = absorbCard(absorbCard(newPlayer('Ana'), mace), flight);
  const removed = withoutAttachment(player, 'auras', 0, 1);
  assert.deepEqual(removed.auras, []);
  assert.deepEqual(toCardData(removed).keywords, []);
  assert.equal(`${toCardData(removed).power}/${toCardData(removed).toughness}`, '3/3');
  assert.deepEqual(removed.colors, player.colors);
  assert.equal(removed.manaCost, player.manaCost);
  assert.deepEqual(removed.absorbed.map((entry) => [entry.name, Boolean(entry.removed)]), [['+2 Mace', false], ['Arcane Flight', true]]);
  assert.equal(putBackOn(removed).auras.length, 0, 'combat over does not bring it back');
});

test('an Aura is for good, and a bonus per color follows the colors', () => {
  const player = absorbCard(absorbCard(newPlayer('Ana'), flight), blessing);
  assert.deepEqual(player.colors, ['W', 'U']);
  assert.deepEqual(toCardData(player).keywords, ['Flying']);
  // 1/1, +1/+1 from Arcane Flight, +2/+2 from Blessing (two colors)
  assert.equal(`${toCardData(player).power}/${toCardData(player).toughness}`, '4/4');
});

test('instants and sorceries join the spell list, cast once per combat', () => {
  let player = absorbCard(newPlayer('Ana'), bolt);
  assert.deepEqual(player.colors, ['R'], 'a spell adds its colors');
  assert.equal(player.manaCost, '{0}', 'its cost is what casting it costs');
  assert.equal(player.spells.length, 1);
  assert.equal(player.spells[0].name, 'Burst Lightning');
  assert.equal(player.spells[0].cast, false);
  assert.equal(absorbPreview(newPlayer('Ana'), bolt).textReviewed, true, 'spells are always reviewed');
  assert.equal(player.spells[0].text, bolt.text, 'a spell without rules is cast as printed');
  player = withSpellCast(player, 0, true);
  assert.equal(player.spells[0].cast, true);
  assert.equal(returnSpells(player).spells[0].cast, false);
});

const spellPool = JSON.parse(readFileSync(new URL('../data/akashicos_spells.json', import.meta.url), 'utf8')).cards;
const poolSpell = (name) => spellPool.find((poolCard) => poolCard.name === name);

test('a spell reads as decided in rules/spells.js', () => {
  const player = absorbCard(newPlayer('Ana'), poolSpell('About Face'));
  assert.equal(player.spells[0].text, 'Switch target creature\'s power and toughness until end of round.');
  // Saves made before keep the printed text, but show the decided one.
  assert.equal(spellText('About Face', 'Switch target creature\'s power and toughness until end of turn.'), player.spells[0].text);
});

test('a spell with flashback is cast again from the graveyard, then exiled until combat is over', () => {
  let player = absorbCard(newPlayer('Ana'), poolSpell('Artful Dodge'));
  assert.equal(recastOf('Artful Dodge'), 'Flashback');
  assert.deepEqual(spellUses(player.spells[0]), { left: 2, total: 2 });
  player = withSpellCast(player, 0, true);
  assert.deepEqual(spellUses(player.spells[0]), { left: 1, total: 2 });
  player = withSpellRecast(player, 0, true);
  assert.equal(player.spells[0].exiled, true);
  assert.deepEqual(spellUses(player.spells[0]), { left: 0, total: 2 });
  assert.equal(withSpellRecast(player, 0, false).spells[0].exiled, false, '"Take back" puts it back in the graveyard');
  assert.equal(withSpellRecast(returnSpells(player), 0, true).spells[0].exiled, false, 'only a spell in the graveyard is cast again');
  assert.deepEqual(returnSpells(player).spells[0], { ...player.spells[0], cast: false, exiled: false });
  const once = withSpellCast(absorbCard(newPlayer('Ana'), poolSpell('Disfigure')), 0, true);
  assert.deepEqual(spellUses(once.spells[0]), { left: 0, total: 1 }, 'other spells are cast once');
});

test('every spell of akashicos_spells.txt reads as this game plays it', () => {
  // Time Stop is undecided (DESIGN.md).
  const reviewed = spellPool.filter((poolCard) => poolCard.name !== 'Time Stop');
  for (const poolCard of reviewed) {
    const text = spellText(poolCard.name, poolCard.text);
    assert.doesNotMatch(text, /\bend of turn\b|\bthis turn\b/i, `${poolCard.name}: spells last the round`);
    assert.doesNotMatch(text, /can't be countered|^(?:Cycling|Splice|Forecast)\b|^Exile [A-Z]/m, `${poolCard.name}: text about the card itself`);
    assert.doesNotMatch(text, /cast this card from your graveyard|into your hand as it resolves/i, `${poolCard.name}: recasting works the game's way`);
  }
  for (const name of Object.keys(SPELL_RULES)) assert.ok(poolSpell(name), `${name} is a spell of the pool`);
  for (const [name, rules] of Object.entries(SPELL_RULES)) {
    if (rules.recast) assert.match(spellText(name), new RegExp(`^${rules.recast}\\b`, 'm'), `${name} says how it's cast again`);
  }
});

test('every Equipment and Aura of akashicos_artifacts_enchantments.txt has rules, but Genju of the Realm waits', () => {
  const { cards } = JSON.parse(readFileSync(new URL('../data/akashicos_artifacts_enchantments.json', import.meta.url), 'utf8'));
  const list = readFileSync(new URL('../akashicos_artifacts_enchantments.txt', import.meta.url), 'utf8').split('\n').filter((line) => line.trim());
  assert.equal(cards.length, list.length, 'every card of the list is in the pool');
  assert.deepEqual(cards.filter((poolCard) => !['equipment', 'aura'].includes(kindOf(poolCard))).map((poolCard) => poolCard.name), [], 'only Equipment and Auras');
  const waiting = cards.filter((poolCard) => !isAbsorbable(poolCard)).map((poolCard) => poolCard.name);
  assert.deepEqual(waiting, ['Genju of the Realm'], 'Enchant land: not decided yet');
});

test('every card of the first pick (akashicos.txt) can be absorbed', () => {
  const { cards } = JSON.parse(readFileSync(new URL('../data/akashicos.json', import.meta.url), 'utf8'));
  const list = readFileSync(new URL('../akashicos.txt', import.meta.url), 'utf8').split('\n').filter((line) => line.trim());
  assert.equal(cards.length, list.length, 'every card of the list is in the pool');
  assert.deepEqual(cards.filter((poolCard) => !isAbsorbable(poolCard)).map((poolCard) => poolCard.name), []);
});

test('upgradeSave adds Equipment, Auras and spells to v9 saves', () => {
  const v9 = { ...newPlayer('Ana'), version: 9 };
  delete v9.equipment;
  delete v9.auras;
  delete v9.spells;
  const { player } = upgradeSave(v9);
  assert.equal(player.version, SAVE_VERSION);
  assert.deepEqual([player.equipment, player.auras, player.spells], [[], [], []]);
});

test('Equipment and Auras with a toggle come off for the combat and grant nothing meanwhile', () => {
  const carapace = card('Carapace', 'Enchantment — Aura', '{G}', ['G']);
  const player = absorbCard(newPlayer('Ana'), carapace);
  assert.equal(`${toCardData(player).power}/${toCardData(player).toughness}`, '1/3');
  const revived = withOff(player, 'auras', 0, true);
  assert.equal(`${toCardData(revived).power}/${toCardData(revived).toughness}`, '1/1');
  assert.deepEqual(toCardData(revived).abilities, []);
  const back = putBackOn(revived);
  assert.equal(`${toCardData(back).power}/${toCardData(back).toughness}`, '1/3');
});

test('an item like Seal of Fire is kept with the Equipment, and sacrificing it lasts the combat', () => {
  const seal = card('Seal of Fire', 'Enchantment', '{R}', ['R'], 'Sacrifice this enchantment: It deals 2 damage to any target.');
  const player = absorbCard(newPlayer('Ana'), seal);
  assert.deepEqual(player.equipment.map((entry) => entry.name), ['Seal of Fire']);
  assert.deepEqual(player.auras, []);
  assert.equal(toCardData(player).abilities.length, 1);
  assert.deepEqual(toCardData(withoutAttachment(player, 'equipment', 0, 0)).abilities, []);
  const sacrificed = withOff(player, 'equipment', 0, true);
  assert.deepEqual(toCardData(sacrificed).abilities, []);
  assert.equal(putBackOn(sacrificed).equipment[0].off, false, 'back when combat is over');
});

test('absorbCard absorbs every creature of the pool as a creature', () => {
  const { cards } = JSON.parse(readFileSync(new URL('../data/akashicos.json', import.meta.url), 'utf8'));
  for (const poolCard of cards.filter((c) => kindOf(c) === 'creature')) {
    assert.equal(absorbPreview(newPlayer('Ana'), poolCard).kind, 'creature', poolCard.name);
    const player = absorbCard(newPlayer('Ana'), poolCard, { power: 0, toughness: 0 });
    assert.equal(player.absorbed.length, 1);
    assert.ok(player.types.length > 1 || poolCard.typeLine.includes('Human'), `${poolCard.name} adds its types`);
  }
  const cecil = cards.find((c) => c.name.startsWith('Cecil'));
  const withCecil = absorbCard(newPlayer('Ana'), cecil);
  assert.equal(withCecil.transforms.length, 1, 'Cecil can transform');
  assert.equal(`${withCecil.power}/${withCecil.toughness}`, '3/4');
  assert.deepEqual(toCardData(withCecil).keywords, ['Deathtouch']);
});

test('upgradeSave keeps a v12 save as it was: nothing destroyed or removed', () => {
  const v12 = { ...absorbCard(absorbCard(newPlayer('Ana'), mace), flight), version: 12 };
  const { status, player } = upgradeSave(v12);
  assert.equal(status, 'ok');
  assert.equal(player.version, SAVE_VERSION);
  assert.deepEqual(player.equipment, v12.equipment);
  assert.deepEqual(player.auras, v12.auras);
  assert.deepEqual(player.absorbed, v12.absorbed);
  assert.equal(`${toCardData(player).power}/${toCardData(player).toughness}`, '4/4');
});

/* ----- The Equipment and Auras of akashicos_artifacts_enchantments.txt ----- */

const attachmentCards = JSON.parse(readFileSync(new URL('../data/akashicos_artifacts_enchantments.json', import.meta.url), 'utf8')).cards;
const pooled = (name) => attachmentCards.find((poolCard) => poolCard.name === name);
const stats = (player) => `${toCardData(player).power}/${toCardData(player).toughness}`;
const absorbAll = (player, ...names) => names.reduce((next, name) => absorbCard(next, pooled(name)), player);

test('Equipment and Auras can lower toughness, and say so with a minus', () => {
  assert.equal(stats(absorbAll(newPlayer('Ana'), 'Barbed Battlegear')), '5/0');
  assert.equal(describeGrants('Barbed Battlegear'), '+4/-1');
  assert.equal(describeGrants('Immolation'), '+2/-2');
});

test('a Runemark gives its keyword only while the player is one of its colors', () => {
  // Jeskai Runemark is blue: alone, the player is only blue.
  const blue = absorbAll(newPlayer('Ana'), 'Jeskai Runemark');
  assert.equal(stats(blue), '3/3');
  assert.deepEqual(toCardData(blue).keywords, []);
  // A colorless Equipment doesn't help; a red one makes the player red, so they control
  // a red permanent (themselves).
  assert.deepEqual(toCardData(absorbAll(blue, 'Bone Saw')).keywords, []);
  const withBoots = absorbAll(blue, 'Boots of Speed');
  assert.deepEqual(toCardData(withBoots).keywords, ['Haste', 'Flying']);
  assert.equal(describeGrants('Jeskai Runemark'), '+2/+2, flying as long as you\'re red or white');
});

test('Gift of Fangs helps Vampires and hurts everyone else', () => {
  const human = absorbAll(newPlayer('Ana'), 'Gift of Fangs');
  assert.equal(stats(human), '-1/-1');
  const vampire = { ...human, types: ['Human', 'Vampire'] };
  assert.equal(stats(vampire), '3/3');
  assert.equal(describeGrants('Gift of Fangs'), '+2/+2 as long as you\'re a Vampire, otherwise -2/-2');
  // Arachnoform makes the player every creature type, Vampire included.
  assert.equal(stats(absorbAll(human, 'Arachnoform')), '5/5');
});

test('Edge of the Divinity is hybrid, so the player is white and black and gets both', () => {
  const player = absorbAll(newPlayer('Ana'), 'Edge of the Divinity');
  assert.deepEqual(player.colors, ['W', 'B']);
  assert.equal(stats(player), '4/4');
  assert.equal(stats({ ...player, colors: ['W'] }), '2/3');
});

test('Bladed Bracers give vigilance to a Human, which every player starts as', () => {
  const player = absorbAll(newPlayer('Ana'), 'Bladed Bracers');
  assert.deepEqual(toCardData(player).keywords, ['Vigilance']);
  assert.deepEqual(toCardData({ ...player, types: ['Goblin'] }).keywords, []);
});

test('an Aura can add a creature type or make the player legendary, and that counts for others', () => {
  const knight = absorbAll(newPlayer('Ana'), 'Dub');
  assert.deepEqual(knight.types, ['Human'], 'the type comes from the Aura, so it goes if the Aura goes');
  assert.equal(typeLineOf(toCardData(knight)), 'Creature — Human Knight');
  assert.equal(typeLineOf(toCardData(withDestroyed(knight, 'auras', 0, true))), 'Creature — Human');
  const helmed = absorbAll(newPlayer('Ana'), 'Champion\'s Helm');
  assert.deepEqual(toCardData(helmed).keywords, []);
  const legend = absorbAll(helmed, 'On Serra\'s Wings');
  assert.equal(typeLineOf(toCardData(legend)), 'Legendary Creature — Human');
  assert.deepEqual(toCardData(legend).keywords, ['Hexproof', 'Flying', 'Vigilance', 'Lifelink'], 'the Helm sees the Wings');
  assert.equal(describeGrants('Dub'), '+2/+2, first strike, you\'re a Knight too');
});

test('Colossus Hammer takes flying away, whatever gives it', () => {
  const flier = absorbAll(newPlayer('Ana'), 'Spectral Flight');
  assert.deepEqual(toCardData(flier).keywords, ['Flying']);
  const hammered = absorbAll(flier, 'Colossus Hammer');
  assert.equal(stats(hammered), '13/13');
  assert.deepEqual(toCardData(hammered).keywords, []);
  assert.deepEqual(toCardData(withDestroyed(hammered, 'equipment', 0, true)).keywords, ['Flying']);
});

test('With Great Power counts every Aura and Equipment on the player, itself included', () => {
  const alone = absorbAll(newPlayer('Ana'), 'With Great Power . . .');
  assert.equal(stats(alone), '3/3');
  const three = absorbAll(alone, 'Bone Saw', 'Holy Strength');
  assert.equal(stats(three), `${1 + 6 + 1 + 1}/${1 + 6 + 2}`);
  assert.equal(stats(withDestroyed(three, 'equipment', 0, true)), `${1 + 4 + 1}/${1 + 4 + 2}`);
});

test('Sigil of Distinction: the player picks X, pays it as mana and gets +X/+X', () => {
  const sigil = pooled('Sigil of Distinction');
  const preview = absorbPreview(newPlayer('Ana'), sigil, { x: 3 });
  assert.equal(preview.chooseX, true);
  assert.equal(preview.manaCost, '{3}');
  const player = absorbCard(newPlayer('Ana'), sigil, { x: 3 });
  assert.deepEqual(player.equipment, [{ id: sigil.id, name: 'Sigil of Distinction', x: 3 }]);
  assert.equal(stats(player), '4/4');
  assert.equal(describeGrants('Sigil of Distinction', 3), '+3/+3');
  assert.equal(describeGrants('Sigil of Distinction'), '+1/+1 for each X');
});

test('an indestructible Equipment says so, and the rest can be destroyed', () => {
  assert.equal(grantsOf('Darksteel Axe').indestructible, true);
  assert.equal(grantsOf('Diamond Pick-Axe').indestructible, true);
  assert.equal(grantsOf('Bonesplitter').indestructible, undefined);
});
