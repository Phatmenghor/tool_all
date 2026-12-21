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
if __name__=='__main__':
 print(len(routes),len(resources),sum(resources.values()))
 Path('src/main/resources/counts.json').write_text(json.dumps(resources,indent=2))
 code="""package com.shadowtools.free;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import io.swagger.v3.oas.annotations.Operation;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.HttpServletRequest;

@RestController
class Routes {
    private final Playground api;
    Routes(Playground api) { this.api = api; }
"""
 for route,base in routes.items():
  method,path=route.split()
  op=re.sub('[^a-zA-Z0-9]+','_',route).strip('_').lower()
  if base in ('files','random') or path.endswith(('/stream','/trailer')): continue
  idarg='@PathVariable long id, ' if '{id}' in path else ''
  body='@RequestBody(required=false) ObjectNode body, ' if method in ('POST','PUT','PATCH') else ''
  code+=f"""
    @{method.title()}Mapping("{path}")
    @Operation(operationId="{op}")
    ResponseEntity<?> {op}({idarg}{body}HttpServletRequest request) {{
        return api.run("{path[8:]}", {'id' if idarg else '0'}, {'body' if body else 'null'}, request);
    }}
"""
 Path('src/main/java/com/shadowtools/free/Routes.java').write_text(code+'}\n')
