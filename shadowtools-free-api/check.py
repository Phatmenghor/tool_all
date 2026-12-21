import os,json,urllib.request as web,urllib.error
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess,sys
url='http://127.0.0.1:18082'
headers={'X-Account':'local-test','X-Service-Token':os.environ['FREE_BRIDGE'],'Content-Type':'application/json'}
def settings(body=None):
 return json.load(web.urlopen(web.Request(url+'/internal/settings',None if body is None else json.dumps(body).encode(),headers,method="PUT" if body else "GET")))['policy']
def request(path='/api/v1/ecommerce/products'):
 try:return web.urlopen(url+path).status
 except urllib.error.HTTPError as e:return e.code
assert request('/internal/settings')==401
original=settings()
try:
 settings({**original,'maintenance':True})
 assert request()==503
 settings({**original,'guest_minute':2000})
 used=2000-int(web.urlopen(url+'/api/v1/ecommerce/products').headers['X-RateLimit-Remaining'])
 settings({**original,'guest_minute':used+4})
 with ThreadPoolExecutor(8) as pool:
  results=list(pool.map(lambda _:request(),range(8)))
 assert results.count(429)==4 and all(x in [200,429] for x in results)
 print('concurrent quota',results)
 settings({**original,'key_minute':2000,'guest_minute':2000})
 assert request()==200
 subprocess.run([sys.executable,'verify.py'],check=True)
finally:
 assert settings(original)==original
