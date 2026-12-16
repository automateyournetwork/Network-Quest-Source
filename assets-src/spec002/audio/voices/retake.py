# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Local directed pickups. Keep every complete take and its own diagnostics."""
import shutil
import sys

from session import perform, readings, save, OUT, sha
from render import master, encode, RATE, np, sf, read
from reel import mix

# Keep the exact audition blends, timbre, delivery words and unaltered captions.
# Adjust pace and phrasing. For the third pass, stress the first syllable
# in rehearse and put V and LAN together while keeping the display text intact.
PASSES = {
    2: {
        'C01/arrival-slip': (.90, 'Has / as'),
        'C01/fresh-reading': (.88, 'Changed / change'),
        'C03/second-ringing': (.93, 'doors / door'),
        'C04/who-has-it': (.90, 'IPv4 / IPV for'),
        'C05/two-leads': (.91, 'wear / were'),
        'C06/no-tag': (.88, 'VLAN / V-land'),
        'C11/prove-it-again': (.94, 'Rehearse / reverse'),
        'C11/the-local-test': (.90, 'changed / change'),
        'C12/one-good-branch': (.91, 'service / serviced'),
        'C12/the-closed-postern': (.90, 'Postern / post turn'),
    },
    3: {
        'C01/fresh-reading': (.92, 'Changed / change', 'leed? Then','leed?\nThen'),
        'C05/two-leads': (.98, 'wear / were', 'tag. The', 'tag.\nThe'),
        'C06/no-tag': (.92, 'VLAN / V-land', 'Vee Lan','V-LAN'),
        'C11/prove-it-again': (.92, 'Rehearse / reverse', 'Rehearse','Re-hearse'),
        'C11/the-local-test': (.93, 'changed / change', 'jack or','jack, or'),
        'C12/one-good-branch': (.98, 'service / serviced', 'Branch. The', 'Branch.\nThe')
    },
    4: {
        'C01/fresh-reading': (.93, 'Changed / change', 'Changed the','Changed, the'),
        'C05/two-leads': (.94, 'wear / were', 'phone line,', 'phone line —'),
        'C11/the-local-test': (.94, 'changed / change', 'changed the','changed, the'),
        'C12/one-good-branch': (.95, 'service / serviced', 'service through', 'service, through')
    }
}


def pickup(number):
    from diction import MODEL, PIN, WhisperForConditionalGeneration, WhisperProcessor, torch
    path = OUT/f'pass-{number:02}'
    lines = [dict(s,speed=PASSES[number][s['name']][0],seed=s['seed']+100*number)
             for s in readings() if s['name'] in PASSES[number]]
    assert len(lines)==len(PASSES[number])
    for line in lines:
        plan=PASSES[number][line['name']]
        if len(plan)==4:
            assert plan[2] in line['delivery']
            line['delivery']=line['delivery'].replace(plan[2],plan[3])
    records=perform(path,lines)
    assert sha(MODEL/'model.safetensors') == PIN
    reader = WhisperForConditionalGeneration.from_pretrained(MODEL,local_files_only=True).eval().to('cpu')
    prep = WhisperProcessor.from_pretrained(MODEL, local_files_only=True)
    results = []
    with torch.inference_mode():
        for record in records:
            key = record['name']
            src = path/(key+'.wav')
            web = src.with_suffix('.mp3')
            samples, edits = master(src, record['pitch'])
            edits['tailPadFrames48k']=(-len(samples))%1152
            samples=np.pad(samples,((0,edits['tailPadFrames48k']),(0,0)))
            copy = src.with_suffix('.flac')
            sf.write(copy, samples, RATE, subtype='PCM_24')
            levels, rate = sf.read(copy, dtype='float32', always_2d=True)
            assert rate == RATE
            details = encode(web, levels, 80)
            segment=mix.read(web,1,rate=16000)[:,0]
            data=prep(segment,sampling_rate=16000,return_attention_mask=True,return_tensors='pt')
            ids=reader.generate(input_features=data.input_features,attention_mask=data.attention_mask,
                                do_sample=False,num_beams=3,max_new_tokens=128)
            result=prep.batch_decode(ids,skip_special_tokens=True)[0].strip()
            print('READ',key,result,flush=True)
            results.append(dict(name=key,reason=PASSES[number][key][1],masterSha256=sha(copy),
                                webSha256=details['sha256'],levels=details['levels'],machine=result))
    save(path/'diagnosis.json',results)


# Keep the natural first phrasing where pacing variants left the same
# recognition uncertainty. The review reel presents only selected takes.
SELECTED = {
    'C01/arrival-slip': 2, 'C03/second-ringing': 2,
    'C04/who-has-it': 2, 'C12/the-closed-postern': 2,
    'C06/no-tag': 3, 'C11/prove-it-again': 3,
    'C11/the-local-test': 4
}


def select():
    # Run this after the first full render, its transcription, then the pickups.
    # The first generation and every additional original stay recoverable.
    room=OUT/'takes'
    session=read(room/'generation.json')
    first=read(OUT/'company-transcription.json')
    edits=read(room/'render.json')['tracks']
    active={row['name']:row for row in session['takes']}
    assert len(active)==52 and not (room/'retakes.json').exists()
    alternatives=[]
    for n,requests in PASSES.items():
        folder=OUT/f'pass-{n:02}'
        extras=read(folder/'generation.json')
        diagnoses=read(folder/'diagnosis.json')
        assert session['castSha256']==extras['castSha256']
        assert session['files']==extras['files']
        for job,reading in zip(extras['takes'],diagnoses,strict=True):
            key=job['name']
            initial=active[key]
            assert reading['name']==key and key in requests
            assert all(job[s]==initial[s] for s in
                ['speaker','caption','assetId','captionId','pitch'])
            expected=initial['delivery']
            if len(requests[key])==4:
                expected=expected.replace(*requests[key][2:])
            assert expected==job['delivery']
            if n==2:
                label=initial['assetId']
                original=next(r for r in first['takes'] if r['id']==label)
                edit=next(r for r in edits if r['name']==key)
                assert original['sha256']==edit['export']['sha256']
                alternatives.append((1,initial,dict(name=key,reason=requests[key][1],
                    masterSha256=edit['masterSha256'],webSha256=original['sha256'],
                    levels=edit['export']['levels'],machine=original['machine'])))
            alternatives.append((n,job,reading))
    ledger=[]
    for n,job,result in alternatives:
        key=job['name']
        filename=key+'.wav'
        origin=(room if n==1 else OUT/f'pass-{n:02}')/filename
        assert sha(origin)==job['rawSha256']
        selected=SELECTED.get(key,1)==n
        path=filename if selected else 'alternates/pass-'+str(n).zfill(2)+'/'+filename
        if not selected or n!=1:
            (room/path).parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(origin,room/path)
        if selected:
            active[key]=job
        ledger.append(dict(attempt=n,selected=selected,path=path,job=job,diagnostic=result))
    for key in PASSES[2]:
        assert sum(r['selected'] for r in ledger if r['job']['name']==key)==1
        assert sha(room/(key+'.wav'))==active[key]['rawSha256']
    save(room/'retakes.json',dict(method='Unprompted machine comparison of pickups. Owner review separate.',
                                 takes=ledger))
    session['takes']=list(active.values())
    save(room/'generation.json',session)


if __name__=='__main__':
    if sys.argv[1]=='select':
        select()
    else:
        pickup(int(sys.argv[1]))
