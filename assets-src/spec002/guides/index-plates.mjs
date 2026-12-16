// Copyright 2026 John Capobianco and Network Quest contributors.
// Code: Apache-2.0. Original text and illustration coordinates: CC BY 4.0.
// Run from the repository root. Keep camera metadata and art sources out of
// the player bundle. Only the public book needs these marked-up positions.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const source = 'assets-src/spec002/guides/room-plates.json';
const { rooms } = JSON.parse(readFileSync(source));
const output = 'src/manual/iron-city/plate-index.json';
const plates = rooms.map(room => {
  const mark = (name, [x, y]) => ({ name, x, y });
  const stops = {
    Landmarks: room.landmarks.map(item => mark(item.label, item.point)),
    Cast: room.cast.map(item => mark(item.title, item.point)),
    Signs: room.labels.map(({ text, rect: [left, top, w, h] }) =>
      mark(text.replaceAll('\n', ' '), [left + w / 2, top + h / 2])),
    Exits: room.doors.filter(exit => exit.anchor).map(exit => mark(exit.name, room.camera.anchors[exit.anchor])),
    Fittings: room.props.filter(prop => prop.enabled && !room.landmarks.some(item => item.assetId === prop.assetId))
      .map(prop => mark(prop.title, prop.point)),
  };
  return { id: room.roomId, alt: room.alt, stops };
});
const data = JSON.stringify({ source, license: 'CC-BY-4.0', plates }, null, 2) + '\n';
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), data, 'Regenerate the Iron City plate index');
else writeFileSync(output, data);
