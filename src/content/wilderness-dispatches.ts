// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import manuscript from '../../content/spec007/dispatches.json' with { type:'json' };
import type { WildernessOrigin } from '../state/wilderness/campaign-types.ts';

const exercises = {
  'IC-E1': ['The Spare Road','06'],
  'IC-E2': ['The Last Courier','05'],
  'dead-letter': ['The Dead Letter','01'],
  direct: ['The Blank Atlas','01'],
} as const satisfies Record<WildernessOrigin['kind'],readonly [string,string]>;

function exactly(input: unknown, keys: string[]): input is Record<string,unknown> {
  return !!input && typeof input === 'object' && !Array.isArray(input)
    && Object.keys(input).length === keys.length && keys.every(k => Object.hasOwn(input,k));
}
const text = (value:unknown) => typeof value === 'string' && !!value.trim();

// These are reading prompts only. No new reward, action or eligibility rules.
export function isDispatchBook(input:unknown): input is typeof manuscript {
  if (!exactly(input,['copyright','routes','accords']) || !text(input['copyright'])) return false;
  const { routes, accords } = input;
  if (!exactly(routes,Object.keys(exercises)) || !exactly(accords,['Link-State','DUAL'])
    || !Object.values(accords).every(text)) return false;
  for (const [key,[title,n]] of Object.entries(exercises)) {
    const route = routes[key];
    if (!exactly(route,['title','roomId','objectiveId','fieldwork','filed','briefing','reply','report','limit'])
      || route['title'] !== title || route['roomId'] !== 'spec007:W'+n || route['objectiveId'] !== 'spec007:O'+n
      || !Object.values(route).every(text)) return false;
  }
  return true;
}

export const dispatchBook = isDispatchBook(manuscript) ? manuscript : null;
