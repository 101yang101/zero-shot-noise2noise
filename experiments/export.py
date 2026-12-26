"""Build the browser data tables, lossless comparison images and metric files.

The page works as local files too. Numeric data use a regular script tag instead
of fetch, so no server or third-party assets are needed to inspect the study.
"""
from __future__ import annotations
from base64 import b64encode
import argparse
import csv
import json
import shutil
from pathlib import Path
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DATA, MEDIA = ROOT / 'data', ROOT / 'media'
PRINTS = json.loads((DATA/'prints.json').read_text(encoding='utf8'))
NAMES = [item['id'] for item in PRINTS]
METRICS = ['input_psnr','output_psnr','input_ssim','output_ssim','raw_input_psnr','pair_corr']


def save_lossless(pic, dest):
    if not dest.exists():
        pic.save(dest, format='WEBP', method=4, lossless=True, exact=True)
    restored = Image.open(dest).convert("RGB")
    if restored.tobytes()!=pic.convert('RGB').tobytes():
        pic.save(dest, format='WEBP', method=4, lossless=True, exact=True)
        assert Image.open(dest).convert('RGB').tobytes()==pic.convert('RGB').tobytes()


def error_map(reference, image):
    """Show the mean absolute difference of the eight-bit RGB images in Fig. 5."""
    # Fixed, increasing luminance from zero to 0.20. Larger errors saturate.
    colors = np.array([[16, 26, 48], [73, 48, 104], [150, 60, 90],
                       [224, 116, 63], [255, 231, 143]])
    err = np.abs(np.asarray(reference, dtype=np.float64) -
                 np.asarray(image, dtype=np.float64)).mean(axis=2) / 255.
    levels = np.linspace(0., .2, len(colors))
    display = np.stack([np.interp(err, levels, c) for c in colors.T], axis=2)
    return Image.fromarray(np.rint(display).astype('uint8')), round(float(err.mean()), 8)


def crop64(im, center, size):
    x,y=center
    offset=size//2
    return im.crop((x-offset,y-offset,x+offset,y+offset))


def pack(im):
    return b64encode(im.convert('RGB').tobytes()).decode('ascii')


