from inventory import *
import urllib.request as web,urllib.error,os,sys,csv
url='http://127.0.0.1:18082'
bridge=os.environ['FREE_BRIDGE']
docs=json.load(web.urlopen(url+'/v3/api-docs'))
operations={m.upper()+' '+p:o['operationId'] for p,v in docs['paths'].items() for m,o in v.items() if 'operationId' in o}
assert operations.keys()==routes.keys()
passed=set()
checks=0
fail=[]
def call(method,path,key=None,body=None,owner=None,status=200,token=None):
 global checks
 headers={'Content-Type':'application/json'}
 if token:headers['Authorization']='Bearer '+token
 if owner: headers.update({'X-Account':owner,'X-Service-Token':bridge})
 if key: headers['X-API-Key']=key
 req=web.Request(url+'/api/v1/'+path,None if body is None else json.dumps(body).encode(),headers,method=method)
 try:r=web.urlopen(req,timeout=10)
 except urllib.error.HTTPError as e:r=e
 data=json.load(r)
 assert r.status==status and data['success']==(status<300),(method,path,r.status,data.get('errorCode'))
 checks+=1
 if status<300:passed.add(method+' /api/v1/'+re.sub(r'/[0-9]+(?=/|$)','/{id}',path.split('?')[0]))
 return data
def create(owner):
 return call('POST','api-keys',body={'name':'test'},owner=owner,status=201)['data']
def matrix():
 with open('matrix.csv','w',newline='') as f:
  w=csv.writer(f)
  w.writerow(['method route','controller','OpenAPI operationId','verify.py HTTP success'])
  for route in routes:w.writerow([route,'Media.java' if '/files' in route or '/random/' in route or route.endswith(('/trailer','/stream')) else 'Routes.java',operations.get(route,'missing'),'observed' if route in passed else 'skipped'])
 print(len(routes),len(operations),len(passed),checks,'checks',len(fail),'failures')
matrix()
a,a2,b=create('a'),create('a'),create('b')
key=a['secret']
path='api-keys/'+str(a['id'])
def manage(method,suffix='',body=None):
 return call(method,path+suffix,body=body,owner='a')['data']
call('GET',path,owner='b',status=404)
call('GET','api-keys',status=401)
for p in ['api-keys','api-keys/all']:assert len(call('GET',p,owner='a')['data'])==2
for suffix in ['','/usage','/statistics']:assert 'secret' not in manage('GET',suffix)
for method in ['PUT','PATCH']:assert manage(method,body={'name':'demo'})['name']=='demo'
assert manage('POST','/extend',{'extendDays':3})['remainingHours']>=238
manage('POST','/disable')
product='ecommerce/products/1'
call('GET',product,key,status=401)
manage('POST','/enable')
call('PATCH',product,key,{'price':150})
for k in [None,b['secret'],a2['secret']]:assert call('GET',product,k)['data']['price']==100
new=manage('POST','/regenerate')['secret']
call('GET',product,key,status=401)
key=new
assert call('GET',product,key)['data']['price']==150
manage('POST','/reset')
assert call('GET',product,key)['data']['price']==100
for base,n in resources.items():
 try:
  get=lambda p:call('GET',base+p,key)
  rows=get('/all')
  assert rows['total']==len(rows['data'])==n
  assert get('')['pagination']['totalElements']==n
  assert get('?fields=id&sort=id&order=desc&size=5')['data'][0]=={'id':n}
  assert get('/all?search=zzzzzzzz')['total']==0
  assert get('?status=ACTIVE&sort=id&order=asc')['data'][0]['id']==1
  call('GET',base+'?fields=password',key,status=400)
  call('GET',base+'/9999999',key,status=404)
  call('POST',base,body={},status=401)
  call('POST',base,key,{},status=400)
  row=get('/1')['data']
  for k in ['id','createdAt','updatedAt']:row.pop(k,None)
  row['name']='Fixture'
  for k in ['username','code','email']:
   if k in row:row[k]='fixture@example.com' if k=='email' else 'fixture'
  for k in row:
   if k.endswith('Id'):call('POST',base,key,{**row,k:999999},status=422)
  item=call('POST',base,key,row,status=201)['data']
  tail='/'+str(item['id'])
  assert get(tail)['data']==item
  assert get('/all')['total']==n+1
  assert call('PUT',base+tail,key,{**row,'name':'Changed'})['data']['name']=='Changed'
  call('PATCH',base+tail,key,{'description':'Test'})
  assert get(tail)['data']['description']=='Test'
  call('DELETE',base+tail,key)
  call('GET',base+tail,key,status=404)
  assert get('/all')['total']==n
 except Exception as e:fail.append(base);print(base,type(e).__name__,str(e)[:100])
