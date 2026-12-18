/** Texts of the "journal" section. */
export const journal = {
  // Journal notes the game writes itself (noted as references: `<key>.title` and `.text`)
  'journal.keyClosed.title': 'Something locked',
  'journal.keyClosed.text': 'At {station} (-{level}) there is {key}. {reason}.',
  'journal.door.card.title': 'A service door',
  'journal.door.card.text':
    'At {station} there is a maintenance door that opens with the blue card. It saves a detour.',
  'journal.door.bolt.title': 'A service door',
  'journal.door.bolt.text':
    "At {station} there is a door barred from the other side. If I open it from over there, the bolt won't bar it again.",
  'journal.door.blue.title': 'A blue door',
  'journal.door.blue.text':
    'At {station} (-{level}), the control room door has a reader: it wants the blue card.',
  'journal.descend.title': 'Passage closed',
  'journal.descend.text': 'At {station} there is a way down to level -{level}. {reason}.',
  'journal.master.title': 'Master lever',
  'journal.master.text':
    "Sector -{level}'s lever is down: from {station}, express trains now run to {stationTarget}.",
  'journal.control.code.title': 'Sector -{level} control room',
  'journal.control.code.text':
    "It's at {station}. The panel asks for four digits. Someone will have them written down somewhere on this level.",
  'journal.control.stations.title': 'Sector -{level} control room',
  'journal.control.stations.text':
    "It's at {station}. The panel wants the stations of a line in order. The order is learned by traveling: the journal map draws it as you go.",
  'journal.control.energy.title': 'Sector -{level} control room',
  'journal.control.energy.text':
    "It's at {station}. Five circuits and only three fuses. Each circuit switches some of the lights: all four have to end up lit.",
  'journal.control.slot.title': 'Sector -{level} control room',
  'journal.control.slot.text':
    "It's at {station}. The crank is missing from its shaft. It must be at another station on this level.",
  'journal.control.observe.title': 'Sector -{level} control room',
  'journal.control.observe.text':
    "It's at {station}. Four recordings and an official bulletin. One doesn't say the same thing: that one is the real platform.",
  'journal.code.title': 'Code noted',
  'journal.code.text': 'Control room at {stationWhere} (-{level}): {code}',
  'journal.cab.title': 'The maintenance train',
  'journal.cab.text':
    'At {station} there is a shunting locomotive with its cab locked. The reader takes the red card.',
  'journal.ticketHint.title': 'The ticket',
  'journal.ticketHint.text':
    "The turnstiles' emergency release asks for a ticket. They come out of the machines, on both sides of the line.",
  'journal.power.title': 'No power',
  'journal.power.text':
    'Some stations have their motor stopped: no turnstiles, no machines, no panels. Green beacons on the floor lead to the machine room; the lever is there.',
  'journal.ticket.title': 'Your ticket',
  'journal.ticket.text':
    'Single ticket, valid tonight. Underneath, in capitals, a name: "{name}". It is yours.',
  'journal.shortcut.card.title': 'The blue card',
  'journal.shortcut.card.text':
    'It belongs to maintenance. Besides the switch room, it opens the service doors, the ones marked MAINTENANCE, in any station: shortcuts that save detours.',
  'journal.shortcut.level.title': 'Shortcut to Level -{level}',
  'journal.shortcut.level.text':
    'Something has changed on the tracks. At {station}, on the Line {line} platform, some trains now run straight down to Level -{level}.\nYou can tell them by the red sign on the side: EXPRESS -{level}.',
} as const;
