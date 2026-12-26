"""Compare WASM to the PyTorch equations. Requires Node 20+ and PyTorch."""
import json
from pathlib import Path
import subprocess, sys, tempfile, os
import torch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from model import residual_net, objective

torch.set_num_threads(2)


def as_model(values):
    v = torch.tensor(values)
    return [v[:432].view(3,3,3,16).permute(3,2,0,1), v[432:448],
            v[448:2752].view(3,3,16,16).permute(3,2,0,1),v[2752:2768],
            v[2768:2816].view(3,16,1,1),v[2816:]]


def check(row):
    x=torch.tensor(row['input']).view(1,96,96,3).permute(0,3,1,2)
    model=residual_net(16)
    opt=torch.optim.Adam(model.parameters(),lr=.001)
    with torch.no_grad():
        for p,v in zip(model.parameters(),as_model(row['weights'])):
            p.copy_(v)
    out=x-model(x)
    loss=objective(model,x,consistency=bool(row['flag']))
    sum(loss).backward()
    result=torch.tensor(row['output']).view(1,96,96,3).permute(0,3,1,2)
    torch.testing.assert_close(out,result,rtol=1e-5,atol=2e-6)
    torch.testing.assert_close(torch.stack(loss),torch.tensor(row['losses']),rtol=1e-5,atol=2e-7)
    largest=0
    for v,p in zip(as_model(row['grads']),model.parameters()):
        torch.testing.assert_close(p.grad,v,rtol=.0001,atol=2e-7)
        largest=max(largest,(p.grad-v).abs().max().item())
    opt.step()
    update=max((p.detach()-v).abs().max().item() for v,p in zip(as_model(row['updated']),model.parameters()))
    assert update<5e-6, update
    print('scale',row['flag'],'max absolute error, output', (out.detach()-result).abs().max().item(),
          'gradient',largest,'updated weights',update)


with tempfile.TemporaryDirectory() as d:
    path=Path(d)/'test.json'
    subprocess.run([os.environ.get('NODE','node'), str(HERE/'check.mjs'), str(path)],check=True)
    for variant in json.loads(path.read_text('utf-8')):
        for row in variant:
            check(row)
