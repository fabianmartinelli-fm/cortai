"""Audit cinematic edit metadata. This is a preflight, not a visual-quality score."""
import argparse,json
from pathlib import Path

def audit(d):
    issues=[];warnings=[];duration=float(d.get('durationSec',0));c=d.get('creative',{});scenes=sorted(d.get('cinematicScenes',[]),key=lambda x:x.get('start',0));coverage=0;end=0;gaps=[]
    accent=c.get('accent',d.get('captions',{}).get('accent'))
    if not isinstance(accent,str) or len(accent)!=7 or not accent.startswith('#'):issues.append('Selected accent is missing or invalid.')
    if c.get('captionSize',d.get('captions',{}).get('fontSize',0))<68:issues.append('Caption size below cinematic starting minimum (68 px at 1080 width).')
    zone=c.get('safeZone')
    if zone:
        if not (90<=zone.get('left',0)<zone.get('right',1080)<=880 and 269<=zone.get('top',0)<zone.get('bottom',1920)<=1248):issues.append('Reels safe-zone contract exceeds reserved UI margins at 1080x1920.')
        if zone.get('captionBottom',1920)>zone.get('bottom',0):issues.append('Captions extend below safe-zone contract.')
        if c.get('captionShadow')!='none':issues.append('Caption shadow must be explicitly disabled, including active words.')
    else:warnings.append('No Reels safe-zone contract recorded; verify placement before publishing.')
    kinds=set()
    for i,s in enumerate(scenes):
        a=float(s.get('start',-1));b=float(s.get('end',-1));k=s.get('kind');kinds.add(k)
        if not (0<=a<b<=duration+.04):issues.append(f'Scene {i}: invalid time window.');continue
        if a<end-.04:issues.append(f'Scene {i}: overlapping full-frame scenes.')
        gaps.append(max(0,a-end));coverage+=max(0,b-max(a,end));end=max(end,b)
        if b-a>8 and not s.get('motion',{}).get('internalEvents'):warnings.append(f'Scene {i}: >8 s without documented internal change.')
    gaps.append(max(0,duration-end));ratio=coverage/duration if duration else 0
    if not scenes:issues.append('No explanatory scenes configured.')
    if len(kinds)<4:warnings.append('Fewer than four scene forms; review variety.')
    if ratio<.45 or ratio>.75:warnings.append('Visual-support coverage outside 45–75% guide; document editorial reason.')
    if max(gaps,default=0)>8:warnings.append('Talking-head stretch exceeds 8 s; review intentionally.')
    return dict(errors=issues,warnings=warnings,metrics=dict(sceneCount=len(scenes),visualForms=len(kinds),supportSeconds=round(coverage,2),supportRatio=round(ratio,3),longestHostSeconds=round(max(gaps,default=0),2)),scope='Metadata preflight only. Inspect phone-size stills and motion/audio playback separately.')
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('edit_data',type=Path);ap.add_argument('--out',type=Path);args=ap.parse_args();r=audit(json.loads(args.edit_data.read_text()));body=json.dumps(r,ensure_ascii=False,indent=2)
    if args.out:args.out.write_text(body)
    print(body);raise SystemExit(bool(r['errors']))
