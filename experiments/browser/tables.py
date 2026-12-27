"""Fill and verify the static tables, with no dependencies outside Python."""
from pathlib import Path
import json
from statistics import mean, stdev
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
D = ROOT/'data'


def read(name):
    raw = (D/(name+'.js')).read_text('utf8').split(' = ',1)[1]
    return json.loads(raw.strip().removesuffix(';'))


study=read('study')
nets=read('sensitivity')
kodak=study['kodak']
prints=study['prints']
keys=['g10','g25','g50','p50','p25','p10']
noise=['σ = 10','σ = 25','σ = 50','λ = 50','λ = 25','λ = 10']
paper=[33.69,29.07,24.81,29.45,27.52,24.92]
tags=['Independent','25% shared','50% shared','75% shared','100% shared','100% shifted']
probe=study['probe']
names=['0%','25%','50%','75%','100%','Shifted']
averages=[[mean(r['output_psnr'] for r in probe[o['id']][i]) for o in prints] for i in range(6)]


def fmt(n,places=2,sign=False):
    value=round(n,places)
    if value==0:value=abs(value)
    return ('+' if sign and value>0 else '')+f'{value:.{places}f}'.replace('-','−')


def tbl(caption,header,rows,cl=''):
    lines=['<table class="data '+cl+'"><caption>'+caption+'</caption>','<thead><tr>']
    lines.append(''.join('<th scope="col">'+c+'</th>' for c in header))
    lines.append('</tr></thead><tbody>')
    for name,*values in rows:
        assert len(values)==len(header)-1
        lines.append('<tr><th scope="row">'+name+'</th>'+''.join('<td>'+s+'</td>' for s in values)+'</tr>')
    lines.append('</tbody></table>')
    return '\n'.join(lines)


def bench():
    for k,n,r in zip(keys,noise,paper):
        avg=lambda name:mean(o[name] for o in kodak[k].values())
        yield n,fmt(avg('input_psnr')),fmt(avg('output_psnr')),fmt(r),fmt(avg('output_psnr')-r,2,True),fmt(avg('output_ssim'),3)


def pairs():
    for k in sorted(kodak['g25']):
        at=lambda model,step:next(point[1] for point in kodak[model][k]['trace'] if point[0]==step)
        yield (k[-2:],fmt(at('abl',3000)),fmt(at('g25',3000)),*[fmt(at('g25',t)-at('abl',t),2,True) for t in [1000,2000,3000]])


def stopped():
    for name,k in zip(noise,keys):
        series=kodak[k].values()
        yield (name,*(fmt(mean(r['budgets'][i] for r in series)) for i in [0,1]),
               fmt(mean(r['output_psnr'] for r in series)),fmt(mean(r['best_saved'][1] for r in series)))


def gallery():
    for item in prints:
        r=study['gallery'][item['id']]
        yield item['name'],fmt(r['input_psnr']),fmt(r['output_psnr']),fmt(r['output_ssim'],3)


def conditions():
    for k,row in enumerate(averages):
        avg=lambda key:mean(r[key] for s in prints for r in probe[s['id']][k])
        name=names[k] if k!=5 else '100% shifted'
        yield(name,fmt(avg('pair_corr'),3),fmt(avg('input_psnr')),fmt(mean(row))+' ± '+fmt(stdev(row)),fmt(avg('output_ssim'),3))


def contact():
    html=[]
    for k,runs in enumerate(probe['wave']):
        q=fmt(runs[0]['output_psnr'])
        html.append(f'<div><img src="media/probe/wave-{k}-out.webp" alt="{tags[k]}, wave" width="128" height="128" loading="lazy"><span>{tags[k]}</span><strong>{q} dB</strong></div>')
    return '\n'.join(html)


def tone(d):
    t=min(abs(d)*4,1)
    bg=(244,244,238)
    ink=(18,86,131) if d>=0 else (169,66,32)
    a=tuple(round(x+(y-x)*t) for x,y in zip(bg,ink))
    def linear(c):
        x=c/255
        return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
    light=sum(w*linear(c) for w,c in zip((.2126,.7152,.0722),a))
    color='#fff' if light<.18 else '#000' if light<.32 else '#132f44'
    return 'background:rgb'+str(a).replace(' ','')+';color:'+color


def maps():
    groups=[]
    for key in ['views','full']:
        parts=[]
        for k in [0,4,5]:
            items=''.join(f'<span style="{tone(d)}">{fmt(d,3)}</span>' for d in nets[key][k])
            parts.append('<div><h3>'+tags[k]+'</h3><div class="kernel">'+items+'</div></div>')
        groups.append(f'<div class="map-row" data-scale="{key}"'+(' hidden' if key=='full' else '')+'>'+''.join(parts)+'</div>')
    return '\n'.join(groups)


def slopes():
    kn=lambda n:fmt(n,3)
    for j,name in enumerate(names):
        row=[name]
        for tag in ['views','full']:
            values=nets[tag][j]
            row+= [kn(values[12]),kn(mean(values[k] for k in [7,11,13,17]))]
        yield row


tables={
    'benchmark':tbl('Mean PSNR (dB) and SSIM on Kodak24',['Noise','Input','Ours','Paper','Δ','SSIM'],bench()),
    'pairs':tbl('PSNR at 3,000 updates and paired differences (dB)',['ID','Res.','Full','Δ 1k','Δ 2k','Δ 3k'],pairs(),'pairs'),
    'budget':tbl('Mean PSNR (dB) at fixed and reference-selected checkpoints',['Noise','1,000','2,000','3,000','Best'],stopped()),
    'gallery':tbl('Full-image PSNR (dB) and SSIM after 3,000 updates',['Print','Input','Output','SSIM'],gallery()),
    'contact':contact(),
    'conditions':tbl('Cross-view noise correlation, PSNR (dB) and SSIM',['Shared','Corr.','Input','Output ± SD','SSIM'],conditions(),'conditions'),
    'slopes':maps(),
    'details':tbl('Mean derivatives at the center and its four neighbors',['Shared','View<br>center','View<br>near','Full<br>center','Full<br>near'],slopes(),'slopes')
}
notes=ROOT/'notes.html'
text=notes.read_text('utf8')
for key,content in tables.items():
    start='<!-- BEGIN '+key+' -->'
    end='<!-- END '+key+' -->'
    body='\n        '+'\n        '.join(content.split('\n'))+'\n        '
    text,n=re.subn(start+'.*?'+end,start+body+end,text,flags=re.S)
    assert n==1,key
if '--verify' in sys.argv:
    assert text==notes.read_text('utf8'),'Stale appendix'
else: notes.write_text(text,encoding='utf8',newline='\n')
main=(ROOT/'index.html').read_text('utf8')
matrix=re.search(r'<figure [^>]*id="benchmark"[^>]*>(.*?)</figure>',main,re.S).group(1)
for line,data in zip(bench(),re.findall(r'<tr>(.*?)</tr>|<tr class="key-row">(.*?)</tr>',matrix)[1:],strict=True):
    values=re.findall(r'<td>([^<]*)</td>',data[0]+data[1])
    assert values==list(line[1:5]),(values,line)
print('Verified main table and',len(tables),'numerical sections of notes.html.')
