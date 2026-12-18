/** Texts of the "control" section. */
export const control = {
  // Control room: reports and controls (gen/controlRooms.ts). Each "changed" line is the same
  // announcement with small alterations: the puzzle is spotting which recording differs
  'observe.0.lines': ['LAST TRAIN AT 00.42.', 'DO NOT STAY ON PLATFORM.', 'CHECK YOUR TICKET.'],
  'observe.0.changed': ['LAST TRAIN AT 00.24.', 'DO NOT SIT ON THE BENCH.', 'KEEP YOUR TICKET.'],
  'observe.1.lines': [
    'NON-STOP TRAIN ON TRACK 2.',
    'STAND BEHIND THE LINE',
    'UNTIL IT HAS PASSED.',
  ],
  'observe.1.changed': ['NON-STOP TRAIN ON TRACK 3.', 'STAND ON THE LINE', 'UNTIL IT HAS STOPPED.'],
  'observe.2.lines': [
    'THE STATION CLOSES SHORTLY.',
    'LEAVE VIA THE CONCOURSE.',
    'LEAVE NOTHING BEHIND.',
  ],
  'observe.2.changed': [
    'THE STATION CLOSE SHORTLY.',
    'GO DOWN VIA THE CONCOURSE.',
    'LEAVE NO ONE BEHIND.',
  ],
  'sector.switches': ['LIGHT', 'SHUTTERS', 'MASTER LEVER'],
} as const;
