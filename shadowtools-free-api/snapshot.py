import json,urllib.request,sys
from inventory import routes,Path
spec=json.load(urllib.request.urlopen('http://127.0.0.1:18082/v3/api-docs'))
out=[]
for path,methods in spec['paths'].items():
 for method,op in methods.items():
  if 'operationId' not in op:continue
  body=op.get('requestBody',{}).get('content',{})
  out.append(dict(id=op['operationId'],method=method.upper(),path=path,description=op['description'],security=op['security'],
    query=[p['name'] for p in op.get('parameters',[]) if p['in']=='query'],example=body.get('application/json',{}).get('example',{}),upload='multipart/form-data' in body))
assert {o['method']+' '+o['path'] for o in out}==routes.keys()
assert len({o['id'] for o in out})==len(out)
p=Path('../shadowtools-frontend/src/components/free-api-contract.json')
data=json.dumps(sorted(out,key=lambda o:o['id']),indent=2)
if '--check' in sys.argv:assert p.read_text()==data
else:p.write_text(data)
