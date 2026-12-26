"""Render an original, silent research film from recorded data and diagrams.

python experiments/film/render.py --posters --sheet review.jpg --movie
Needs Pillow with FreeType, the bundled open fonts, and an FFmpeg executable.
Every score and reconstructed frame comes from experiments/export.py.
"""
from __future__ import annotations
from functools import lru_cache
from pathlib import Path
import argparse, json, math, os, subprocess
from statistics import mean
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
MEDIA = ROOT / 'media'
D = json.loads((ROOT/'data/study.js').read_text('utf8').split('window.STUDY = ')[1].strip().rstrip(';'))
G = D['gallery']
P = D['probe']['wave']
W,H,FPS,DURATION = 1440,810,24,60
paper = '#fcfbf8'
ivory = '#f4efdf'
ink = '#142e43'
blue = '#174f76'
rust = '#a04329'
pale = '#d5deda'
muted = '#50626d'
washed = '#dbe8ef'
pink = '#f6e3d9'
white = '#ffffff'
L = Image.Resampling.LANCZOS
NN = Image.Resampling.NEAREST


@lru_cache(maxsize=150)
def face(size, weight=480, family='sans'):
    font=ImageFont.truetype(str(HERE/(family+'-roman.ttf')),size)
    font.set_variation_by_axes([weight, min(size,60)] if family=='serif' else [weight])
    return font


def label(img,x,y,value,size=32,color=ink,weight=480,serif=False,anchor='lm'):
    ff=face(size,weight,'serif' if serif else 'sans')
    d=ImageDraw.Draw(img)
    d.text((round(x),round(y)),str(value),font=ff,fill=color,anchor=anchor)


def rect(img,box,color,stroke=None,w=1):
    ImageDraw.Draw(img).rectangle(tuple(round(x) for x in box),fill=color,outline=stroke,width=w)


def line(img,coords,color,width=2):
    ImageDraw.Draw(img).line([(round(x),round(y)) for x,y in coords],fill=color,width=width,joint='curve')


def circle(img,cx,cy,r,color):
    ImageDraw.Draw(img).ellipse((cx-r,cy-r,cx+r,cy+r),fill=color)


def ease(x):
    x=min(1,max(0,x))
    return x*x*(3-2*x)


def mix(a,b,t):
    return int(a*(1-t)+b*t)


def arrow(img,x1,y1,x2,y2,color,ratio=1):
    if ratio<=0:return
    x=mix(x1,x2,ratio)
    y=mix(y1,y2,ratio)
    line(img,[(x1,y1),(x,y)],color,3)
    if ratio<.98:circle(img,x,y,6,color)
    else:line(img,[(x-12,y-9),(x,y),(x-12,y+9)],color,3)


@lru_cache(maxsize=64)
def pic(name, size=None, crop=None, nearest=False):
    source=Image.open(MEDIA/name).convert('RGB')
    if crop: source=source.crop(crop)
    return source.resize(size, NN if nearest else L) if size else source


def stamp(img,x,y,n,width=14):
    for j in range(2):
        for k in range(2):
            rect(img,(x+j*(width+3),y+k*(width+3),x+width+j*(width+3),y+width+k*(width+3)),blue if k!=j else rust)


def card(chapter,title,time,sub):
    img=Image.new('RGB',(W,H),paper)
    stamp(img,65,40,2)
    label(img,117,55,chapter.upper(),25,rust,650)
    label(img,W-65,55,'Zero-Shot Noise2Noise',27,ink,550,True,'rm')
    line(img,[(65,93),(W-65,93)],pale)
    label(img,64,158,title,60,ink,560,True)
    line(img,[(65,717),(W-65,717)],pale)
    label(img,65,756,sub,30,muted,480)
    rect(img,(0,H-5,W*time/DURATION,H),rust)
    return img


