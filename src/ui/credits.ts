// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

import './credits.css';

/** Only the short credits enter the application shell. Detailed registers load on demand. */
export function appendCredits(panel: HTMLElement) {
  const doc = panel.ownerDocument;
  panel.classList.add('nq-credits');
  const paragraph = (text: string) => {
    const p = doc.createElement('p');
    p.textContent = text;
    panel.append(p);
  };
  const heading = (text: string) => {
    const h = doc.createElement('h3');
    h.textContent = text;
    panel.append(h);
  };
  const link = (label: string, href: string) => {
    const a = doc.createElement('a');
    a.textContent = label;
    a.href = href;
    // Leaving the adventure tab would discard guest progress.
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    links.append(a);
  };

  paragraph('Network Quest · John Capobianco and contributors');
  paragraph('John Capobianco directed The Underworld and The Iron City. OpenAI Codex assisted with writing, programming, modelling and sound design.');
  heading('The two realms');
  paragraph('The team built the cast and rooms in Blender. Three.js brings them to the stage. OpenAI image generation supplied scene layers, portraits and illustrations.');
  paragraph('ACE-Step generated the Underworld music. The team edited its mixes in Audacity. The Iron City score, ambience and effects use local synthesis. Kokoro voices selected Underworld and Canopy lines. Every exchange is readable.');
  heading('Reuse and attribution');
  paragraph('Original code uses Apache-2.0. Writing, art and audio use CC BY 4.0 where the project controls the rights. Credit the creators, keep notices and describe changes. Libraries and models retain their own terms.');
  paragraph('These links open in a new tab. The media register covers The Underworld.');
  const links = doc.createElement('div');
  links.className = 'nq-credit-links';
  panel.append(links);
  link('Media credits and editable sources', import.meta.env.BASE_URL + 'credits/media.html');
  link('Software notices and full license texts', import.meta.env.BASE_URL + 'credits/notices.txt');
  link('Network Quest source repository', 'https://github.com/automateyournetwork/Network-Quest-Source');
}
