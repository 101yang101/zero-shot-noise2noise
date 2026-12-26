"""Verify the released data and recompute the page summaries with Python alone."""
from collections import Counter, defaultdict
import csv
import json
import math
from pathlib import Path
from statistics import mean, stdev

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
PUBLISHED = {"g10":33.69,"g25":29.07,"g50":24.81,"p50":29.45,"p25":27.52,"p10":24.92}
FIELDS = ["input_psnr","output_psnr","input_ssim","output_ssim","raw_input_psnr","pair_corr"]
STEPS = [1,2,5,10,20,30,50,75,100,150,200,300,400,500,750,
         1000,1250,1500,1750,2000,2250,2500,2750,3000]


def read(name):
    with open(DATA / name, newline="", encoding="utf8") as f:
        return list(csv.DictReader(f))


def compare(a, b, tol=1e-7):
    assert abs(float(a)-float(b)) <= tol, (a, b)


def main():
    if not __debug__:
        raise SystemExit("Run with assertions enabled.")
    table = read("scores.csv")
    scores = {r['run_id']:r for r in table}
    assert len(table) == len(scores) == 282
    traces = defaultdict(list)
    for row in read("trajectories.csv"):
        traces[row['run_id']].append(row)
    assert set(traces) == set(scores)
    assert Counter(r['group'] for r in table) == {'kodak':168,'probe':108,'gallery':6}
    for k,r in scores.items():
        curve = traces[k]
        assert [int(t['step']) for t in curve] == [s for s in STEPS if s <= int(r['steps'])]
        compare(r['output_psnr'], curve[-1]['psnr'])
        assert all(math.isfinite(float(r[field])) for field in FIELDS)
        assert len(bytes.fromhex(r['rgb_sha256'])) == 32
        assert -1 <= float(r['pair_corr']) <= 1
        assert int(r['noise_seed'])+1 == int(r['init_seed'])
        for t in curve:
            a,b = float(t['pair_loss']),float(t['consistency_loss'])
            assert a >= 0 and b >= 0 and math.isfinite(a+b+float(t['psnr']))
            if r['consistency']=='0':
                assert b==0
    raw = (DATA/'study.js').read_text('utf8').split('window.STUDY = ',1)[1]
    web = json.loads(raw.strip().removesuffix(';'))
    assert web['prints']==json.loads((DATA/'prints.json').read_text('utf8'))
    checked = set()

    def verify(run):
        key = run['id']
        assert key not in checked
        checked.add(key)
        r = scores[key]
        for field in FIELDS:
            compare(run[field],r[field])
        assert run['seed']==int(r['noise_seed']) and run['step']==int(r['steps'])
        if 'trace' in run:
            for timing,entry in zip(run['trace'],traces[key],strict=True):
                for n,field in zip(timing,('step','psnr','pair_loss','consistency_loss'),strict=True):
                    compare(n,entry[field],1e-6)
        return r

    def average(rows, field='output_psnr'):
        return mean(float(r[field]) for r in rows)

    print('Number of fits by device', Counter(r['device'] for r in table))
    print('Kodak24, one seed per image. All PSNR values are in dB.')
    print('Case      input   paper    here     gap    SSIM')
    diffs = []
    kodak = web['kodak']
    assert set(kodak)==set(PUBLISHED)|{'abl'}
    for case,images in kodak.items():
        assert set(images)=={f'kodim{i:02}' for i in range(1,25)}
        rows = []
        for name,run in images.items():
            r = verify(run)
            assert r['image']==name and r['group']=='kodak'
            assert r['width']==r['height']=='256' and r['steps']=='3000'
            assert r['patch']=='0' and r['consistency']==str(int(case!='abl'))
            assert r['noise'][0]+r['level']==('g25' if case=='abl' else case)
            rows.append(r)
        if case in PUBLISHED:
            paper = PUBLISHED[case]
            here = average(rows)
            diffs.append(abs(here-paper))
            print(f"{case:6}  {average(rows,'input_psnr'):7.3f} {paper:7.2f} {here:7.3f} "
                  f"{here-paper:+7.3f} {average(rows,'output_ssim'):7.4f}")
    print(f'Mean absolute gap {mean(diffs):.4f}')
    changes = {}
    for name in kodak['abl']:
        a,b = [scores[kodak[m][name]['id']] for m in ['g25','abl']]
        for f in ['noise_seed','init_seed','rgb_sha256','input_psnr','input_ssim','pair_corr','device']:
            assert a[f] == b[f], (name,f)
        changes[name] = float(a['output_psnr'])-float(b['output_psnr'])
    vals = changes.values()
    print(f"Pair only {average(kodak['abl'].values()):.4f}, full minus pair {mean(vals):+.4f} "
          f"(SD {stdev(vals):.4f}), positive on {sum(x>0 for x in vals)} of 24")
    print('Smallest and largest effects', min(changes.items(),key=lambda x:x[1]),
          max(changes.items(),key=lambda x:x[1]))

    for name,run in web['gallery'].items():
        r = verify(run)
        assert r['image']==name and r['patch']=='128' and r['steps']=='3000'
        assert r['height']=='624' and r['width']=='1120'
        assert (ROOT/'experiments'/'weights'/(run['id']+'.npz')).is_file()
        print(f"{name:8} {run['input_psnr']:.3f} to {run['output_psnr']:.3f}")
    assert set(web['probe']) == set(web['gallery']) == {p['id'] for p in web['prints']}
    print('Noise grid        corr   raw input   input  output   SD    SSIM')
    for i in range(6):
        per_image, data = [], []
        for name,grid in web['probe'].items():
            assert len(grid)==6 and len(grid[i])==3
            for j,run in enumerate(grid[i]):
                r = verify(run)
                assert r['image']==name and r['width']==r['height']=='128'
                assert r['steps']=='1500' and r['patch']=='0'
                assert int(r['repeat'])==j and run['seed']==grid[0][j]['seed']
                assert r['rgb_sha256']==scores[grid[0][j]['id']]['rgb_sha256']
                assert float(r['rho'])==min(i,4)/4 and int(r['shift'])==(i==5)
                if j==0:
                    assert (ROOT/'experiments'/'weights'/(run['id']+'.npz')).is_file()
                if i==5:
                    compare(run['raw_input_psnr'],grid[4][j]['raw_input_psnr'],2e-6)
                data.append(run)
            per_image.append(average(grid[i]))
        tag = '100%, shifted' if i==5 else f'{i*25}%'
        print(f"{tag:15} {average(data,'pair_corr'):6.3f} {average(data,'raw_input_psnr'):10.4f} "
              f"{average(data,'input_psnr'):7.3f} {mean(per_image):7.3f} "
              f"{stdev(per_image):5.3f} {average(data,'output_ssim'):7.4f}")
    assert set(scores) == checked
    print(len(checked),'fits;',sum(map(len,traces.values())),'checkpoints;',
          sum(int(r['steps']) for r in table),'optimizer updates checked.')


if __name__=='__main__':
    main()
