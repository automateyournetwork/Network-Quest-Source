// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { verdictReports, verdictTitles, type Verdict, type VerdictOption, type VerdictTrial } from '../../state/wilderness/verdict.ts';
import { containWindowTab, preventHeldActivation } from '../../ui/accessibility.ts';
import { onExplicitActivation, separateConfirmation } from '../../ui/wilderness/activation.ts';
import { expandAddresses } from './crystal-prompt.ts';
import { fold } from './crystal-records.ts';
import type { GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph } from './hall-reader.ts';
import { harborSettings, type HarborPlan } from './harbor-log.ts';
import { incident, instructions, neighbors, routes, routing, traceroutes, translation } from './harbor-readings.ts';

type Prediction = ''|'P'|'X'|'L';
type Answer = ''|keyof typeof verdictReports;
const blankReport=():Record<'risk'|'finding'|'retest',Answer>=>({risk:'',finding:'',retest:''});

function pick<T extends string>(parent:HTMLElement, name:string, title:string, items:Record<T,string>, value:T,
  update:(value:T)=>void) {
  const doc=parent.ownerDocument, field=doc.createElement('label'), select=doc.createElement('select');
  field.textContent=title;
  select.name=name;
  for (const id of Object.keys(items) as T[]) select.add(new Option(items[id],id));
  select.value=value;
  select.onchange=()=>{
    if (select.isConnected && Object.hasOwn(items,select.value)) update(select.value as T);
  };
  field.append(select);
  parent.append(field);
  return select;
}

// A new native modal keeps the current readings and the review opener in
// place. Only accept a pointer gesture started on this specific new button.
// Native keyboard and assistive activations have detail zero.
function warn(desk:Verdict, option:VerdictOption, opener:HTMLButtonElement, trigger:MouseEvent,
  finish:(result:ReturnType<Verdict['confirm']> | null)=>void) {
  const warning=desk.review(option);
  if (!warning) { finish(null); return; }
  const doc=opener.ownerDocument, modal=doc.createElement('dialog'), title=doc.createElement('h2');
  title.textContent=warning.title;
  modal.className='nq-harbor-warning';
  modal.setAttribute('aria-label',warning.title);
  const leave=()=>{
    modal.close();
    modal.remove();
  };
  const cancel=()=>{
    if (!modal.open) return;
    desk.cancel(warning);
    leave();
    opener.focus();
  };
  const back=hallButton(doc,warning.back,cancel);
  back.autofocus=true;
  back.setAttribute('aria-keyshortcuts','Escape');
  const confirm=doc.createElement('button');
  confirm.type='button';
  confirm.textContent=warning.confirm;
  onExplicitActivation(confirm, detail => {
    if (!modal.open || !modal.isConnected || !opener.isConnected) return;
    const result=desk.confirm(warning,{detail,repeat:false});
    leave();
    finish(result);
  });
  modal.onkeydown=event=>{
    event.stopPropagation();
    preventHeldActivation(event);
    if (event.key==='Escape') { event.preventDefault(); cancel(); }
    else containWindowTab(event,modal);
  };
  modal.oncancel=event=>{event.preventDefault(); cancel();};
  const head=doc.createElement('header');
  head.append(title,back);
  modal.append(head,paragraph(doc,warning.text),confirm);
  opener.parentElement!.append(modal);
  modal.showModal();
  back.focus();
  separateConfirmation(confirm, trigger);
  return cancel;
}

