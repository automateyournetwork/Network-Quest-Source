// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Observe the live in-memory image of the connected local walk. A refusal
// exercises the same journal recovery path. The walk keeps its host private,
// so join it just after it is made, before any room mounts. Stop the build if
// that place has moved, rather than running without a hook.
const anchor = '\n  let retire = () => {}\n';

export function watchWalk(code) {
  if (code.split(anchor).length !== 2) throw Error('The walk no longer has one place to observe its host');
  return code.replace(anchor, () => anchor + `
  window.questImage = () => JSON.stringify(host.current());
  const replace = host.replace.bind(host);
  host.replace = (...args) => !window.refuseQuest && replace(...args);
`);
}