def numbers(record):
    s=record['setting']
    return {**{m:round(record[m],8) for m in METRICS}, 'step':s['steps'],
            'id':record['key'], 'seed':s['base']}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('runs',type=Path)
    parser.add_argument('--preview',action='store_true',help='Allow incomplete local study')
    args=parser.parse_args()
    study = dict(prints=PRINTS, gallery={}, probe={s:[[] for _ in range(6)] for s in NAMES}, kodak={})
    shots, demo = {}, {}
    weights = ROOT / 'experiments' / 'weights'
    weights.mkdir(exist_ok=True)
    for folder in ['thumbs','gallery','probe','training']:
        (MEDIA/folder).mkdir(exist_ok=True, parents=True)
    for item in PRINTS:
        name=item['id']
        im=Image.open(MEDIA/'plates'/f'{name}.png').convert('RGB')
        im.resize((208,116),Image.Resampling.LANCZOS).save(MEDIA/'thumbs'/f'{name}.webp',quality=86,method=6)
        ref = Image.open(MEDIA/'details'/f'{name}.png')
        demo[name] = pack(crop64(ref,(64,64),96))
        if name=='wave':
            shots['reference']=pack(crop64(im,item['detail_center'],32))

    files=sorted(args.runs.glob('*/metrics.json'))
    rows, traces=[], []
    for path in files:
        m=json.loads(path.read_text('utf-8'))
        s=m['setting']
        g,name=s['group'],s['image']
        assert m['key']==path.parent.name
        assert m['trace'][-1]['step']==s['steps']
        assert abs(m['trace'][-1]['psnr']-m['output_psnr'])<1e-8
        d=numbers(m)
        family='poisson' if g=='poisson' else 'gaussian'
        rows.append(dict(run_id=m['key'],group='kodak' if g=='poisson' else g, image=name,
                noise=family,level=s['sigma'],rho=s['rho'],shift=s['shift'],repeat=s['repeat'],
                consistency=int(s['consistency']),steps=s['steps'],patch=s['patch'] or 0,
                height=m['size'][0],width=m['size'][1],noise_seed=m['noise_seed'],init_seed=m['init_seed'],
                device=m.get('device','cpu'),
                **{f:round(m[f],10) for f in METRICS},rgb_sha256=m['rgb_sha256']))
        for tr in m['trace']:
            traces.append(dict(run_id=m['key'],step=tr['step'],psnr=round(tr['psnr'],9),
                               pair_loss=round(tr['pair'],12),consistency_loss=round(tr['scale'],12)))
        if g=='gallery' or (g=='kodak' and s['sigma']==25) or (g=='probe' and s['repeat']==0):
            d['trace']=[[tr['step'],round(tr['psnr'],6),round(tr['pair'],10),round(tr['scale'],10)]
                        for tr in m['trace']]
        if g in ('kodak','poisson'):
            condition=family[0]+str(s['sigma']) if s['consistency'] else 'abl'
            study['kodak'].setdefault(condition, {})[name]=d
            continue
        elif g=='gallery':
            study['gallery'][name]=d
            stem='gallery/'+name
        elif g=='probe':
            condition=5 if s['shift'] else round(4*s['rho'])
            study['probe'][name][condition].append(d)
            stem=f'probe/{name}-{condition}'
        if s['repeat']!=0: continue
        shutil.copyfile(path.parent/'weights.npz', weights/(m['key']+'.npz'))
        for end, code in [('input','in'), ('output','out')]:
            im=Image.open(path.parent/(end+'.png')).convert('RGB')
            save_lossless(im,MEDIA/(stem+'-'+code+'.webp'))
            if g=='probe':
                ref = Image.open(MEDIA/'details'/(name+'.png')).convert('RGB')
                field, score = error_map(ref, im)
                save_lossless(field,MEDIA/(stem+'-'+code+'-error.webp'))
                d[code+'_mae_8bit'] = score
            if g=='gallery' and name=='wave' and code=='in':
                shots['noisy']=pack(crop64(im, PRINTS[0]['detail_center'],32))
        if (g=='gallery' and name=='wave') or (g=='probe' and name=='wave' and condition in (0,4,5)):
            # Exact checkpoints for the film and viewer, placed in a single lossless atlas.
            size=192 if g=='gallery' else 128
            sheet=Image.new('RGB',(size*6,size*((len(m['trace'])+5)//6)),(255,255,255))
            for index,t in enumerate(m['trace']):
                frame=Image.open(path.parent/("step-%04d.png"%t['step'])).convert('RGB')
                sheet.paste(frame,(size*(index%6),size*(index//6)))
            key='gallery' if g=='gallery' else f'probe-{condition}'
            save_lossless(sheet, MEDIA/'training'/f'{key}.webp')
    if not args.preview:
        assert set(study['gallery'])==set(NAMES)
        assert all(len(r)==3 for series in study['probe'].values() for r in series)
        assert set(study['kodak']) == {'g10','g25','g50','p50','p25','p10','abl'}
        assert all(len(cases)==24 for cases in study['kodak'].values())
        assert len(rows)==282
    for filename, data in [('scores',rows),('trajectories', traces)]:
        if not data: continue
        with (DATA/(filename+'.csv')).open('w',newline='',encoding='utf-8') as dest:
            writer=csv.DictWriter(dest, fieldnames=list(data[0]),lineterminator='\n')
            writer.writeheader()
            writer.writerows(data)
    for name, key, data in [('study','STUDY',study),('patches','PATCHES',dict(sample=demo, crop=shots))]:
        data_text=json.dumps(data,separators=(',',':'),ensure_ascii=False,allow_nan=False)
        (DATA/f'{name}.js').write_text('// Generated by experiments/export.py\n'
                                 +f'window.{key} = '+data_text+';\n',encoding='utf-8')
    print(len(rows),'runs,',len(traces),'measured checkpoints')


if __name__=='__main__':
    main()