export function harborHearing(ctx:GateContext,desk:Verdict,refresh:()=>void,closed:(opener:HTMLElement,visible:boolean)=>void,priorAttempt:number) {
  const {doc}=ctx, docket=desk.docket()!;
  const draft:HarborPlan={accord:docket.accord??'Link-State',policy:'observe',route:'dynamic',summary:'withdrawn',
    families:'ipv4',observers:'full',style:'echo',configuration:'clear'};
  const p=(text:string)=>paragraph(doc,text);
  let prediction:Prediction='', sent:Prediction='', report=blankReport(), filed=false;
  let page:HTMLElement|undefined, cancelWarning:(()=>void)|undefined;
  let previous:VerdictTrial[]=[];
  // Only keep the player's own inputs. After an unrelated X7 filing
  // a fresh desk must reconstruct every test, including superseded trials.
  const plans:(ReturnType<typeof harborSettings>|null)[]=[];
  function refused() {
    ctx.close();
    ctx.say(desk.cityUpdateNeeded
      ? 'Your Iron City decision is recorded. Open Game, then Expedition register and Update account save before signing the verdict.'
      : 'No verdict recorded here. Check your visit and access, then return to the hearing.');
  }
  function mount(opener:HTMLElement,contents:HTMLElement) {
    expandAddresses(doc,contents);
    ctx.open('Last Router',contents,opener,()=>{
      cancelWarning?.();
      cancelWarning=undefined;
      page=undefined;
    });
    page=contents;
  }
  function active(contents:HTMLElement) {
    if(page!==contents || !page.isConnected) return false;
    if(!desk.docket()) { refused(); return false; }
    return true;
  }
  // Closing the reader never resends a choice. Reopen the same status
  // after a lost reply, with a retry bound to the original operation.
  function receipt(opener:HTMLElement) {
    const pane=doc.createElement('div');
    pane.className='nq-gate-reader nq-harbor-reader';
    const message=desk.status==='sending' ? 'Waiting for your account. Your save stays unchanged.'
      : desk.status==='unconfirmed' ? 'Signature unconfirmed. Retry the same operation to check the result.'
      : desk.status==='too-large' ? 'The report exceeds the transfer limit. Check the account save and its history.'
      : 'Check the latest decisions on your account before trying again. No new verdict was installed here.';
    const line=p(message);
    line.setAttribute('role','status');
    pane.append(line);
    if(desk.status==='unconfirmed') {
      const retry=doc.createElement('button');
      retry.type='button';
      retry.textContent='Retry the same signature';
      onExplicitActivation(retry,()=>{
        if(page===pane && desk.status==='unconfirmed') void submitted(opener,desk.retry());
      });
      pane.append(retry);
    }
    mount(opener,pane);
  }
  async function submitted(opener:HTMLElement, result:ReturnType<Verdict['confirm']>|null) {
    if(!result) { refused(); return; }
    const reviewed=desk;
    if(desk.status==='sending') receipt(opener);
    const outcome=await result;
    if(desk!==reviewed || !opener.isConnected) return;
    if(outcome==='signed') closed(opener,!!page?.isConnected);
    else if(page?.isConnected) {
      if(desk.backed) receipt(opener);
      else refused();
    }
  }
  function prepare(opener:HTMLElement) {
    const pane=doc.createElement('div'), grid=doc.createElement('div');
    pane.className='nq-gate-reader nq-harbor-reader';
    grid.className='nq-harbor-fields';
    const change=<K extends keyof HarborPlan>(key:K,value:HarborPlan[K])=>{
      if (!active(pane)) return;
      if(desk.trial) {
        previous.push(desk.trial);
        desk.reset();
        plans.push(null);
        restore?.remove();
        refresh();
      }
      draft[key]=value;
      validProfiles();
    };
    const field=<K extends keyof HarborPlan>(key:K,title:string,items:Record<HarborPlan[K],string>)=>
      pick(grid,key,title,items,draft[key],choice=>change(key,choice));
    if(!docket.accord) field('accord','Unsigned practice',{'Link-State':'Link-State',DUAL:'DUAL'});
    field('policy','Border at G · leaked /25',{observe:'Observe only',reject:'Reject the leak'});
    field('summary','Return at L · 192.0.2.0/24',{withdrawn:'Withdrawn',restored:'Restore + Null0',noDiscard:'Restore alone'});
    field('route','Route to H · backup AD',{
      dynamic:'Dynamic · iBGP',s24:'/24 · AD 10',s25:'/25 · AD 10',s32:'/32 · AD 10',lostTie:'/25 · AD 25',
      noTrack:'/24 · no track',noBackup:'/24 · no backup',noFloat:'/24 · AD 1',
    });
    field('families','Journeys',{ipv4:'IPv4',both:'Both + W23',native:'Both native'});
    field('observers','Reply witnesses',{full:'M + L, R, G',source:'M only'});
    field('style','Traceroute probes',{echo:'Echo',udp:'UDP'});
    const configuration=field('configuration','Extra conditions',{clear:'None',filtered:'Filter errors',limited:'Limit errors',drop:'Deny UDP'});
    const profile=p('');
    function validProfiles() {
      draft.configuration=harborSettings(draft).controls.configuration;
      for(const opt of configuration.options) opt.disabled=opt.value==='limited' ? draft.families==='ipv4'||draft.style!=='echo'
        : opt.value!=='clear' && draft.style!=='udp';
      configuration.value=draft.configuration;
      profile.textContent=(draft.style==='udp'?'UDP can test a filtered IPv4 error or a denied IPv4 flow.'
        :'With both families, Echo can test an IPv6 error limit.')+
        ' Both + W23 adds the separate translation check to the dynamic remedy.';
    }
    validProfiles();
    const forecast=pick<Prediction>(grid,'prediction','Predict Gary’s next hop for .7',{'':'Choose a hop',P:'P · leak',X:'X · failed link',L:'L · last router'},
      prediction,value=>{prediction=value;});
    const send=hallButton(doc,'Send the letter',()=>{
      if(!active(pane)) return;
      if(!prediction) {
        prompt.textContent='Choose the hop you expect G to use. You can compare any prediction and retry.';
        forecast.focus();
        return;
      }
      if(desk.trial) previous.push(desk.trial);
      const {plan,controls}=harborSettings(draft);
      const trial=desk.rehearse(plan,controls);
      if(!trial) { refused(); return; }
      plans.push({plan,controls});
      sent=prediction;
      report=blankReport();
      filed=false;
      refresh();
      results(opener);
    });
    const restore=desk.trial && hallButton(doc,'Return to readings',()=>{if(active(pane)) results(opener);});
    const prompt=p('');
    prompt.setAttribute('role','status');
    pane.append(p(incident),p((docket.accord?'Signed '+docket.accord+' Accord.':'Practice only. Sign at W09.')+
      ' Use the current faults to gather evidence, or change them before sending. A trial never signs.'),instructions(doc),
      fold(doc,'Route clues · before the storm',
        p('The real iBGP route is 198.51.100.0/24. The leak from P is 198.51.100.0/25 at administrative distance (AD) 20. G compares AD within one prefix, then uses the longest installed match for 198.51.100.7.'),
        p('Dynamic routing follows your backbone from X to L. Static routes start at AD 1 via X. Tracking withdraws the primary after a failed probe. A floating backup via L needs a higher AD than the primary. The no-track setup has a backup at 10.'),
        p('R advertises the restored summary to L. More specific routes bring the reply home. Null0 catches unused addresses in the summary.')),
      grid,prompt,send,...restore?[restore]:[],profile);
    mount(opener,pane);
  }
  function results(opener:HTMLElement,message='') {
    const trial=desk.trial!, {route,filtered}=trial.incident;
    const pane=doc.createElement('div');
    pane.className='nq-gate-reader nq-harbor-reader';
    const heading=doc.createElement('h3');
    heading.textContent='W24 · Atlas VRF · '+trial.incident.accord+' · Attempt '+(priorAttempt+desk.stale.length+1);
    pane.append(heading,p('Prediction '+sent+' · G chose '+route.prefix+' via '+route.via+'. '+
      (sent===route.via?'Your prediction matched.':'Compare Gary’s tables, then try another plan.')+
      (filtered?' The border rejected the leak.':' The leak remains unfiltered.')),
      routes(doc,trial),p(trial.retest || 'Read the evidence, then review a verdict or change the plan.'),
      hallButton(doc,'Change the plan',()=>{if(active(pane)) prepare(opener);}));
    if(!trial.complete) pane.append(fold(doc,'Hearing docket',...docket.text.split('\n').map(p)));
    if(trial.report && !filed) {
      const form=doc.createElement('div');
      form.className='nq-harbor-fields';
      const choice=(key:keyof typeof report,title:string,leak:string,gap:string)=>
        pick<Answer>(form,key,title,{'':'Choose',leak,gap},report[key],v=>{report[key]=v;});
      choice('risk','What is unsafe?','Forwarding','Return unverified');
      choice('finding','What did you find?','Leak via P','Missing summary');
      choice('retest','Retest both ways after…','Filtering leak','Restoring route');
      pane.append(p('You may withhold certification. Prepare a report for Atlas from this trial only.'),form,
        hallButton(doc,'Prepare report for Atlas',()=>{
          if(!active(pane)) return;
          const {risk,finding,retest}=report;
          filed=!!risk && risk===finding && risk===retest && desk.report(verdictReports[risk]);
          results(opener,filed?'Atlas has a draft. Signing will file it.':'Check the report. Match the risk, cause and retest to this observation.');
        }));
    }
    if(message) {
      const notice=p(message);
      notice.setAttribute('role','status');
      pane.prepend(notice);
    }
    for(const option of trial.eligible) {
      const review=doc.createElement('button');
      review.type='button';
      review.textContent='Review '+verdictTitles[option];
      review.onclick=event=>{
        if(!active(pane)) return;
        cancelWarning=warn(desk,option,review,event,result=>{
          if(page===pane) void submitted(opener,result);
        });
      };
      review.setAttribute('aria-haspopup','dialog');
      pane.append(review);
    }
    pane.append(routing(doc,trial),...traceroutes(doc,trial),...neighbors(doc,trial),...translation(doc,trial),instructions(doc));
    desk.stale.forEach((row,index)=>{
      const old=previous[index]!;
      pane.append(fold(doc,'Attempt '+row.attempt+' · stale · '+row.reason+' · revision '+row.configurationRevision,
        routes(doc,old),routing(doc,old),...traceroutes(doc,old),...neighbors(doc,old),...translation(doc,old)));
    });
    mount(opener,pane);
  }
  return {
    open(opener:HTMLElement) {
      if(desk.backed && desk.status!=='idle') receipt(opener);
      else if(desk.trial) results(opener);
      else prepare(opener);
    },
    current() { return !!page?.isConnected; },
    refreshAfterQuestion(next:Verdict) {
      if(page?.isConnected || cancelWarning || !next.docket() || next.docket()?.verdict) return false;
      const old:VerdictTrial[]=[];
      for(const step of plans) {
        if(next.trial) old.push(next.trial);
        if(!step) next.reset();
        else if(!next.rehearse(step.plan,step.controls)) return false;
      }
      if(filed && next.trial && (!report.risk || !next.report(verdictReports[report.risk]))) return false;
      previous=old;
      desk=next;
      return true;
    },
    dispose() { if(page?.isConnected) ctx.close(); previous=[]; },
  };
}
