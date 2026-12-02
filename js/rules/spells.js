/**
 * How each instant and sorcery reads in this game, decided card by card (DESIGN.md,
 * section 5, "Spells"). Keyed by the spell's name.
 *
 *   text    the spell's text on the spell list, one entry per line. Without an entry
 *           the spell is cast as printed.
 *   recast  for a spell that can be cast again from the graveyard (Flashback, Escape,
 *           Harmonize, Retrace): that mechanic's name, the Spellbook's button. Once per
 *           combat, the player casts it again from the graveyard, and then it's exiled
 *           until combat is over (player/gear.js).
 *
 * Rules used again and again below:
 *   - Spells are cast on the player's own turn, so "until end of turn" and "this turn"
 *     become "until end of round" and "this round" (rules/terms.js says what a round is).
 *   - Text about the card itself as a card goes: "This spell can't be countered", Cycling,
 *     Splice, Forecast, being discarded, and a spell exiling itself (an exiled spell is
 *     back when combat is over anyway).
 *   - Reminder text goes for keywords that work differently in this game (rules/keywords.js).
 *   - Buyback keeps the spell ready instead of returning it to a hand.
 *   - Abilities that make tokens are kept for when summoning comes to the game, and
 *     words about hands, libraries and blocking stay with a WIP tooltip (rules/terms.js).
 *
 * Plain data, no DOM: tests can import it.
 */

