// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { checkFenceStep, evaluateFences, families, type FenceAction, type Layout } from '../../domain/network/fences.ts';
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { appendAddressText } from '../../ui/wilderness/address-groups.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import type { GuestContext, GuestEntry, GuestRoom } from './guest-room.ts';
import { addressExhibits, chorus, weathercock } from './valley-exhibits.ts';
import { prepareValley } from './valley-scene.ts';
import { questButton } from './quest.ts';
import { cidrRelay, pennyCensus } from './valley-quests.ts';
import { valleyVisit } from './valley-visit.ts';
import { plumbBob } from './valley-practice.ts';
import { practiceButton } from './practice.ts';
import { bridgeDesk, claims, cottageDesk, expand, fenceDesk, quiltDesk, readings, refusal,
  type SurveyDraft } from './valley-desk.ts';
import hillside from './valley.svg?raw';
import './W02.css';

export const room: GuestRoom = { id: 'W02', title: 'The Valley of Four Numbers', compactTitle: 'Four Numbers', mount };
const order = ['fences', 'quilt', 'cottage', 'bridge'] as const;
type Step = typeof order[number];
const names = { fences: 'folding fence', quilt: 'fallow quilt', cottage: 'cottage weathercock', bridge: 'footbridge' };
const guide = {
  maskwell: 'Look at the survey for quests with Slash and Penny, the plumb bob or address exhibits.',
  fences: 'Move complete plots to give each family enough room.',
  quilt: 'Mark the unused addresses left after building the bridge.',
  cottage: 'Choose one cottage and a farm broadcast. Talk to the rooster to tell a secret.',
  bridge: 'Test both banks as a separate point-to-point /31.',
};
const talk = {
  fences: '“One hundred Badgers and fifty Herons,” groans the fence. “I can hold them both. Just not on the same ground.”',
  quilt: '“Leave me the spare addresses,” the quilt whispers. “I’ve a soft spot for land the bridge can do without.”',
  cottage: '“One address wakes one cottage. The directed broadcast wakes the entire farm.” The tin rooster clears his throat.',
  bridge: '“A bridge only has two ends,” says the west bank. The east bank has counted twice and agrees.',
};
const walk = {
  fences: 'A straight row of oak pegs runs across the hill. You stand where the reed beds meet the burrows.',
  quilt: 'You sit on a velvet square. A little stitched number peeks out from beneath your boot.',
  cottage: 'You climb past the Voles’ mill to the tiled roof. The rooster turns to face you.',
  bridge: 'You follow the stream down to the two stone boot prints, one on each bank.',
};
const look = {
  quilt: 'A stitched map of the land left after the four farms. Lay the quilt only where the bridge leaves room.',
  cottage: 'The rooster turns into a megaphone. Its call belongs at the last address in an ordinary farm subnet.',
  bridge: 'Two opposing boot prints mark the ends of one point-to-point link. A /32 names just one address.',
};

/** Mount after an admitted walk or Atlas arrival. The guest exercise stays independent. */
export function mountValley(ctx: GuestContext, host: FieldworkHost) {
  return mount(ctx, host);
}

