// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { evaluateFences } from '../../domain/network/fences.ts';
import type { PracticePage } from './practice.ts';

export function plumbBob(): PracticePage | null {
  const inspect = (Bridge: string) => evaluateFences({ type: 'inspect-plan', fences: {
    Badgers: '10.20.0.0/25', Herons: '10.20.0.128/26', Voles: '10.20.0.192/27',
    Wrens: '10.20.0.224/28', Bridge,
  } }).events[0];
  const before = inspect('10.20.0.240/31'), crooked = inspect('10.20.0.253/31'), moved = inspect('10.20.0.254/31');
  if (before?.type !== 'layout.shown' || moved?.type !== 'layout.shown'
    || crooked?.type !== 'submission.rejected' || crooked.reason !== 'host-bits-set') return null;
  const plot = moved.rows.Bridge;
  const reveal = (heading: string): PracticePage => ({
    heading,
    strip: ['Released · ' + before.rows.Bridge.prefix, 'Occupied · ' + plot.prefix],
    lines: [
      'Unused now · ' + moved.unused.join(', '),
      'The old pair joins the adjacent free blocks. The new pair takes the last two addresses. We still have 14 spare addresses, in different places.',
    ],
  });
  return {
    heading: 'Move both banks',
    lines: [
      'In 10.20.0.0/24 the farms cover .0 through .239. The bridge holds ' + before.rows.Bridge.prefix +
        '. Its two addresses must move together as one aligned point-to-point /31.',
      'Unused now · ' + before.unused.join(', '),
      'Where does the last complete pair begin?',
    ],
    actions: {
      'Set the first peg at .253': {
        heading: 'The cord hangs between plots',
        lines: ['A /31 starts on a multiple of ' + crooked.blockSize + '. The address .253 ends the pair ' +
          crooked.containing + '. Try the next even peg. The bridge stays at ' + before.rows.Bridge.prefix + '.'],
      },
      'Set the first peg at .254': {
        heading: 'The last two pegs line up',
        strip: plot.usable,
        lines: ['Both endpoints can be used on this point-to-point /31, even .255. There is no directed broadcast.',
          'The whole bridge moved to ' + plot.prefix + '. What happens to .240 and .241?'],
        actions: {
          'Mark the old plot free': reveal('The quilt gains two squares at the old site'),
          'Keep the old plot fenced': reveal('That reserves the same bridge twice'),
        },
      },
    },
  };
}