def media(method,path,key=None,body=None):
 headers={}
 if key:headers['X-API-Key']=key
 if body:headers['Content-Type']='multipart/form-data; boundary=test'
 r=web.urlopen(web.Request(url+'/api/v1/'+path,body,headers,method=method))
 assert r.status==(201 if body else 200)
 passed.add(method+' /api/v1/'+re.sub('/[0-9]+(?=/|$)','/{id}',path))
 return r.read()
for route in operations:
 if '/random/' in route or route.endswith(('/stream','/trailer')):
  data=media('GET',route.split()[1][8:].replace('{id}','1'))
  if route.endswith(('/video','/stream','/trailer')):assert data.startswith(b'\x1aE\xdf\xa3')
  else:assert data.startswith(b'\x89PNG');png=data
for multiple in (False,True):
 part=b'--test\r\nContent-Disposition: form-data; name="'+(b'files' if multiple else b'file')+b'"; filename="photo.png"\r\nContent-Type: image/png\r\n\r\n'+png+b'\r\n'
 result=json.loads(media('POST','files/upload'+('-multiple' if multiple else ''),key,part*(2 if multiple else 1)+b'--test--\r\n'))['data']
 if multiple:assert len(result)==2
 else:file='files/'+str(result['id'])
assert call('GET','files/all',key)['total']==3
assert call('GET','files',key)['pagination']['totalElements']==3
assert call('GET',file,key)['data']['size']>0
assert media('GET',file+'/download',key).startswith(b'\x89PNG')
call('GET',file+'/download',b['secret'],status=404)
call('DELETE',file,key)
call('GET',file,key,status=404)
creds=dict(username='tester',email='test@example.com',password=os.urandom(12).hex())
def auth(action,body=None,token=None,method='POST',status=200):
 return call(method,'auth/'+action,key,body,status=status,token=token).get('data')
assert auth('register',creds,status=201)['roleId']==2
session=auth('login',creds)
token=session['accessToken']
assert 'password' not in auth('me',token=token,method='GET')
call('GET','users',key,status=403,token=token)
call('GET','auth/me',a2['secret'],status=401,token=token)
for m in ['PUT','PATCH']:assert auth('profile',{'firstName':'Test'},token,m)['firstName']=='Test'
token=auth('refresh',{'refreshToken':session['refreshToken']})['accessToken']
auth('logout',token=token)
auth('me',token=token,method='GET',status=401)
newpass=os.urandom(12).hex()
auth('change-password',{'currentPassword':creds['password'],'newPassword':newpass},auth('login',creds)['accessToken'])
auth('login',creds,status=401)
reset=auth('forgot-password',{'email':creds['email']})
auth('reset-password',{**reset,'newPassword':creds['password']})
assert auth('login',creds)['accessToken']
for module in ('ecommerce','movie'):
 summary=call('GET',module+'/dashboard/summary',key)['data']
 assert summary=={base.split('/')[1]:n for base,n in resources.items() if base.startswith(module+'/')}
for base in ['ecommerce/products','movie/movies']:
 result=call('GET',base+'?page=2&size=5&sort=id&order=desc&fields=id',key)
 assert result['data']==[{'id':resources[base]-i} for i in range(5,10)]
 assert result['pagination']['hasPrevious'] and not result['pagination']['first']
assert call('GET','ecommerce/products/all?categoryId=1&brandId=1&minPrice=99&maxPrice=101&fields=id',key)['data'][0]=={'id':1}
for base in ['users','roles','ecommerce/orders','movie/histories','movie/dashboard/summary']:
 call('GET',base,status=401)
call('PATCH','ecommerce/products/1',key,{'price':-1},status=400)
call('DELETE','roles/1',key,status=409)
call('PATCH','users/1',key,{'roleId':2},status=409)
call('DELETE','movie/comments/1',key)
call('GET','movie/comments/1',key,status=404)
assert call('GET','movie/comments/1',a2['secret'])['data']['id']==1
call('POST','sandbox/reset/movie',key)
assert call('GET','movie/comments/1',key)['data']['id']==1
for route in operations:
 if route in passed:continue
 if '/api-keys/' in route:
  call(route.split()[0],path+('/revoke' if route.endswith('/revoke') else ''),key,status=401)
  continue
 method,p=route.split()
 p=p[8:].replace('{id}','1')
 try:
  data=call(method,p,key,None if method=='GET' else {'cartId':1,'code':'SAVE1','extendDays':1},status=201 if p.endswith('checkout') else 200)
  assert data['data'] is not None
 except Exception as e:fail.append(route);print(route,type(e).__name__,str(e)[:100])
manage('POST','/revoke')
call('GET',product,key,status=401)
for k,owner in [(a,'a'),(a2,'a'),(b,'b')]:call('DELETE','api-keys/'+str(k['id']),owner=owner)
matrix()
assert not fail and passed==routes.keys()
