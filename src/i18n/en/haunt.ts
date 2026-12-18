/** Texts of the "haunt" section. */
export const haunt = {
  // Events in the train cars (systems/carHaunts.ts)
  'haunt.answer': 'Answer',
  'haunt.lookPhone': 'Look at the phone',
  'haunt.phoneDead': 'Dead battery. The last missed call is from your own number',
  'haunt.phoneBreath': 'On the other end, someone is breathing. They hang up first',
  'haunt.lookLuggage': 'Examine the suitcase',
  'haunt.luggageTag':
    'The tag reads "{name}", half rubbed out. It weighs as if someone were inside',
  'wake.lines': [
    "You wake up on the bench. You don't remember falling asleep.",
    'The same bench. The same hour.',
    "Again. The marks on the wall weren't this close together.",
    'The bench is still warm, as if someone had just got up.',
    'The bench remembers your posture.',
    "You dreamed of a train that wouldn't stop.",
    'The hand you write with aches.',
    'For a moment you thought you were home.',
    'You hear doors closing. There is no train.',
  ],
} as const;
