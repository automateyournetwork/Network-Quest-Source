// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { Ajv2020 } from 'ajv/dist/2020.js';
import schema from '../specs/007-network-endless-wilderness/contracts/map.schema.json' with { type: 'json' };
import map from '../content/spec007/map.json' with { type: 'json' };
import catalog from '../content/spec007/catalog.json' with { type: 'json' };
import production from '../content/spec007/production.json' with { type: 'json' };
import earlier from '../src/services/campaign-policy.generated.json' with { type: 'json' };
import policy from '../src/services/wilderness-policy.generated.json' with { type: 'json' };
import { installWildernessMap } from '../src/content/wilderness-map.ts';

const validate = new Ajv2020({ strict: true, allErrors: true }).compile<typeof map>(schema);

export function checkWildernessMap(source: unknown = map) {
  if (!validate(source)) throw Error('content/spec007/map.json ' + JSON.stringify(validate.errors));
  const installed = installWildernessMap(policy, source);
  const { from } = installed.door;
  if (from !== earlier.posternFiling.roomId || new Map(Object.entries(earlier.cityEntries)).get(from + '.entry') !== from) {
    throw Error('Missing city door anchor');
  }
  const rooms = new Set(catalog.entries.filter(row => row.kind === 'room').map(row => row.id));
  for (const { id, region, name, objectiveId } of production.rooms) {
    const place = installed.room(id);
    if (!rooms.delete(id) || !place || place.name.replaceAll('’', "'") !== name || place.region !== region
      || place.objectiveId !== objectiveId) throw Error('Wilderness map disagrees with the roster at ' + id);
  }
  if (rooms.size) throw Error('Missing Wilderness map rooms');
}