function mount(ctx: GuestContext, host?: FieldworkHost) {
  const quests = host && createQuestJournal(host, 'spec007:W02');
  const visit = quests && valleyVisit(quests.field);
  const trial = prepareValley();
  if (host && !visit || trial.outcome === 'authoring-error') { ctx.error(() => mount(ctx, host)); return; }
  const { doc, stage } = ctx;
  const { scenario, allocation, observer } = trial;
  const previous = visit?.settlement;
  const draft: SurveyDraft = previous ? {
    fences: previous.fences, family: previous.family, door: previous.cottage, bell: previous.broadcast,
    unused: previous.layout.unused.join(', '), ends: 'both', broadcast: 'none', selected: previous.family,
  } : {
    fences: { Badgers: '10.20.0.0/25', Herons: '10.20.0.64/26', Voles: '10.20.0.192/27',
      Wrens: '10.20.0.224/28', Bridge: '10.20.0.240/30' },
    selected: 'Herons', unused: '', family: 'Badgers', door: '', bell: '', ends: '', broadcast: '',
  };
  let attempt = visit?.attempt ?? 1, step: Step = previous ? 'bridge' : 'fences', failed = false, proven = !!previous;
  let caption = previous ? `O02 complete. The ${previous.family} kept their cottage at ${previous.cottage}. `
    + `Their directed broadcast is ${previous.broadcast}. The /31 trial used ${previous.pair} with no directed broadcast.` : '';
  let layout: Layout | undefined = previous?.layout;
  let text: ReturnType<typeof roomView<keyof typeof guide>> | undefined;
  ctx.bindHints?.(() => ({ room: 'W02', step, attempt, fences: { ...draft.fences }, family: draft.family, layout }));
  const scene = doc.createElement('section');
  scene.className = 'nq-valley';
  scene.setAttribute('aria-label', 'The Great Land Dispute');
  const backdrop = doc.createElement('div');
  backdrop.className = 'nq-valley-art';
  backdrop.setAttribute('aria-hidden', 'true');
  backdrop.innerHTML = hillside;
  const sign = doc.createElement('header'), heading = doc.createElement('h2'), lead = doc.createElement('p');
  sign.className = 'nq-valley-sign';
  heading.textContent = 'The Great Land Dispute';
  sign.append(heading, lead);
  const targets = new Map<Step, HTMLButtonElement>();
  function cue() {
    return proven ? 'O02 complete · The four farms are home' : failed ? 'Review the survey and try again'
      : 'Use the ' + names[step];
  }
  const pegs = () => { scene.dataset['pegs'] = families.map(name => draft.fences[name]).join(' '); };
  function refresh() {
    lead.textContent = cue() + ' · Attempt ' + attempt;
    scene.dataset['phase'] = proven ? 'settled' : step;
    pegs();
    for (const [id, target] of targets) target.dataset['next'] = String(!proven && id === step);
  }
  function record(kind: GuestEntry['kind'], line: string, survey?: ReturnType<typeof evaluateFences>['residual']) {
    ctx.record({ attempt, kind, configuration: scenario.id, profile: scenario.profileId, observer,
      family: 'ipv4', caption: line, ...(kind === 'proof' && { objective: 'spec007:O02' as const }) }, survey);
    ctx.say(line);
  }
  function revise(id: Step, opener: HTMLElement) {
    if (prepareValley().outcome === 'authoring-error') { ctx.error(() => revise(id, opener)); return; }
    attempt++;
    failed = false;
    caption = '';
    step = id;
    if (step === 'fences') layout = undefined;
    refresh();
    record('retry', 'Maskwell saves the chalk marks for another try. Previous readings are stale. ' + cue() + '.');
    edit(opener);
  }
  function inspect(opener: HTMLElement, reviseFrom?: Step) {
    const sheet = doc.createElement('section');
    sheet.className = 'nq-survey';
    const line = doc.createElement('p');
    const check = evaluateFences({ type: 'inspect-plan', fences: draft.fences }, attempt, allocation);
    if (check.outcome === 'authoring-error') { ctx.error(() => inspect(opener, reviseFrom)); return; }
    const issue = check.events.find(event => event.type === 'submission.rejected');
    const map = check.events.find(event => event.type === 'layout.shown');
    appendAddressText(line, caption || (issue ? refusal(issue) : 'The pegs line up. Raise the fences to try the next part.'), 'nq-survey-ip');
    sheet.append(line);
    if (!proven) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.textContent = failed ? 'Try again' : reviseFrom ? 'Revise the ' + names[reviseFrom] : 'Use the ' + names[step];
      button.onclick = () => failed || reviseFrom ? revise(reviseFrom ?? step, opener) : edit(opener);
      sheet.append(button);
    }
    if (visit && quests) {
      const exhibits = doc.createElement('button');
      exhibits.type = 'button';
      exhibits.textContent = 'Explore address exhibits';
      exhibits.onclick = () => addressExhibits(ctx, opener);
      sheet.append(exhibits, practiceButton(ctx, opener, 'W02', plumbBob),
        questButton(ctx, opener, quests, 'SQ03', cidrRelay), questButton(ctx, opener, quests, 'SQ04', pennyCensus));
      if (map) {
        const whisper = doc.createElement('button');
        whisper.type = 'button';
        whisper.textContent = 'Whisper a secret';
        whisper.onclick = () => weathercock(ctx, opener, map, draft.family, step === 'bridge' ? expand(draft.door) : undefined);
        sheet.append(whisper);
      }
    }
    if (map) sheet.append(readings(doc, map));
    const title = proven ? 'The dispute is settled' : failed ? 'Maskwell stops the survey' : 'Maskwell’s survey';
    ctx.open(title, sheet, opener, undefined, true);
  }

  function submit(opener: HTMLElement, bridge31?: FenceAction['bridge31']) {
    if (failed || proven) return;
    const proposal: FenceAction = {
      type: step === 'fences' ? 'inspect-plan' : 'submit-plan', fences: draft.fences, unused: claims(draft.unused),
      cottage: { family: draft.family, address: expand(draft.door), directedBroadcast: expand(draft.bell) },
      bridge31: bridge31 ?? null,
    };
    const result = step === 'quilt' || step === 'cottage' ? checkFenceStep(step, proposal, attempt, allocation)
      : visit && step === 'bridge' ? visit.grade(proposal, attempt) : evaluateFences(proposal, attempt, allocation);
    if (!result) {
      ctx.close();
      ctx.say('No survey was filed. Check your current room and reopen the Valley before trying again.');
      return;
    }
    if (result.outcome === 'authoring-error') { ctx.error(() => edit(opener)); return; }
    const issue = result.events.find(event => event.type === 'submission.rejected');
    const cottage = result.events.find(event => event.type === 'cottage.shown');
    layout = result.events.find(event => event.type === 'layout.shown');
    if (issue) {
      const fence = families.find(name => issue.field === 'fences.' + name);
      if (fence) draft.selected = fence;
      failed = true;
      caption = refusal(issue);
      if (visit && issue.reason === 'directed-broadcast' && cottage) {
        caption += ' ' + chorus(cottage.family, cottage.directedBroadcast);
      }
      refresh();
      record('failed', caption);
      inspect(opener);
      return;
    }
    const trialPair = result.events.find(event => event.type === 'bridge31.shown');
    if (result.residual.proof === 'spec007:O02' && trialPair && cottage) {
      proven = true;
      caption = `O02 complete. The ${cottage.family} open the door at ${cottage.address}. Their call goes to ${cottage.directedBroadcast}. `
        + `The /31 trial takes both ${trialPair.endpoints.join(' and ')} with no directed broadcast. The bridge opens!`;
      refresh();
      record('proof', caption, result.residual);
      inspect(opener);
      return;
    }
    if (step === 'fences') {
      step = 'quilt';
      caption = 'The four fences click into place. The bridge crew claims ' + layout!.rows.Bridge.prefix + '.';
    } else if (step === 'quilt') {
      step = 'cottage';
      caption = layout!.unused.length ? 'The quilt covers exactly ' + layout!.unused.join(', ') + '.'
        : 'The quilt folds itself away. No spare addresses remain.';
    } else if (cottage) {
      step = 'bridge';
      caption = `The ${cottage.family} answer at ${cottage.address}. The whole farm hears ${cottage.directedBroadcast}.`;
    }
    ctx.close();
    refresh();
    record('observed', caption + ' ' + cue() + '.');
    targets.get(step)!.focus();
  }

  function edit(opener: HTMLElement) {
    if (proven || failed) { inspect(opener); return; }
    const apply = () => submit(opener);
    switch (step) {
      case 'fences': {
        const sheet = fenceDesk(doc, draft, apply);
        sheet.addEventListener('click', pegs);
        sheet.addEventListener('change', pegs);
        ctx.open('The folding fence', sheet, opener, undefined, true);
        break;
      }
      case 'quilt': ctx.open('The fallow quilt', quiltDesk(doc, draft, layout!, apply), opener, undefined, true); break;
      case 'cottage': ctx.open('The cottage weathercock', cottageDesk(doc, draft, layout!, apply), opener, undefined, true); break;
      case 'bridge': {
        const { panel, west, east } = bridgeDesk(doc, draft, layout!, () => submit(opener, {
          prefix: west + '/31', endpoints: draft.ends === 'both' ? [west, east] : [draft.ends === 'west' ? west : east],
          directedBroadcast: draft.broadcast === 'none' ? null : draft.broadcast === 'west' ? west : east,
        }));
        ctx.open('The footbridge', panel.element, opener, () => panel.dispose(), true);
      }
    }
  }
  function stand(at: keyof typeof guide, line: string) {
    scene.dataset['at'] = at;
    text?.visit(at, 'walk');
    ctx.say(line);
  }
  const maskwell = ctx.target('Maskwell', (verb, opener) => {
    if (verb === 'walk') stand('maskwell', 'The armadillo unrolls his measuring tape just in time for you to step over it.');
    else if (verb === 'use') edit(opener);
    else if (verb === 'look') inspect(opener);
    else ctx.say(proven ? '“Four families, two dry boots and one very relieved armadillo. Look at my survey any time.”'
      : '“The Badgers need 100 homes, the Herons 50, the Voles 25 and the Wrens 10. Save two places for the bridge! ' + cue() + '.”');
  });
  maskwell.dataset['place'] = 'maskwell';
  scene.append(backdrop, sign, maskwell);
  for (const id of order) {
    const target = ctx.target(names[id], (verb, opener) => {
      if (verb === 'walk') stand(id, walk[id]);
      else if (verb === 'talk' && visit && id === 'cottage') {
        if (layout) weathercock(ctx, opener, layout, draft.family, step === 'bridge' ? expand(draft.door) : undefined);
        else ctx.say('“I can keep a secret,” says the rooster. “Raise the fences, then talk to me again.”');
      } else if (verb === 'talk') ctx.say(talk[id]);
      else if (verb === 'look') {
        if (id === 'fences' || proven || failed) inspect(opener);
        else ctx.say(look[id]);
      } else if (proven || failed) inspect(opener);
      else if (id === step) edit(opener);
      else if (order.indexOf(id) < order.indexOf(step)) inspect(opener, id);
      else ctx.say('Maskwell taps the survey. “' + cue() + ' first.”');
    });
    target.dataset['place'] = id;
    targets.set(id, target);
    scene.append(target);
  }
  // Larger pointer surfaces invoke the same controls the keyboard and Scene menu use.
  backdrop.onclick = event => {
    if (!(event.target instanceof Element)) return;
    const place = event.target.closest('[data-art]')?.getAttribute('data-art');
    const target = place === 'maskwell' ? maskwell : targets.get(place as Step);
    target?.focus({ preventScroll: true });
    target?.click();
  };
  stage.append(scene);
  if (visit) {
    text = roomView('W02', backdrop, { maskwell, fences: targets.get('fences')!, quilt: targets.get('quilt')!,
      cottage: targets.get('cottage')!, bridge: targets.get('bridge')! }, guide);
  }
  refresh();
  ctx.say(previous ? 'The farms are settled. Look at Maskwell’s survey, or talk to the rooster about a secret.'
    : doc.defaultView?.matchMedia('(max-width: 500px)').matches
    ? 'Maskwell cries, “Two farms, one plot!”'
    : 'Maskwell points at a nest in a burrow. “The Herons and Badgers claimed the same land! Help me move a fence.”');
  return () => { visit?.dispose(); quests?.dispose(); text?.dispose(); };
}
