from pathlib import Path
import json,re
resources={}
routes={}
def add(base,methods):
 for item in methods.split():
  verb,_,tail=item.partition(':')
  routes[verb+' /api/v1/'+base+('/'+tail if tail else '')]=base
def crud(group,names,counts):
 for name,count in zip(names.split(),counts,strict=True):
  base=group+name
  resources[base]=count
  add(base,'GET GET:all GET:{id} POST PUT:{id} PATCH:{id} DELETE:{id}')
crud('','users roles',[100,2])
crud('ecommerce/','categories brands products carts cart-items orders order-items wishlists reviews payments addresses coupons banners',[30,50,1000,100,300,500,1500,300,1000,500,150,30,10])
crud('movie/','movies genres countries actors directors watchlists favorites histories ratings reviews comments banners',[500,20,30,200,50,300,300,500,1000,500,1000,10])
add('api-keys','GET GET:all GET:{id} POST PUT:{id} PATCH:{id} DELETE:{id} POST:{id}/regenerate POST:{id}/extend POST:{id}/enable POST:{id}/disable POST:{id}/revoke POST:{id}/reset GET:{id}/usage GET:{id}/statistics')
add('auth','POST:register POST:login POST:logout POST:refresh GET:me PUT:profile PATCH:profile POST:change-password POST:forgot-password POST:reset-password')
add('files','GET:all GET GET:{id} POST:upload POST:upload-multiple GET:{id}/download DELETE:{id}')
add('sandbox','GET GET:usage GET:statistics POST:reset POST:reset/ecommerce POST:reset/movie POST:extend')
add('ecommerce','POST:checkout POST:orders/{id}/cancel POST:coupons/validate GET:products/{id}/reviews GET:products/{id}/related GET:categories/{id}/products GET:brands/{id}/products GET:orders/{id}/items GET:carts/{id}/items')
add('movie','GET:movies/trending GET:movies/popular GET:movies/latest GET:movies/featured GET:movies/top-rated GET:continue-watching')
for group,items in [('ecommerce/dashboard','summary sales revenue top-products recent-orders low-stock'),('movie/dashboard','summary views top-movies top-genres recent-movies top-rated'),('movie/movies/{id}','related reviews comments ratings trailer stream'),('random','avatar image product-image movie-poster movie-cover video trailer banner')]:
 add(group,' '.join('GET:'+i for i in items.split()))
for name in 'genres countries actors directors'.split(): add('movie/'+name+'/{id}','GET:movies')
def controller_owners():
 owners = {}
 root = Path(__file__).parent / 'src/main/java/com/shadowtools/free/features'
 for controller in root.rglob('*Controller.java'):
  source = controller.read_text()
  base = re.search(r'@RequestMapping\("([^"]+)"\)', source).group(1)
  if not base.startswith('/api/v1'):
   continue
  for mapping in re.finditer(r'@(Get|Post|Put|Patch|Delete)Mapping(?:\(([^\n]*)\))?', source):
   for tail in re.findall(r'"(/[^"]*)"', mapping.group(2) or '') or ['']:
    route = mapping.group(1).upper() + ' ' + base + tail
    if route in owners:
     raise ValueError('Duplicate controller mapping for ' + route)
    owners[route] = controller.name
 if owners.keys() != routes.keys():
  raise ValueError('Controller mappings differ from the route inventory')
 return owners

if __name__=='__main__':
 print(len(routes),len(resources),sum(resources.values()))
 Path('src/main/resources/counts.json').write_text(json.dumps(resources,indent=2))