export const SPELL_RULES = {
  'About Face': { text: ['Switch target creature\'s power and toughness until end of round.'] },
  'Aegis of the Heavens': { text: ['Target creature gets +1/+7 until end of round.'] },
  'Agony Warp': {
    text: [
      'Target creature gets -3/-0 until end of round.',
      'Target creature gets -0/-3 until end of round.',
    ],
  },
  // Buyback keeps the spell ready instead of returning it to a hand.
  'Allay': {
    text: [
      'Buyback {3} (You may pay an additional {3} as you cast this spell. If you do, it doesn\'t go to your graveyard: it\'s ready to cast again.)',
      'Destroy target enchantment.',
    ],
  },
  'Ancestors\' Aid': {
    text: [
      'Target creature gets +2/+0 and gains first strike until end of round.',
      'Create a Treasure token. (It\'s an artifact with "{T}, Sacrifice this token: Add one mana of any color.")',
    ],
  },
  'Ancestral Anger': {
    text: [
      'Target creature gains trample and gets +X/+0 until end of round, where X is 1 plus the number of cards named Ancestral Anger in your graveyard.',
      'Draw a card.',
    ],
  },
  'Apostle\'s Blessing': {
    text: [
      '({W/P} can be paid with either {W} or 2 life.)',
      'Target artifact or creature you control gains protection from artifacts or from the color of your choice until end of round.',
    ],
  },
  // Reach works differently in this game: its reminder text goes.
  'Arbor Armament': { text: ['Put a +1/+1 counter on target creature. That creature gains reach until end of round.'] },
  'Arms of Hadar': { text: ['Creatures target player controls get -2/-2 until end of round.'] },
  // Blocking is WIP (rules/terms.js).
  'Artful Dodge': {
    text: [
      'Target creature can\'t be blocked this round.',
      'Flashback {U} (Once per combat, you may cast this spell from your graveyard for its flashback cost. Then it\'s exiled until combat is over.)',
    ],
    recast: 'Flashback',
  },
  // Double strike works differently in this game: its reminder text goes.
  'Assault Strobe': { text: ['Target creature gains double strike until end of round.'] },
  'Awe Strike': {
    text: [
      'The next time target creature would deal damage this round, prevent that damage. You gain life equal to the damage prevented this way.',
    ],
  },
  // "This spell can't be countered" is text about the card itself.
  'Banefire': {
    text: [
      'Banefire deals X damage to any target.',
      'If X is 5 or more, the damage can\'t be prevented.',
    ],
  },
  'Banners Raised': { text: ['Creatures you control get +1/+0 until end of round.'] },
  // First strike works differently in this game: its reminder text goes.
  'Battlefield Promotion': {
    text: [
      'Put a +1/+1 counter on target creature. That creature gains first strike until end of round. You gain 2 life.',
    ],
  },
  // Spells are cast on the player's own turn, so "only before the combat damage step" goes, and the end step is the end of the round.
  'Berserk': {
    text: [
      'Target creature gains trample and gets +X/+0 until end of round, where X is its power. At the end of this round, destroy that creature if it attacked this round.',
    ],
  },
  'Bile Blight': {
    text: [
      'Target creature and all other creatures with the same name as that creature get -3/-3 until end of round.',
    ],
  },
  // Splice reveals the card from a hand: text about the card itself.
  'Blessed Breath': {
    text: [
      'Target creature you control gains protection from the color of your choice until end of round.',
    ],
  },
  'Boon of Erebos': { text: ['Target creature gets +2/+0 until end of round. Regenerate it. You lose 2 life.'] },
  'Bull Rush': { text: ['Target creature gets +2/+0 until end of round.'] },
  // "Exile Calamity's Wake" is text about the card itself: an exiled spell is back when combat is over anyway.
  'Calamity\'s Wake': { text: ['Exile all graveyards. Players can\'t cast noncreature spells this round.'] },
  'Canopy Claws': {
    text: [
      'Target creature loses flying until end of round.',
      'Flashback {G} (Once per combat, you may cast this spell from your graveyard for its flashback cost. Then it\'s exiled until combat is over.)',
    ],
    recast: 'Flashback',
  },
  'Chain to Memory': { text: ['Target creature gets -4/-0 until end of round. Scry 2.'] },
  'Channeled Dragonfire': {
    text: [
      'Channeled Dragonfire deals 2 damage to any target.',
      'Harmonize {5}{R}{R} (Once per combat, you may cast this spell from your graveyard for its harmonize cost. You may tap a creature you control to reduce that cost by {X}, where X is its power. Then it\'s exiled until combat is over.)',
    ],
    recast: 'Harmonize',
  },
  'Chase Inspiration': {
    text: [
      'Target creature you control gets +0/+3 and gains hexproof until end of round. (It can\'t be the target of spells or abilities your opponents control.)',
    ],
  },
  'Chilling Trap': { text: ['Target creature gets -4/-0 until end of round. If you control a Wizard, draw a card.'] },
  'Cling to Dust': {
    text: [
      'Exile target card from a graveyard. If it was a creature card, you gain 3 life. Otherwise, you draw a card.',
      'Escape—{3}{B}, Exile five other cards from your graveyard. (Once per combat, you may cast this spell from your graveyard for its escape cost. Then it\'s exiled until combat is over.)',
    ],
    recast: 'Escape',
  },
  // Cycling discards the card: text about the card itself.
  'Constricting Tendrils': { text: ['Target creature gets -3/-0 until end of round.'] },
  // Like Constricting Tendrils.
  'Coordinated Charge': { text: ['Creatures you control get +2/+1 until end of round.'] },
  'Crow Storm': {
    text: [
      'Create a 1/2 blue Bird creature token with flying named Storm Crow.',
      'Storm (When you cast this spell, copy it for each spell cast before it this round.)',
    ],
  },
  'Darkblast': {
    text: [
      'Target creature gets -1/-1 until end of round.',
      'Dredge 3 (If you would draw a card, you may mill three cards instead. If you do, return this card from your graveyard to your hand.)',
    ],
  },
  'Death Wind': { text: ['Target creature gets -X/-X until end of round.'] },
  'Disfigure': { text: ['Target creature gets -2/-2 until end of round.'] },
  'Downsize': {
    text: [
      'Target creature you don\'t control gets -4/-0 until end of round.',
      'Overload {2}{U} (You may cast this spell for its overload cost. If you do, change "target" in its text to "each.")',
    ],
  },
  'Eye Gouge': { text: ['Target creature gets -1/-1 until end of round. If it\'s a Cyclops, destroy it.'] },
  'Eyes of the Beholder': { text: ['Target creature gets -11/-11 until end of round.'] },
  'Flatten': { text: ['Target creature gets -4/-4 until end of round.'] },
  'Fleeting Distraction': {
    text: [
      'Target creature gets -1/-0 until end of round.',
      'Draw a card.',
    ],
  },
  'Flourishing Grapple': {
    text: [
      'Target creature or planeswalker an opponent controls that\'s red or white loses all abilities until end of round. Target creature you control deals damage equal to its power to that permanent.',
    ],
  },
  'Fruit of Tizerus': {
    text: [
      'Target player loses 2 life.',
      'Escape—{3}{B}, Exile three other cards from your graveyard. (Once per combat, you may cast this spell from your graveyard for its escape cost. Then it\'s exiled until combat is over.)',
    ],
    recast: 'Escape',
  },
  'Ghostform': { text: ['Up to two target creatures can\'t be blocked this round.'] },
  // Forecast reveals the card from a hand: text about the card itself.
  'Govern the Guildless': { text: ['Gain control of target monocolored creature.'] },
  'Grip of the Roil': {
    text: [
      'Surge {1}{U} (You may cast this spell for its surge cost if you or a teammate has cast another spell this round.)',
      'Tap target creature. It doesn\'t untap during its controller\'s next untap step.',
      'Draw a card.',
    ],
  },
  'Group Project': {
    text: [
      'Create a 2/2 red and white Spirit creature token.',
      'Flashback—Tap three untapped creatures you control. (Once per combat, you may cast this spell from your graveyard for its flashback cost. Then it\'s exiled until combat is over.)',
    ],
    recast: 'Flashback',
  },
  'Healing Grace': {
    text: [
      'Prevent the next 3 damage that would be dealt to any target this round by a source of your choice. You gain 3 life.',
    ],
  },
  'Healing Salve': {
    text: [
      'Choose one —',
      '• Target player gains 3 life.',
      '• Prevent the next 3 damage that would be dealt to any target this round.',
    ],
  },
  'Hysterical Blindness': { text: ['Creatures your opponents control get -4/-0 until end of round.'] },
  'Inflame': { text: ['Inflame deals 2 damage to each creature dealt damage this round.'] },
  'Ivory Charm': {
    text: [
      'Choose one —',
      '• All creatures get -2/-0 until end of round.',
      '• Tap target creature.',
      '• Prevent the next 1 damage that would be dealt to any target this round.',
    ],
  },
  'Lash of Malice': { text: ['Target creature gets +2/-2 until end of round.'] },
  'Leap': {
    text: [
      'Target creature gains flying until end of round.',
      'Draw a card.',
    ],
  },
  'Moogles\' Valor': {
    text: [
      'For each creature you control, create a 1/2 white Moogle creature token with lifelink. Then creatures you control gain indestructible until end of round.',
    ],
  },
  'Morsel Theft': {
    text: [
      'Prowl {1}{B} (You may cast this for its prowl cost if you dealt combat damage to a player this round with a Rogue.)',
      'Target player loses 3 life and you gain 3 life. If this spell\'s prowl cost was paid, draw a card.',
    ],
  },
  'Nightmare\'s Thirst': {
    text: [
      'You gain 1 life. Target creature gets -X/-X until end of round, where X is the amount of life you gained this round.',
    ],
  },
  // Cast "from anywhere other than your hand" is cast with flashback. Prowess works differently in this game: its reminder text goes.
  'Otterball Antics': {
    text: [
      'Create a 1/1 blue and red Otter creature token with prowess. If this spell was cast with flashback, put a +1/+1 counter on that creature.',
      'Flashback {3}{U} (Once per combat, you may cast this spell from your graveyard for its flashback cost. Then it\'s exiled until combat is over.)',
    ],
    recast: 'Flashback',
  },
  // Being discarded is text about the card itself.
  'Psychic Purge': { text: ['Psychic Purge deals 1 damage to any target.'] },
  'Quickchange': {
    text: [
      'Target creature becomes the color or colors of your choice until end of round.',
      'Draw a card.',
    ],
  },
  'Raven\'s Crime': {
    text: [
      'Target player discards a card.',
      'Retrace (Once per combat, you may cast this spell from your graveyard by discarding a land card in addition to paying its other costs. Then it\'s exiled until combat is over.)',
    ],
    recast: 'Retrace',
  },
  // Like Allay.
  'Recruit the Worthy': {
    text: [
      'Buyback {3} (You may pay an additional {3} as you cast this spell. If you do, it doesn\'t go to your graveyard: it\'s ready to cast again.)',
      'Create a 1/1 white Soldier creature token.',
    ],
  },
  // Its tokens leave at the end of the round, like its haste.
  'Salt Road Skirmish': {
    text: [
      'Destroy target creature. Create two 1/1 red Warrior creature tokens. They gain haste until end of round. Sacrifice them at the end of this round.',
    ],
  },
  // Like Calamity's Wake.
  'Secret of Bloodbending': {
    text: [
      'As an additional cost to cast this spell, you may waterbend {10}.',
      'You control target opponent during their next combat phase. If this spell\'s additional cost was paid, you control that player during their next turn instead. (You see all cards that player could see and make all decisions for them.)',
    ],
  },
  'Self-Reflection': {
    text: [
      'Create a token that\'s a copy of target creature you control.',
      'Flashback {3}{U} (Once per combat, you may cast this spell from your graveyard for its flashback cost. Then it\'s exiled until combat is over.)',
    ],
    recast: 'Flashback',
  },
  'Sever the Bloodline': {
    text: [
      'Exile target creature and all other creatures with the same name as that creature.',
      'Flashback {5}{B}{B} (Once per combat, you may cast this spell from your graveyard for its flashback cost. Then it\'s exiled until combat is over.)',
    ],
    recast: 'Flashback',
  },
  // Like Constricting Tendrils.
  'Spectacular Pileup': {
    text: [
      'All creatures and Vehicles lose indestructible until end of round, then destroy all creatures and Vehicles.',
    ],
  },
  // Like Blessed Breath.
  'Splicer\'s Skill': { text: ['Create a 3/3 colorless Phyrexian Golem artifact creature token.'] },
  // Like Constricting Tendrils.
  'Startling Development': {
    text: [
      'Until end of round, target creature becomes a blue Serpent with base power and toughness 4/4.',
    ],
  },
  'Subtle Strike': {
    text: [
      'Choose one or both —',
      '• Target creature gets -1/-1 until end of round.',
      '• Put a +1/+1 counter on target creature.',
    ],
  },
  'Twisted Reflection': {
    text: [
      'Choose one —',
      '• Target creature gets -6/-0 until end of round.',
      '• Switch target creature\'s power and toughness until end of round.',
      'Entwine {B} (Choose both if you pay the entwine cost.)',
    ],
  },
  'Ulcerate': { text: ['Target creature gets -3/-3 until end of round. You lose 3 life.'] },
  'Wind Sail': { text: ['One or two target creatures gain flying until end of round.'] },
  // Time Stop stays as printed for now: cast on the player's own turn, "End the turn"
  // only ends that turn. Undecided (DESIGN.md).
};