def posters():
    # The poster uses real end-point crops and the two sampler kernels.
    im=Image.new('RGB',(W,H),ink)
    im.paste(pic('gallery/wave-out.webp',(766,810),(76,61,569,583)),(674,0))
    rect(im,(671,0,673,H),ivory)
    label(im,63,98,'ZS-N2N     /     CVPR 2023',30,'#d4e6f0',600)
    label(im,58,259,'One print,',95,paper,550,True)
    label(im,58,359,'two views',95,paper,550,True)
    for k in range(4):
        x,y=65+k%2*55,493+k//2*55
        rect(im,(x,y,x+47,y+47),'#df9675' if k in [0,3] else '#92b8ce')
    line(im,[(201,543),(308,543)],'#cee2e9',3)
    label(im,335,543,'60 seconds',36,ivory)
    im.resize((960,540),L).save(MEDIA/'poster.jpg',quality=93,subsampling=0)
    social=Image.new('RGB',(1200,630),paper)
    base=pic('gallery/wave-out.webp',(1200,393),(0,19,1120,386))
    noisy=pic('gallery/wave-in.webp',(1200,393),(0,19,1120,386))
    social.paste(base,(0,237))
    social.paste(noisy.crop((0,0,398,393)),(0,237))
    rect(social,(397,237,400,630),white)
    label(social,600,55,'CVPR 2023     /     INDEPENDENT REPRODUCTION',23,rust,640,False,'mm')
    label(social,600,122,'Zero-Shot Noise2Noise',80,ink,565,True,'mm')
    label(social,600,195,'A visual study of single-image denoising',29,muted,500,False,'mm')
    social.save(MEDIA/'preview.jpg',quality=93,subsampling=0)


@lru_cache(maxsize=6)
def cover(kind):
    return pic('gallery/wave-'+kind+'.webp',(1440,630),(0,15,1120,505))


def opening(t):
    im=Image.new('RGB',(W,H),paper)
    cut=mix(1213,267,ease((t-.65)/4.3))
    im.paste(cover('out'),(0,180))
    im.paste(cover('in').crop((0,0,cut,630)),(0,180))
    rect(im,(cut-2,180,cut+1,H),white)
    label(im,55,68,'Zero-Shot Noise2Noise',76,ink,560,True)
    label(im,60,138,'One network trained on a single noisy image',32,muted)
    label(im,1384,68,'Mansour & Heckel',32,ink,550,True,'rm')
    label(im,1384,130,'CVPR 2023',27,rust,650,False,'rm')
    for x,txt in [(27,'Input    %.2f dB'%G['wave']['input_psnr']),(1168,'Output    %.2f dB'%G['wave']['output_psnr'])]:
        rect(im,(x,217,x+239,277),ink)
        label(im,x+119,245,txt,28,white,570,False,'mm')
    return im


