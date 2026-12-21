package com.shadowtools.free;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.util.*;
import java.time.*;
import org.springframework.stereotype.Component;

@Component
class Samples {
    final Map<String,SortedMap<Long,ObjectNode>> data=new LinkedHashMap<>();
    final Map<String,Map<String,String>> links=new HashMap<>();
    Samples(ObjectMapper mapper) throws Exception {
        var counts=mapper.readTree(getClass().getResourceAsStream("/counts.json"));
        counts.fields().forEachRemaining(e->{
            String key=e.getKey();
            var rows=new TreeMap<Long,ObjectNode>();
            data.put(key,rows);
            links.put(key,new HashMap<>());
            for(int i=1;i<=e.getValue().asInt();i++){
                var row=mapper.createObjectNode().put("id",i).put("status","ACTIVE")
                    .put("createdAt", LocalDate.of(2026,1,1).plusDays(i%330).toString());
                rows.put((long)i,row);media(key,row,i);
                String name=List.of("Dara","Sokha","Maya","Lin","Sophia","Vanna","Chenda").get(i%7);
                String city=List.of("Kampot","Siem Reap","Tokyo","Seoul","Paris","Phnom Penh").get(i%6);
                String kind=key.substring(key.lastIndexOf('/')+1);
                row.put("name",city+" "+kind+" "+i);
                switch(kind){
                    case "roles" -> row.put("name",i==1?"Administrator":"Student").put("code",i==1?"ADMIN":"USER");
                    case "users" -> row.put("name",name+" "+i).put("username",name.toLowerCase()+i)
                        .put("email","student"+i+"@example.com").put("roleId",i==1?1:2);
                    case "products" -> row.put("name",i==1?"Wireless Headphones":city+" "+List.of("Keyboard","Phone","Notebook","Tea","Camera").get(i%5)+" "+i)
                        .put("price",i==1?100:10+i%490).put("stock",i%90);
                    case "movies" -> row.put("title","Letters from "+city+" "+i).put("year",2000+i%27)
                        .put("releaseDate",LocalDate.of(2000+i%27,1,1).plusDays(i%365).toString())
                        .put("rating",1+i%5).put("featured",i%6==0).put("views",i*17%501);
                    case "actors","directors" -> row.put("name",name+" "+city+" "+i);
                    case "ratings","reviews" -> row.put("rating",1+i%5);
                    case "orders","payments" -> row.put("total",3*(i==1?100:10+i%490));
                    case "cart-items","order-items" -> row.put("quantity",1);
                    case "coupons" -> row.put("code","SAVE"+i).put("discount",i);
                }
            }
        });
        link("users","roleId","roles");
        for(String base:data.keySet()){
            String kind=base.substring(base.lastIndexOf('/')+1);
            if(Set.of("reviews","comments","ratings","watchlists","favorites","histories","addresses","orders","carts","wishlists").contains(kind))
                link(base,"userId","users");
            if(base.startsWith("movie/") && Set.of("reviews","comments","ratings","watchlists","favorites","histories").contains(kind))
                link(base,"movieId","movie/movies");
            if(base.startsWith("ecommerce/") && Set.of("cart-items","order-items","wishlists","reviews").contains(kind))
                link(base,"productId","ecommerce/products");
        }
        for(String field:List.of("genre","country","actor","director"))
            link("movie/movies",field+"Id","movie/"+(field.equals("country")?"countries":field+"s"));
        link("ecommerce/products","categoryId","ecommerce/categories");
        link("ecommerce/products","brandId","ecommerce/brands");
        link("ecommerce/cart-items","cartId","ecommerce/carts");
        link("ecommerce/order-items","orderId","ecommerce/orders");
        link("ecommerce/payments","orderId","ecommerce/orders");
    }
    static void media(String base,ObjectNode row,long id){
        switch(base){
            case "users" -> row.put("avatar","/api/v1/random/avatar?seed="+id);
            case "movie/movies" -> row.put("poster","/api/v1/random/movie-poster?seed="+id)
                .put("video","/api/v1/movie/movies/"+id+"/stream");
            case "ecommerce/products" -> row.put("thumbnail","/api/v1/random/product-image?seed="+id);
        }
    }
    void link(String from,String field,String to){
        links.get(from).put(field,to);
        data.get(from).forEach((id,row)->{
            if(!row.has(field)){
                long ref=1+(id-1)%data.get(to).size();
                if(from.endsWith("order-items") && field.equals("productId")) ref=1+(id-1)%500;
                row.put(field,ref);
            }
        });
    }
}
