// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import writing from '../../../content/spec007/dialogue/W05.json' with { type: 'json' };
import { hallCast, isHallDialogue, type HallLine, type HallTopic } from '../../content/hall-dialogue.ts';
import { hallButton } from './hall-reader.ts';
import type { HallOptions } from './W05.ts';
import './hall-talk.css';

export interface HallTalkMedia {
  portrait?(portraitId: string): string | undefined;
  /** Only requested by Play voice. Return a stop function, including for a pending load. */
  speak?(line: HallLine, ended: () => void): () => void;
}

/** One instance per Hall. Talk borrows the reader and has no actions in the hearing. */
export function createHallTalk(media: HallTalkMedia = {}) {
  const content = isHallDialogue(writing) ? writing : null;
  let stop: (() => void) | undefined;
  function silence() {
    const finish = stop;
    stop = undefined;
    finish?.();
  }
  const talk: NonNullable<HallOptions['talk']> = (ctx, place, opener) => {
    if (!content) {
      ctx.error(() => talk(ctx, place, opener));
      return;
    }
    const { doc } = ctx;
    const part = content.counters[place];
    const topics = part.topics.filter(topic => !topic.origin || topic.origin === ctx.origin);
    function tag<K extends keyof HTMLElementTagNameMap>(type: K, text = '', style = '') {
      const el = doc.createElement(type);
      el.className = style;
      el.textContent = text;
      return el;
    }
    const sheet = tag('div', '', 'nq-hall-talk');
    function button(text: string, action: () => void) {
      const control = hallButton(doc, text, () => {
        if (sheet.isConnected && sheet.contains(control)) action();
      });
      return control;
    }

    function present(topic?: HallTopic, index = 0, returnTo?: HallTopic) {
      silence();
      const line = topic ? topic.lines[index]! : part.welcome;
      const card = tag('div', '', 'nq-hall-exchange');
      const portraitId = 'spec007:PORTRAIT-' + line.speaker;
      let src: string | undefined;
      try { src = media.portrait?.(portraitId); }
      catch { /* The speaker and caption remain available without a portrait. */ }
      if (src) {
        const portrait = tag('img');
        portrait.alt = '';
        portrait.onerror = () => portrait.remove();
        portrait.src = src;
        card.append(portrait);
      }
      const text = tag('div');
      const who = tag('h3', hallCast[line.speaker]);
      who.tabIndex = -1;
      const caption = tag('p', line.caption, 'nq-hall-caption');
      caption.id = 'nq-hall-caption';
      who.setAttribute('aria-describedby', caption.id);
      text.append(who, caption);
      card.append(text);
      const controls = tag('div', '', 'nq-hall-talk-controls');
      if (topic) {
        const advance = index + 1 < topic.lines.length;
        const questions = button('More questions', () => present(undefined, 0, topic));
        controls.append(advance ? button('Next line', () => present(topic, index + 1)) : questions);
        if (index > 0) controls.append(button('Previous line', () => present(topic, index - 1)));
        controls.append(advance ? questions : button('Replay exchange', () => present(topic)));
      }
      const voice = media.speak;
      if (line.audition && voice) {
        const sound = button('Play voice', () => {
          if (stop) { silence(); sound.textContent = 'Play voice'; return; }
          sound.textContent = 'Stop voice';
          let interrupt: (() => void) | undefined;
          const cancel = () => interrupt?.();
          stop = cancel;
          const end = () => {
            // A delayed completion from a stopped clip cannot clear a newer play.
            if (stop === cancel) {
              stop = undefined;
              sound.textContent = 'Play voice';
            }
          };
          try { interrupt = voice(line, end); }
          catch {
            end();
            sound.textContent = 'Voice unavailable · Retry';
          }
        });
        controls.append(sound);
      }
      controls.append(button('Skip conversation', () => ctx.close()));
      sheet.dataset['line'] = line.id;
      sheet.dataset['portrait'] = portraitId;
      sheet.replaceChildren();
      if (topic) {
        sheet.append(tag('p', 'You asked “' + topic.question + '”', 'nq-hall-question'),
          tag('p', 'Line ' + (index + 1) + ' of ' + topic.lines.length, 'nq-hall-position'));
      }
      sheet.append(card);
      let focus: HTMLElement = who;
      if (!topic) {
        const questions = tag('div', '', 'nq-hall-questions');
        for (const option of topics) {
          const ask = button(option.question, () => present(option));
          if (option === returnTo) focus = ask;
          questions.append(ask);
        }
        sheet.append(tag('h4', 'Ask the witnesses'), questions);
      }
      sheet.append(controls);
      if (topic) {
        const transcript = tag('details');
        transcript.append(tag('summary', 'Read the full exchange'));
        for (const turn of topic.lines) {
          const row = tag('p');
          row.append(tag('strong', hallCast[turn.speaker]), ' ', turn.caption);
          transcript.append(row);
        }
        sheet.append(transcript);
      }
      if (sheet.isConnected) {
        sheet.scrollIntoView({ block: 'start', behavior: 'instant' });
        focus.focus();
      }
    }
    present();
    ctx.open(part.title, sheet, opener, silence);
  };
  return Object.assign(talk, { dispose: silence });
}
