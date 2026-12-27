// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { runStoneTrial } from '../../domain/network/runestones.ts';
import type { PracticePage } from './practice.ts';

// The partly compressed inscription in NW19.render.part has a visible
// zero beside the gap. Preserve both the spelling and its independent bits.
const text = '2001:DB8:0::ff00:042:8329';
const tablet = { prompt:'exact-canonical', text, referenceHex128:'20010db8000000000000ff0000428329' };

export function runestoneReading(initial: unknown = tablet): PracticePage | null {
  const canonical = '2001:db8::ff00:42:8329', padded = '2001:db8::ff00:0042:8329', changed = '2001:db8::ff00:42:8328';
  const trySpelling = (answer: string) => runStoneTrial(initial, { type:'render', answer });
  const correct = trySpelling(canonical), [source] = correct.events;
  const leading = trySpelling(padded).events.at(-1), other = trySpelling(changed).events.at(-1);
  if (correct.outcome !== 'accepted' || source?.type !== 'address.read' || !source.valid || source.text !== text ||
    leading?.type !== 'submission.rejected' || leading.reason !== 'noncanonical' ||
    other?.type !== 'submission.rejected' || other.reason !== 'different-bits') return null;

  const groups = source.expanded.split(':');
  const count = 'Three groups before the double colon and three after it leave room for two. The visible zero is the third stone.';
  const answer = 'The canonical spelling is ' + source.canonical + '.';
  return {
    heading:'Under the sash',
    lines:['Read ' + source.text + '. Each group, or hextet, holds 16 bits. Eight together make an IPv6 address.',
      'On the left you can see 2001, DB8 and 0. On the right you can see ff00, 042 and 8329. How many groups does the double colon hide?'],
    actions:{
      'Three hidden groups':{ heading:'Count the visible zero', lines:[count,'Three more would give nine groups. Uncover the sash and you get ' + source.expanded + '.'] },
      'Two hidden groups':{
        heading:'Eight stones',
        strip:groups,
        lines:[count, 'Now cover the longest run of two or more zero groups with one double colon. Use lowercase letters and trim leading zeros inside each group.',
          'Which spelling follows those rules and keeps all 128 bits? Watch the last two stones.'],
        actions:{
          [padded]:{ heading:'Two extra zeros', lines:['0042 and 42 have the same value. The spelling with 0042 is valid input, but the canonical form drops both leading zeros.',answer] },
          [changed]:{ heading:'A different address', lines:['The last stone changed from 8329 to 8328. That changes one bit even though the zero groups are right.',answer] },
          [canonical]:{ heading:'A single sash', lines:['The visible zero joins its two neighbors. The sash now covers stones 3 through 5. DB8 becomes db8 and 0042 becomes 42.',
            answer,'All 128 bits match. “Even the one that paid for a seat,” says Hector.'] },
        },
      },
    },
  };
}
