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


def check_neighbors(scores):
    """Cross-check the spatial maps against the noise actually used for fitting."""
    raw = (DATA/'dependence.js').read_text(encoding='utf8').split('window.DEPENDENCE = ', 1)[1]
    visual = json.loads(raw.strip().removesuffix(';'))
    rows = read('dependence.csv')
    assert len(rows) == 36
    expected = {k for k,r in scores.items() if r['group']=='probe' and float(r['rho'])==1}
    assert expected == {r['run_id'] for r in rows}
    for row in rows:
        primary = scores[row['run_id']]
        for f in ['image','shift','noise_seed']:
            assert row[f] == primary[f]
        assert int(row['trial']) == int(primary['repeat']) + 1
        compare(row['center'], primary['pair_corr'])
        compare(1-float(row['cross_mse'])/float(row['target_power']), row['reduction'])
    for shift,key in enumerate(['aligned','shifted']):
        trials = [r for r in rows if int(r['shift']) == shift]
        assert len(trials) == 18
        lags = ['NW','N','NE','W','center','E','SW','S','SE']
        for lag, number in zip(lags, visual[key]['correlations'], strict=True):
            measured = mean(float(r[lag]) for r in trials)
            compare(measured,number)
            predicted = (0.5 if len(lag)==1 else 0.) if shift else float(lag=='center')
            compare(predicted,number,.02)
        reduction = mean(float(r['reduction']) for r in trials)
        compare(reduction, visual[key]['prediction'])
        compare(reduction, 2/3 if shift else -4/9, .02)
        print(f"{key}: relative reduction in noise prediction MSE {reduction:.3%}")


def check_sensitivity(scores):
    """Recompute all 300 visualized derivatives from the 36 sets of weights."""
    raw = (DATA/'sensitivity.js').read_text(encoding='utf8').split('window.SENSITIVITY = ', 1)[1]
    visual = json.loads(raw.strip().removesuffix(';'))
    rows = read("sensitivity.csv")
    expected = {k for k,r in scores.items() if r['group']=='probe' and int(r['repeat'])==0}
    assert len(rows) == 1800 and len(expected) == 36
    assert expected == {r['run_id'] for r in rows}
    seen, groups = set(), defaultdict(list)
    for row in rows:
        key = row['run_id']
        primary = scores[key]
        assert int(row['trial']) == int(primary['repeat']) + 1 == 1
        assert row['image'] == primary['image']
        for name in ['rho','shift']:
            compare(row[name],primary[name])
        scale = row['scale']
        dy,dx = int(row['dy']),int(row['dx'])
        assert scale in ['views','full'] and max(abs(dy),abs(dx)) <= 2
        assert (key,scale,dy,dx) not in seen
        seen.add((key,scale,dy,dx))
        index = 5 if int(row['shift']) else round(4*float(row['rho']))
        groups[scale,index,dy,dx].append(float(row['derivative']))
    for scale in ['views','full']:
        assert len(visual[scale]) == 6
        for k, values in enumerate(visual[scale]):
            assert len(values) == 25
            for i,value in enumerate(values):
                per_print = groups[scale,k,i//5-2,i%5-2]
                assert len(per_print) == 6
                compare(mean(per_print),value)
        print(scale,'center slopes:', *[round(values[12],3) for values in visual[scale]])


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
        if 'best_saved' in run:
            peak = max(traces[key], key=lambda t:float(t['psnr']))
            assert run['best_saved'][0] == int(peak['step'])
            compare(run['best_saved'][1], peak['psnr'])
            fixed = [t['psnr'] for t in traces[key] if int(t['step']) in (1000,2000)]
            assert len(fixed)==2
            for value, measured in zip(run['budgets'],fixed,strict=True):
                compare(value, measured)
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
    if 'deviceCheck' in web:
        control = read('device-check.csv')
        extra = defaultdict(list)
        for tr in read('device-steps.csv'):
            extra[tr['image']].append(tr)
        assert len(control)==len(extra)==len(web['deviceCheck'])==12
        deviations=[]
        for i,(row,check) in enumerate(zip(control,web['deviceCheck'],strict=True),1):
            name=f'kodim{i:02}'
            assert name==row['image']==check[0]
            main=scores[row['primary_run']]
            assert main['device']=='xpu' and main['level']=='25' and main['consistency']=='1'
            for key in ['noise_seed','init_seed','rgb_sha256','image']:
                assert row[key]==main[key]
            for key in ['observation_sha256','initial_parameters_sha256']:
                assert len(bytes.fromhex(row[key]))==32
            assert [int(t['step']) for t in extra[name]]==STEPS
            compare(check[1],row['cpu_psnr'])
            compare(check[2],row['xpu_psnr'])
            compare(main['output_psnr'],row['xpu_psnr'])
            compare(main['output_ssim'],row['xpu_ssim'])
            compare(extra[name][-1]['psnr'],row['cpu_psnr'])
            deviations.append(abs(check[1]-check[2]))
        print(f"Separate 12-image CPU check: mean |gap| {mean(deviations):.5f}, max {max(deviations):.5f} dB")
    recorded = [r for k, group in kodak.items() if k!='abl' for r in group.values()]
    assert len(recorded) == 144
    late = [r['output_psnr']-r['budgets'][1] for r in recorded]
    print('Update 3,000 minus 2,000 by more than 0.1 dB:',
          sum(x>.1 for x in late),'higher,',sum(x<-.1 for x in late),'lower')
    changes = {}
    for name in kodak['abl']:
        a,b = [scores[kodak[m][name]['id']] for m in ['g25','abl']]
        for f in ['noise_seed','init_seed','rgb_sha256','input_psnr','input_ssim','pair_corr','device']:
            assert a[f] == b[f], (name,f)
        changes[name] = float(a['output_psnr'])-float(b['output_psnr'])
    for t in (1000,2000,3000):
        effect=[]
        for name in kodak['abl']:
            a,b = (kodak[m][name]['id'] for m in ['g25','abl'])
            q,r = [next(float(snapshot['psnr']) for snapshot in traces[run] if int(snapshot['step'])==t)
                   for run in [a,b]]
            effect.append(q-r)
            if t==3000:
                compare(q-r,changes[name])
        print(f"Effect at {t:4d} updates: {mean(effect):+.4f} dB, {sum(d>0 for d in effect)} positives")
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
    shifts = {name:average(grid[5])-average(grid[4]) for name,grid in web['probe'].items()}
    print('Shifted minus aligned, mean over three trials per print:',
          ', '.join(f"{name} {x:+.4f}" for name,x in sorted(shifts.items(),key=lambda x:x[1])))
    check_neighbors(scores)
    check_sensitivity(scores)
    assert set(scores) == checked
    print(len(checked),'fits;',sum(map(len,traces.values())),'checkpoints;',
          sum(int(r['steps']) for r in table),'optimizer updates checked.')


if __name__=='__main__':
    main()
