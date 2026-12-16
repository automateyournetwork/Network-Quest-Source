// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
export const ticketPrompts = {
  underworld: [
    'What did you observe?',
    'Which two endpoints did you test?',
    'What did you change?',
    'What did the repeat measurement show?',
    'Did the endpoint service respond?',
  ],
  'iron-city': [
    'Where did it enter?',
    'Which VLAN?',
    'Which source was learned?',
    'Which ports could forward?',
    'What changed on retest?',
  ],
} as const;

/** The atlas already provides the routes on side A. Keep side B readable without a PDF viewer. */
export function fieldTicket(volume: keyof typeof ticketPrompts, instructions: HTMLParagraphElement) {
  const section = document.createElement('div');
  section.className = 'atlas-foldout';
  const heading = document.createElement('strong');
  heading.textContent = volume === 'underworld' ? 'Workshop repair ticket' : 'Switch repair ticket';
  const introduction = document.createElement('p');
  introduction.append(heading, volume === 'underworld'
    ? ' · Record the room and date. Keep the first reading, change one thing, then test again.'
    : ' · Record the room, observer, attempt, tick and configuration. Follow one frame. Keep predictions separate from observed copies.');
  const questions = document.createElement('ol');
  for (const prompt of ticketPrompts[volume]) {
    const item = document.createElement('li');
    item.textContent = prompt;
    questions.append(item);
  }
  section.append(instructions, introduction, questions);
  return section;
}
