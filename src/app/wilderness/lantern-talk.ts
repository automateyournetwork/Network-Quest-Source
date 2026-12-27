// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import script from '../../../content/spec007/dialogue/W21.json' with { type: 'json' };
import {
  isLanternDialogue, lanternCast, lanternConversation, lanternPortrait,
  type LanternLine, type LanternTopic,
} from '../../content/lantern-dialogue.ts';
import type { W21Options } from './W21.ts';
import { lanternReader } from './lantern-reader.ts';
import './lantern-talk.css';

export interface LanternTalkMedia {
  portrait?(portraitId: string): string | undefined;
  /** Only called on request. The returned function also cancels a pending load. */
  speak?(line: LanternLine, ended: () => void): () => void;
}

/** Read the existing joined state once per conversation. No quest or trial callbacks. */
export function createLanternTalk(hasJoined: () => boolean, media: LanternTalkMedia = {}) {
  const content = isLanternDialogue(script) ? script : null;
  let stop: (() => void) | undefined;
  function silence() {
    const cancel = stop;
    stop = undefined;
    cancel?.();
  }
  const talk: NonNullable<W21Options['talk']> = (ctx, place, opener) => {
    const { tag, button, fold } = lanternReader(ctx.doc);
    if (!content) {
      ctx.open('Conversation unavailable', tag('p', 'The dialogue could not be read. Look at a lantern for its evidence.'), opener);
      return;
    }
    const { title, greeting, opening, topics } = lanternConversation(content, place, hasJoined());
    const sheet = tag('div', '', 'w21-sheet w21-talk');
    function choice(label: string, act: () => void) {
      const item = button(label, () => {
        if (sheet.isConnected && sheet.contains(item)) act();
      });
      return item;
    }

    function voiceControl(line: LanternLine, play: NonNullable<LanternTalkMedia['speak']>) {
      const playButton = choice('Play voice', () => {
        if (stop) {
          silence();
          playButton.textContent = 'Play voice';
          return;
        }
        playButton.textContent = 'Stop voice';
        let interrupt: (() => void) | undefined;
        const cancel = () => interrupt?.();
        stop = cancel;
        // A late end event from another clip must not clear this one.
        const end = () => {
          if (stop !== cancel) return;
          stop = undefined;
          playButton.textContent = 'Play voice';
        };
        try { interrupt = play(line, end); }
        catch {
          end();
          playButton.textContent = 'Voice unavailable · Retry';
        }
      });
      return playButton;
    }

    function present(topic?: LanternTopic, index = 0, returnTo?: LanternTopic, replayOpening = false) {
      silence();
      const line = topic ? topic.lines[index]! : replayOpening && opening ? opening : greeting;
      const portraitId = lanternPortrait(line.speaker);
      const panel = tag('div', '', 'w21-speaker');
      const who = tag('h3', lanternCast[line.speaker]);
      const caption = tag('p', line.caption);
      who.tabIndex = -1;
      caption.id = 'w21-talk-caption';
      who.setAttribute('aria-describedby', caption.id);
      try {
        const src = media.portrait?.(portraitId);
        if (src) {
          const picture = tag('img');
          picture.alt = '';
          picture.onerror = () => picture.remove();
          picture.src = src;
          panel.append(picture);
        }
      } catch { /* The speaker and caption are sufficient without media. */ }
      const words = tag('div');
      words.append(who, caption);
      panel.append(words);
      sheet.replaceChildren();
      sheet.dataset['line'] = line.id;
      sheet.dataset['portrait'] = portraitId;
      const controls = tag('div', '', 'w21-actions');
      let focus: HTMLElement = who;
      if (topic) {
        sheet.append(tag('p', topic.question, 'w21-request'), tag('p', 'Line ' + (index + 1) + ' of ' + topic.lines.length));
        const more = choice('More questions', () => present(undefined, 0, topic));
        const next = index + 1 < topic.lines.length;
        controls.append(next ? choice('Next line', () => present(topic, index + 1)) : more);
        if (index) controls.append(choice('Previous line', () => present(topic, index - 1)));
        controls.append(next ? more : choice('Replay exchange', () => present(topic)));
      }
      sheet.append(panel);
      if (!topic) {
        const questions = tag('div', '', 'w21-actions w21-topics');
        for (const option of topics) {
          const ask = choice(option.question, () => present(option));
          if (option === returnTo) focus = ask;
          questions.append(ask);
        }
        sheet.append(tag('h4', 'Ask a question'), questions);
        if (opening) controls.append(choice(replayOpening ? 'Return to the dock greeting' : 'Replay the opening',
          () => present(undefined, 0, undefined, !replayOpening)));
      }
      if (line.audition && media.speak) controls.append(voiceControl(line, media.speak));
      controls.append(choice('Skip conversation', () => ctx.close()));
      sheet.append(controls);
      if (topic) sheet.append(fold('Read the full exchange', ...topic.lines.map(turn => {
        const row = tag('p');
        row.append(tag('strong', lanternCast[turn.speaker]), ' ', turn.caption);
        return row;
      })));
      if (sheet.isConnected) {
        sheet.scrollIntoView({ block: 'start', behavior: 'instant' });
        focus.focus();
      }
    }
    present();
    ctx.open(title, sheet, opener, silence);
  };
  return Object.assign(talk, { dispose: silence });
}
