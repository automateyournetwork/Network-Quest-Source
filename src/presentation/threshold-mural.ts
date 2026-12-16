// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { GameState } from '../state/types';
import { currentThresholdEnding } from './outcome-audio-events';
import type { RoomDecorationFactory } from './three-room';
import { BoxGeometry, CanvasTexture, Mesh, MeshBasicMaterial, SRGBColorSpace, type Scene } from 'three';

/** A removable station sign on the live gate. PR111's paper notice stays in the original GLB. */
function stationSign(scene: Scene, doc: Document) {
  const gate = scene.children.find(node => node.userData['roomSubjectId'] === 'spec001:PR111');
  if (!gate) return;
  const face = doc.createElement('canvas');
  face.width = 512; face.height = 144;
  const ink = face.getContext('2d');
  if (!ink) return;
  ink.fillStyle = '#533520'; ink.fillRect(0, 0, 512, 144);
  ink.fillStyle = '#efb66e'; ink.fillRect(2, 2, 508, 140);
  ink.fillStyle = '#0d282b'; ink.fillRect(8, 8, 496, 128);
  ink.fillStyle = '#efb66e';
  for (const x of [24, 488]) for (const y of [24, 120]) {
    ink.beginPath(); ink.arc(x, y, 6, 0, 2 * Math.PI); ink.fill();
  }
  ink.fillStyle = '#fff0cb'; ink.textAlign = 'center';
  ink.font = 'bold 60px Georgia, serif';
  ink.fillText('THRESHOLD', 256, 65, 420);
  ink.fillText('CUSTOMS', 256, 121, 420);
  const texture = new CanvasTexture(face);
  texture.colorSpace = SRGBColorSpace;
  const front = new MeshBasicMaterial({ map: texture, toneMapped: false });
  const rim = new MeshBasicMaterial({ color: 0x8b5222 });
  const board = new Mesh(new BoxGeometry(2.02, .56, .05), [rim, rim, rim, rim, front, rim]);
  board.name = 'Threshold Customs';
  // The old cartouche faces +Z at a fixture scale of 1.015, just above the central door strap.
  board.position.set(0, 1.54, .26);
  gate.add(board);
  return {
    board,
    dispose() { board.removeFromParent(); board.geometry.dispose(); front.dispose(); rim.dispose(); texture.dispose(); },
  };
}

/** Raise one native relief into PR115's recessed folio after a recorded classification. */
export function createThresholdMural(game: () => GameState | null, installed?: () => boolean): RoomDecorationFactory {
  return (scene, stage) => {
    const folios = (['E01','E02','E03'] as const).map(outcome => {
      const node = scene.getObjectByName('Mural' + outcome);
      if (!node || node.userData['outcome'] !== outcome || !Number.isFinite(node.userData['displayOffsetZ'])) {
        throw new Error('Unregistered Threshold mural');
      }
      node.position.z += node.userData['displayOffsetZ'];
      return { node, outcome };
    });
    const customs = installed && stationSign(scene, stage.ownerDocument);
    const update = () => {
      if (customs && installed) customs.board.visible = installed();
      const earned = currentThresholdEnding(game());
      for (const { node, outcome } of folios) node.visible = outcome === earned;
      stage.dataset['muralFolio'] = earned ?? 'blank';
    };
    update();
    return { updateView: update, layout() {}, dispose() { customs?.dispose(); delete stage.dataset['muralFolio']; } };
  };
}
