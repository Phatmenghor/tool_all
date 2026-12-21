package com.shadowtools.free;
import static com.shadowtools.free.Replies.*;
import java.util.*;
import java.time.*;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.ResponseEntity;
import jakarta.servlet.http.HttpServletRequest;

@Service
class Playground {
    final Practice practice; final Keys keys; final Clock clock;
    final JdbcTemplate db;
    final Samples samples;
    final ObjectMapper json;
    Playground(Practice practice,Keys keys,Samples samples,JdbcTemplate jdbc,ObjectMapper mapper,Clock clock){
        this.practice=practice;this.keys=keys;this.samples=samples;db=jdbc;json=mapper;this.clock=clock;
    }
    SortedMap<Long,ObjectNode> visible(long box,String base){
        var rows=new TreeMap<>(samples.data.get(base));
        if(box!=0)db.query("select record_id,payload from edits where box_id=? and resource=?",rs->{
            long id=rs.getLong(1);
            if(rs.getString(2)==null)rows.remove(id);
            else try{rows.put(id,(ObjectNode)json.readTree(rs.getString(2)));}
            catch(Exception e){throw new IllegalStateException(e);}
        },box,base);
        return rows;
    }
    void save(long box,String base,long id,ObjectNode row,int limit){
        require(box>0,401,"API_KEY_REQUIRED");
        db.update("delete from edits where box_id=? and resource=? and record_id=?",box,base,id);
        require(db.queryForObject("select count(*) from edits where box_id=?",Integer.class,box)<limit,429,"RECORD_LIMIT");
        db.update("insert into edits(box_id,resource,record_id,payload) values(?,?,?,?)",box,base,id,row==null?null:row.toString());
    }
    long next(long box){
        db.update("update boxes set next_id=next_id+1 where id=?",box);
        return db.queryForObject("select next_id from boxes where id=?",Long.class,box);
    }
    static final Set<String> PUBLIC=Set.of("ecommerce/categories","ecommerce/brands","ecommerce/products","ecommerce/reviews","ecommerce/banners",
        "movie/movies","movie/genres","movie/countries","movie/actors","movie/directors","movie/ratings","movie/reviews","movie/comments","movie/banners");
    @Transactional
    public ResponseEntity<?> run(String path,long id,ObjectNode input,HttpServletRequest request){
        String method=request.getMethod();
        ObjectNode b=input==null?json.createObjectNode():input;
        require(!path.contains("{id}")||id>0,400,"INVALID_ID");
        boolean creatingKey=path.equals("api-keys")&&method.equals("POST");
        var p=db.queryForMap("select * from policy where id=1"+(creatingKey?" for update":""));
        require(!Boolean.TRUE.equals(p.get("maintenance")),503,"MAINTENANCE");
        int limit=(int)p.get("max_records"),days=(int)p.get("max_days");
        if(path.startsWith("api-keys"))return keys.manage(keys.owner(request),path,id,method,b,request,days,(int)p.get("max_keys"));
        String module=path.split("/")[0];
        require(!Boolean.FALSE.equals(p.get(module)),503,"MODULE_DISABLED");
        String base=samples.data.keySet().stream().filter(k->path.equals(k)||path.startsWith(k+"/")).findFirst().orElse("");
        long box=keys.authenticate(request.getHeader("X-API-Key"),method.equals("GET")&&PUBLIC.contains(base));
        String header=request.getHeader("Authorization");
        if(module.equals("auth"))return practice.handle(this,box,path,header,b,limit);
        if(header!=null){
            var user=practice.current(box,header,this);
            require(user.path("roleId").asLong()==1||(method.equals("GET")&&PUBLIC.contains(base)),403,"ADMIN_REQUIRED");
        }
        if(path.startsWith("sandbox")){
            if(path.equals("sandbox/reset"))keys.reset(box);
            if(path.contains("/reset"))db.update("delete from edits where box_id=? and resource like ?",box,path.endsWith("reset")?"%":path.substring(path.lastIndexOf('/')+1)+"/%");
            if(path.endsWith("/extend")){
                long old=db.queryForObject("select expires from boxes where id=?",Long.class,box);
                long end=keys.expiry(b,old,days);
                require(end>old,400,"INVALID_EXTENSION");
                db.update("update boxes set expires=? where id=?",end,box);
            }
            return ok(keys.details(box),200);
        }
        if(path.contains("/dashboard/"))return dashboard(box,module,path.substring(path.lastIndexOf('/')+1));
        if(path.equals("movie/continue-watching"))return ok(visible(box,"movie/histories").values(),200);
        if(path.equals("ecommerce/checkout"))return checkout(box,b,limit);
        var rows=visible(box,base);
        var old=rows.get(id);
        if(id!=0)require(old!=null,404,"NOT_FOUND");
        String tail=path.substring(base.length());
        if(tail.equals("/validate"))return ok(rows.values().stream().filter(r->r.path("code").asText().equals(b.path("code").asText())&&r.path("status").asText().equals("ACTIVE")).findFirst().orElseThrow(()->new Problem(404,"INVALID_COUPON")),200);
        if(tail.endsWith("/cancel")){
            require(!old.path("status").asText().equals("CANCELLED"),409,"ALREADY_CANCELLED");
            var cancelled=old.deepCopy().put("status","CANCELLED");
            save(box,base,id,cancelled,limit);return ok(cancelled,200);
        }
        Set<String> fields=new HashSet<>();
        samples.data.get(base).get(1L).fieldNames().forEachRemaining(fields::add);
        fields.addAll(List.of("description","updatedAt"));
        if(base.equals("users"))fields.addAll(List.of("firstName","lastName","phone","gender","dateOfBirth","address","avatar"));
        if(method.equals("GET")){
            if(tail.isEmpty()||tail.equals("/all"))return list(rows.values(),fields,request.getParameterMap(),!tail.isEmpty());
            if(tail.equals("/{id}"))return ok(old,200);
            if(id==0){
                String sort=switch(tail){case "/latest"->"releaseDate";case "/top-rated"->"rating";default->"views";};
                return ok(rows.values().stream().filter(r->!tail.equals("/featured")||r.path("featured").asBoolean())
                    .sorted(Comparator.comparing((ObjectNode r)->sort.equals("releaseDate")?r.path(sort).asText():String.format("%010d",r.path(sort).asInt())).reversed()).limit(20).toList(),200);
            }
            String child=tail.substring(tail.lastIndexOf('/')+1);
            if(child.equals("related")){
                String field=module.equals("movie")?"genreId":"categoryId";
                return ok(rows.values().stream().filter(r->r.path("id").asLong()!=id&&r.path(field).equals(old.path(field))).toList(),200);
            }
            String target=module+"/"+(child.equals("items")?(base.endsWith("carts")?"cart-items":"order-items"):child);
            String field=samples.links.get(target).entrySet().stream().filter(e->e.getValue().equals(base)).findFirst().orElseThrow().getKey();
            return ok(visible(box,target).values().stream().filter(r->r.path(field).asLong()==id).toList(),200);
        }
        if(method.equals("DELETE")){
            require(!((base.equals("roles")&&id<=2)||(base.equals("users")&&id==1)),409,"PROTECTED_RECORD");
            samples.links.forEach((child,links)->links.forEach((field,parent)->{
                if(parent.equals(base))require(visible(box,child).values().stream().noneMatch(r->r.path(field).asLong()==id),409,"IN_USE");
            }));
            if(base.equals("users"))practice.clear(box,id);
            if(samples.data.get(base).containsKey(id))save(box,base,id,null,limit);
            else db.update("delete from edits where box_id=? and resource=? and record_id=?",box,base,id);
            return ok(null,200);
        }
        String password=base.equals("users")?b.path("password").asText():null;
        if(base.equals("users"))b.remove("password");
        require(!b.isEmpty(),400,"BODY_REQUIRED");
        require(fields.containsAll(b.properties().stream().map(Map.Entry::getKey).toList())&&!b.has("id")&&!b.has("createdAt")&&!b.has("updatedAt"),400,"INVALID_FIELD");
        var row=method.equals("PATCH")?old.deepCopy():json.createObjectNode().put("status","ACTIVE");
        row.setAll(b);
        for(var entry:b.properties()){
            var v=entry.getValue();var expected=samples.data.get(base).get(1L).path(entry.getKey());
            require(expected.isNumber()?v.isNumber()&&Double.isFinite(v.asDouble()):expected.isBoolean()?v.isBoolean():v.isTextual()&&!v.asText().isBlank()&&v.asText().length()<=1000,400,"INVALID_VALUE");
        }
        for(var link:samples.links.get(base).entrySet()){
            var ref=row.path(link.getKey());
            require(ref.isIntegralNumber()&&ref.canConvertToLong()&&visible(box,link.getValue()).containsKey(ref.asLong()),422,"INVALID_RELATION");
        }
        if(base.endsWith("products"))require(row.has("name")&&row.path("price").asDouble()>0&&row.path("stock").isInt()&&row.path("stock").asInt()>=0,400,"INVALID_PRODUCT");
        if(base.endsWith("movies"))require(row.has("title"),400,"TITLE_REQUIRED");
        if(base.endsWith("items"))require(row.path("quantity").isInt()&&row.path("quantity").asInt()>0,400,"INVALID_QUANTITY");
        if(base.endsWith("payments")||base.endsWith("orders"))require(row.path("total").asDouble()>0,400,"INVALID_TOTAL");
        if(row.has("rating")||base.endsWith("ratings"))require(row.path("rating").asDouble()>=1&&row.path("rating").asDouble()<=5,400,"INVALID_RATING");
        if(base.equals("users")&&id==1)require(row.path("roleId").asLong()==1&&row.path("status").asText().equals("ACTIVE"),409,"LAST_ADMIN");
        if(base.equals("roles")&&id!=0&&id<=2)require(row.path("code").equals(old.path("code"))&&row.path("status").asText().equals("ACTIVE"),409,"PROTECTED_ROLE");
        for(String field:List.of("username","email","code"))if(fields.contains(field)){
            require(row.has(field),400,"REQUIRED_FIELD");
            require(rows.values().stream().noneMatch(r->r.path("id").asLong()!=id&&r.path(field).asText().equalsIgnoreCase(row.path(field).asText())),409,"DUPLICATE");
        }
        long key=id==0?next(box):id;
        String now=clock.instant().toString();
        row.put("id",key).put("createdAt",old==null?now:old.path("createdAt").asText()).put("updatedAt",now);
        Samples.media(base,row,key);
        if(password!=null&&!password.isEmpty())practice.password(box,key,password);
        save(box,base,key,row,limit);
        return ok(row,id==0?201:200);
    }
    ResponseEntity<?> checkout(long box,ObjectNode b,int limit){
        long cart=b.path("cartId").asLong();
        var carts=visible(box,"ecommerce/carts");
        require(carts.containsKey(cart),404,"CART_NOT_FOUND");
        var items=visible(box,"ecommerce/cart-items").values().stream().filter(i->i.path("cartId").asLong()==cart).toList();
        require(!items.isEmpty(),409,"EMPTY_CART");
        var products=visible(box,"ecommerce/products");
        long order=next(box);
        double total=0;
        for(var item:items){
            long product=item.path("productId").asLong();
            var copy=products.get(product).deepCopy();
            int qty=item.path("quantity").asInt(),stock=copy.path("stock").asInt();
            require(stock>=qty,409,"INSUFFICIENT_STOCK");
            total+=qty*copy.path("price").asDouble();
            products.put(product,copy.put("stock",stock-qty));
            save(box,"ecommerce/products",product,copy,limit);
            long line=next(box);
            var entry=item.deepCopy().put("orderId",order).put("id",line);
            entry.remove("cartId");
            save(box,"ecommerce/order-items",line,entry,limit);
            save(box,"ecommerce/cart-items",item.path("id").asLong(),null,limit);
        }
        var result=json.createObjectNode().put("id",order).put("total",total).put("userId",carts.get(cart).path("userId").asLong())
            .put("createdAt",clock.instant().toString()).put("status","ACTIVE");
        save(box,"ecommerce/orders",order,result,limit);
        return ok(result,201);
    }
    ResponseEntity<?> dashboard(long box,String module,String metric){
        var counts=new TreeMap<String,Integer>();
        samples.data.keySet().stream().filter(k->k.startsWith(module+"/")).forEach(k->counts.put(k.split("/")[1],visible(box,k).size()));
        if(metric.equals("summary"))return ok(counts,200);
        boolean movie=module.equals("movie");
        var rows=visible(box,movie?"movie/movies":"ecommerce/orders").values();
        if(metric.equals("views"))return ok(rows.stream().mapToLong(r->r.path("views").asLong()).sum(),200);
        if(metric.equals("revenue")||metric.equals("sales")){
            var sales=new TreeMap<String,Double>();
            rows.stream().filter(r->!r.path("status").asText().equals("CANCELLED")).forEach(r->sales.merge(r.path("createdAt").asText().split("T")[0],r.path("total").asDouble(),Double::sum));
            return ok(metric.equals("sales")?sales:sales.values().stream().mapToDouble(Double::doubleValue).sum(),200);
        }
        if(metric.equals("low-stock"))return ok(visible(box,"ecommerce/products").values().stream().filter(r->r.path("stock").asInt()<10).toList(),200);
        if(metric.equals("top-products")||metric.equals("top-genres")){
            var rank=new HashMap<Long,Long>();
            for(var row:movie?rows:visible(box,"ecommerce/order-items").values())
                rank.merge(row.path(movie?"genreId":"productId").asLong(),row.path(movie?"views":"quantity").asLong(),Long::sum);
            return ok(rank.entrySet().stream().sorted(Map.Entry.<Long,Long>comparingByValue().reversed()).limit(10).toList(),200);
        }
        return ok(rows.stream().sorted(Comparator.comparing((ObjectNode r)->metric.startsWith("recent")?r.path("createdAt").asText():String.format("%010d",r.path(metric.equals("top-rated")?"rating":"views").asInt())).reversed()).limit(10).toList(),200);
    }
}
