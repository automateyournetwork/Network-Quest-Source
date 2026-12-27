// Copyright 2026 John Capobianco. Code: Apache-2.0. Original writing and artwork: CC BY 4.0.
import { renderCanopy } from './canopy';
import type { ManualChapter } from './chapters';
import './dispatches.css';

const letters = [
  {
    realm: 'The Endless Wilderness', layer: 'Network',
    story: 'The Pathfinder unfolds a map the size of the table. Two trails leave the city. The nearer sign points straight to the beacon, but that trail ends at a washed-out bridge.',
    question: 'Which next hop would you choose for the beacon’s address? How would you check for a way back?',
  },
  {
    realm: 'The Great Crossing', layer: 'Transport',
    story: 'At the far quay the Quartermaster has received bundles one, three and four. A courier pigeon lands with another copy of three. The pigeon swears it flew only once.',
    question: 'What should the receiver keep, and how could the sender learn which part of the message is still missing?',
  },
  {
    realm: 'The Gateway Realm', layer: 'Session',
    story: 'The Gatekeeper knows your name. The clerk has your first three answers. Between one bell and the next, the conversation breaks off just as you hand over the fourth.',
    question: 'Where can both sides safely resume? What would tell you that the clerk already recorded your last answer?',
  },
  {
    realm: 'The Mirror Realm', layer: 'Presentation',
    story: 'The Alchemist holds two copies of the dispatch to the light. The seals match and the bytes agree. One mirror shows the name of a city. The other shows a row of empty squares.',
    question: 'How did each mirror decode the bytes? Could the right letter be missing from the font?',
  },
  {
    realm: 'The Citadel', layer: 'Application',
    story: 'At last the Archmage can see the beacon from the tower. The dispatch desk can find the archive by name, and its door opens. Every request for the repair record still comes back empty.',
    question: 'Which service would you check next? What would prove that the person at the desk can read the record?',
  },
] as const;

// The reader rebuilds the chapter for continuous view and printing. Keep the
// same controls, selected observation and port log for the life of this book.
let canopy: HTMLElement | undefined;

/** The dispatches are independent of the player's game, provider and save slot. */
export const dispatches: ManualChapter = {
  id: 'dispatches', title: 'Beyond the Iron Threshold', section: 'The Iron City and beyond',
  render(subheading = 'h2') {
    const article = document.createElement('div');
    article.className = 'nq-dispatches';
    article.innerHTML = `<p class="dispatch-intro">The first dispatch comes from the Iron City, where your next adventure begins. Choose Start Level 2 at the title or finish a working repair and cross the Iron Threshold. At the Wilderness Postern, a gateway receipt tells you the letter made it across the local link. Who carries it beyond the gate? File the handover at C12 and check Wilderness routes, or choose Start Level 3 for a separate journey. The last four letters preview Layers 4–7.</p>
      <section class="dispatch-city">
        <${subheading}><span>Level 2 · Data Link</span>The Iron City</${subheading}>
        <p>The Switchmaster sends a sketch of three bridges. Read the lamps, follow the path and check for a reply. Try each observation in turn. This exercise leaves your adventure unchanged.</p>
        <p><a href="iron-city/#atlas/C09">Visit the Canopy in Volume II</a> · <a href="iron-city/#network">Read the network map</a></p>
      </section>`;
    const city = article.querySelector('.dispatch-city')!;
    canopy ??= renderCanopy();
    city.append(canopy);
    const plate = document.createElement('figure');
    plate.innerHTML = `<img src="../guides/iron-city-canopy.png" width="1280" height="720" loading="lazy" alt="In the illustrated Iron City rehearsal, Alder, Birch and Cedar stand on spans around a clockwork tree. The apprentice and Photon inspect Cedar’s C2 port."/>
      <figcaption><strong>Workshop archive</strong> · A still from the Spanning Tree Canopy rehearsal, December 12. The lamps are lit and Cedar’s C2 is discarding.
      <small>Network Quest © 2026 John Capobianco · CC BY 4.0</small></figcaption>`;
    city.append(plate);
    for (const [index, letter] of letters.entries()) {
      const section = document.createElement('section');
      section.className = 'dispatch-letter';
      section.innerHTML = `<${subheading}><span>Layer ${index + 3} · ${letter.layer}${index ? ' preview' : ' · Level 3'}</span>${letter.realm}</${subheading}>
        <div><p>${letter.story}</p><p>${letter.question}</p></div>`;
      article.append(section);
    }
    return article;
  },
};