def sampling(t):
    im=card('01    /    Pair construction','Two views from four pixels',6+t,
        'Each color channel is sampled separately. The two diagonals never reuse a pixel.')
    x0,y0=D['prints'][0]['detail_center']
    crop=(x0-16,y0-16,x0+16,y0+16)
    patch=pic('gallery/wave-in.webp',None,crop)
    im.paste(pic('gallery/wave-in.webp',(416,416),crop,True),(65,240))
    choices=[(18,16),(14,14),(22,10)]
    idx=min(2,int(t/3)); u=t-idx*3
    x,y=choices[idx]
    values=[patch.getpixel((x+j%2,y+j//2))[1] for j in range(4)]
    for thick,color in [(8,ink),(3,white)]:
        rect(im,(65+13*x-2,240+13*y-2,65+13*x+27,240+13*y+27),None,color,thick)
    k=ease((u-.1)/.6)
    for j,v in enumerate(values):
        cx,cy=(638+j%2*125,377+j//2*125)
        left,top=mix(65+13*x, cx-58,k),mix(240+13*y,cy-58,k)
        length=mix(12,116,k)
        rect(im,(left,top,left+length,top+length),pink if j in [0,3] else washed)
        if k>.85:label(im,cx,cy,v,45,rust if j in [0,3] else blue,550,True,'mm')
    for j,(a,b) in enumerate([(1,2),(0,3)]):
        cy=324+j*237
        color=blue if not j else rust
        progress=ease((u-.7-j*.38)/.68)
        arrow(im,844,386+j*110,966,cy,color,progress)
        if progress>.35:
            label(im,1000,cy-30,('View A','View B')[j],32,color,650)
            label(im,1000,cy+24,'(%d + %d) / 2'%(values[a],values[b]),40,color,510,True)
        if progress>.85:label(im,1000,cy+76,'= %g'%((values[a]+values[b])*.5),43,color,600,True)
    return im


def loss(t):
    cross=t<4
    u=t if cross else t-4
    im=card('02    /    Objective','Predict the opposite view' if cross else 'Match the two paths',15+t,
        'The network predicts noise. Subtract it from each input, then compare with the other view.' if cross else
        'Only this term evaluates the original image during full-frame training.')
    rows=[['A','Denoise','g(A)','B'],['B','Denoise','g(B)','A']] if cross else [
          ['Image','Sample','Denoise','g(A)'],['Image','Denoise','Sample','D₁(g(y))']]
    for j,row in enumerate(rows):
        y=323+j*184
        for i,name in enumerate(row):
            x=184+i*354
            progress=ease((u-.42*i-.17*j)/.46)
            if i>0:
                if cross and i==3:
                    if progress>.3:label(im,x-177,y,'vs.',36,muted,500,False,'mm')
                else:arrow(im,x-236,y,x-119,y,muted,progress)
            if progress<.15:continue
            hue=blue if name in ('A','g(A)','D₁(g(y))') else rust if name in ('B','g(B)') else ink
            fill=washed if hue==blue else pink if hue==rust else '#edece5'
            rect(im,(x-105,y-54,x+105,y+54),fill)
            rect(im,(x-105,y+51,x+105,y+54),hue)
            label(im,x,y,name,40,hue,545,True,'mm')
    label(im,720,640,'Cross-prediction loss' if cross else 'Scale consistency loss',40,ink,530,True,'mm')
    return im


def training(t):
    im=card('03    /    Optimization','How the estimate changes',23+t,
        'The crop shows a saved network output. The curve scores the entire print at the same update.')
    trace=G['wave']['trace']
    index=min(len(trace)-1,int((len(trace))*min(1,t/7.9)))
    st,score,*_=trace[index]
    j,k=index%6,index//6
    im.paste(pic('training/gallery.webp',(445,445),(j*192,k*192,(j+1)*192,(k+1)*192),True),(69,229))
    label(im,612,257,'Update %s'%format(st,','),37,ink,540,True)
    label(im,1345,257,'%.2f dB'%score,40,blue,600,True,'rm')
    xx=lambda x:686+math.log10(x)/math.log10(3000)*650
    yy=lambda y:589-(y-20)*26
    for val in [20,23,26,29]:
        line(im,[(681,yy(val)),(1340,yy(val))],pale,2)
        label(im,656,yy(val),val,26,muted,460,False,'rm')
    for a in [1,10,100,1000,3000]:
        label(im,xx(a),636,a,25,muted,500,False,'mm')
    line(im,[(xx(v[0]),yy(v[1])) for v in trace[:index+1]],blue,5)
    for v in trace[:index+1]:circle(im,xx(v[0]),yy(v[1]),4,blue)
    circle(im,xx(st),yy(score),10,rust)
    label(im,1010,679,'Updates (log scale)',25,muted,500,False,'mm')
    return im


def gallery(t):
    im=card('04    /    Visual comparison','Six networks for six prints',32+t,
        'Gaussian noise at σ = 25. Scores refer to each full crop after 3,000 updates.')
    for i,entry in enumerate(D['prints']):
        x=65+(i%3)*444; y=213+(i//3)*249
        crop=(0,36,1120,559)
        name=entry['id']
        w=420
        out=pic(f'gallery/{name}-out.webp',(w,193),crop)
        noisy=pic(f'gallery/{name}-in.webp',(w,193),crop)
        im.paste(out,(x,y))
        p=ease((t-i*.22-.55)/4.6)
        cut=mix(w,0,p)
        if cut:
            im.paste(noisy.crop((0,0,cut,193)),(x,y))
            if cut<w:rect(im,(x+cut-1,y,x+cut+1,y+192),white)
        label(im,x,y+214,entry['name'],25,ink,590)
        if p in (0,1):
            v=G[name]['input_psnr' if p==0 else 'output_psnr']
            label(im,x+w,y+214,'%.2f dB'%v,25,blue,560,False,'rm')
        else:label(im,x+w,y+214,'Input   /   Output',23,muted,450,False,'rm')
    return im


def stress(t):
    index=min(4,int(t/1.72))
    im=card('05    /    Shared noise','What if the two views share noise?',40+t,
        'One 128 × 128 wave detail, trial 1. The noise variance per pixel is held fixed before clipping.')
    sample=P[index][0]
    sub=['Independent noise','25% shared','50% shared','75% shared','100% shared'][index]
    for j,k in enumerate(['in','out']):
        x=65+403*j
        im.paste(pic(f'probe/wave-{index}-{k}.webp',(380,380),None,True),(x,230))
        label(im,x,652,('Input' if j==0 else 'Output'),31,ink,530)
        label(im,x+380,652,'%.2f dB'%sample[['input_psnr','output_psnr'][j]],30,blue,600,False,'rm')
    label(im,951,254,sub,39,ink,560,True)
    label(im,952,331,'Noise correlation between views',28,muted,520)
    label(im,948,402,'%.3f'%sample['pair_corr'],67,rust,535,True)
    for k,q in enumerate(P[:5]):
        value=q[0]['output_psnr']
        cx=962+k*95;cy=606-(value-20)*14
        if k and k<=index:
            line(im,[(cx-95,606-(P[k-1][0]['output_psnr']-20)*14),(cx,cy)],blue,4)
        if k<=index:circle(im,cx,cy,9,rust if k==index else blue)
        label(im,cx,646,str(k*25)+'%',25,muted,500,False,'mm')
    label(im,950,468,'Output PSNR (dB)',24,ink,540)
    for y in [21,24,27]:
        label(im,919,606-(y-20)*14,str(y),21,muted,500,False,'rm')
    return im


def displaced(t):
    im=card('06    /    Offset control','Move the noise by one pixel',49+t,
        'The noise values are unchanged. A different alignment changes what the network can predict.')
    for k in (0,1):
        x=67+680*k
        index=k+4
        r=P[index][0]
        label(im,x,245,'Aligned grid' if k==0 else 'Shifted grid',39,ink,540,True)
        im.paste(pic(f'probe/wave-{index}-out.webp',(356,356),None,True),(x,298))
        cell=41
        sx=x+406;sy=305
        colors=[washed,'#e5b093','#c6d3bb','#87aabe']
        for j in range(4):
            for i in range(4):
                col=colors[i//2+2*(j//2)]
                rect(im,(sx+i*cell,sy+j*cell,sx+i*cell+cell-2,sy+j*cell+cell-2),col)
        dx=round(cell*k*ease((t-.6)/2))
        rect(im,(sx-2+dx,sy-2+dx,sx+cell*2+dx,sy+cell*2+dx),None,ink,4)
        label(im,sx,529,'Output PSNR',28,muted)
        label(im,sx-2,589,'%.2f dB'%r['output_psnr'],45,blue if k else rust,570,True)
    return im


def credit(t):
    im=Image.new('RGB',(W,H),ink)
    im.paste(pic('gallery/fuji-out.webp',(548,810),(628,0,1050,624)),(892,0))
    label(im,69,90,'INDEPENDENT REPRODUCTION',26,'#e9b193',640)
    label(im,63,213,'Zero-Shot Noise2Noise',72,paper,565,True)
    label(im,69,291,'Youssef Mansour and Reinhard Heckel',37,paper,490)
    label(im,69,351,'CVPR 2023, pp. 14018–14027',33,'#b4cbd8')
    line(im,[(69,427),(820,427)],'#4d6a7d',2)
    label(im,69,510,'Prints by Katsushika Hokusai',33,paper)
    label(im,69,557,'The Metropolitan Museum of Art, Open Access',31,'#b4cbd8')
    label(im,69,703,'101yang101.github.io/zero-shot-noise2noise/',33,paper,560)
    return im


CHAPTERS=[(0,opening),(6,sampling),(15,loss),(23,training),(32,gallery),(40,stress),(49,displaced),(56,credit)]


def frame(t):
    index=max(i for i,(start,_) in enumerate(CHAPTERS) if t>=start)
    start,current=CHAPTERS[index]
    img=current(t-start)
    if index>0 and t<start+.3:
        s,prev=CHAPTERS[index-1]
        img=Image.blend(prev(start-s-.01),img,ease((t-start)/.3))
    return img


def text_files():
    cues=[
      (0,6,'A new network learns from a single noisy image. The slider reveals its output.'),
      (6,10.5,'Each two-by-two block supplies one value to each training view.'),
      (10.5,15,'The views use disjoint pairs of pixels on opposite diagonals.'),
      (15,19,'Subtract predicted noise from each view and compare with the opposite view.'),
      (19,23,'A second loss asks the two orders of denoising and downsampling to agree.'),
      (23,27,'These frames come from recorded training updates on The Great Wave.'),
      (27,32,'Quality can dip between updates. The score is measured on the whole image.'),
      (32,36,'Each of six Hokusai prints gets its own network.'),
      (36,40,'The comparison uses independent Gaussian noise at a level of 25 out of 255.'),
      (40,44.5,'The next experiment increases the fraction of noise shared in each block.'),
      (44.5,49,'The two views increasingly agree on the noise. Less of it is removed here.'),
      (49,52.5,'Moving the noise grid by one pixel changes the sampling overlap.'),
      (52.5,56,'This trial recovers some quality even though the noise values are unchanged.'),
      (56,60,'Independent study of Mansour and Heckel, CVPR 2023. Prints from The Met Open Access.')]
    def stamp(s): return f'00:{int(s//60):02}:{int(s%60):02}.{int(s%1*1000):03}'
    vtt='WEBVTT\n\n'+'\n\n'.join(f'{stamp(a)} --> {stamp(b)}\n{c}' for a,b,c in cues)+'\n'
    (MEDIA/'study.vtt').write_text(vtt,encoding='utf8')
    (MEDIA.parent/'data'/'captions.js').write_text('// Generated from media/study.vtt for local playback.\n'
                  +'window.CAPTIONS = '+json.dumps(vtt)+';\n',encoding='utf8')
    text='Zero-Shot Noise2Noise\nA silent, 60-second walkthrough\n\n'
    text+='\n'.join(f'{int(a//60):02}:{int(a%60):02}  {c}' for a,_,c in cues)
    text+='\n\nFinal PSNR after 3,000 updates on each gallery crop\n'
    for p in D['prints']:
        row=G[p['id']]
        text+='\n'+p['title']+f'    {row["input_psnr"]:.2f} to {row["output_psnr"]:.2f} dB'
    text+='\n\nWave detail, trial 1, 1,500 updates per condition\n'
    for i,p in enumerate(P):
        row=p[0]
        condition=('100%, shifted' if i==5 else f'{25*i}% shared')
        text+='\n'+condition+f'    {row["input_psnr"]:.2f} to {row["output_psnr"]:.2f} dB'
    (MEDIA/'transcript.txt').write_text(text+'\n',encoding='utf8')


def movie():
    exe=os.environ.get('FFMPEG','ffmpeg')
    mp=MEDIA/'study.mp4'
    temp=mp.with_suffix('.tmp.mp4')
    args=[exe,'-loglevel','error','-y','-f','rawvideo','-pixel_format','rgb24',
          '-video_size',f'{W}x{H}','-framerate',str(FPS),'-i','pipe:0','-an',
          '-c:v','libx264','-threads','3','-preset','fast','-crf','17','-g','48',
          '-pix_fmt','yuv420p','-movflags','+faststart',str(temp)]
    with subprocess.Popen(args,stdin=subprocess.PIPE) as proc:
        for k in range(DURATION*FPS):
            if k%(6*FPS)==0:print('Rendering frame',k,flush=True)
            proc.stdin.write(frame(k/FPS).tobytes())
        proc.stdin.close()
        if proc.wait():raise RuntimeError("Video encoding failed")
    temp.replace(mp)
    # VP9 is a local fallback for Chromium builds without proprietary codecs.
    subprocess.run([exe,'-loglevel','error','-y','-i',str(mp),'-an','-c:v','libvpx-vp9',
         '-threads','3','-row-mt','1','-tile-columns','1','-speed','4','-vf','scale=1024:576',
         '-b:v','0','-crf','28','-pix_fmt','yuv420p',str(MEDIA/'study.webm')],check=True)


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--posters',action='store_true')
    ap.add_argument('--sheet',type=Path)
    ap.add_argument('--movie',action='store_true')
    args=ap.parse_args()
    if args.posters: posters()
    if args.sheet or args.movie: text_files()
    if args.sheet:
        times=[0,4,8,17,21,28,33,39,41.1,48.2,53,59]
        review=Image.new('RGB',(1200,6*338),'#c8cdc9')
        for k,t in enumerate(times):
            review.paste(frame(t).resize((598,336),L),((k%2)*600,k//2*338))
        review.save(args.sheet,quality=95)
    if args.movie:movie()
