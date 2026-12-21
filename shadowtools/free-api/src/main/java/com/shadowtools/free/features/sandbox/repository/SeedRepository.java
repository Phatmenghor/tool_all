package com.shadowtools.free.features.sandbox.repository;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.config.ResourceCatalog;
import com.shadowtools.free.features.sandbox.specification.ResourceSchema;
import com.shadowtools.free.shared.mapper.ResourceMediaMapper;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.SortedMap;
import java.util.TreeMap;
import org.springframework.stereotype.Component;

@Component
public class SeedRepository {
    private final Map<String,SortedMap<Long,ObjectNode>> data=new LinkedHashMap<>();
    private final ResourceCatalog catalog;

    public java.util.Set<String> resources() {
        return data.keySet();
    }

    public SortedMap<Long,ObjectNode> rows(String resource) {
        return data.get(resource);
    }

    public ResourceSchema schema(String base) { return catalog.get(base); }
    SeedRepository(ObjectMapper mapper, ResourceCatalog catalog) throws Exception {
        this.catalog = catalog;
        var counts=mapper.readTree(getClass().getResourceAsStream("/counts.json"));
        counts.fields().forEachRemaining(e->{
            String key=e.getKey();
            var rows=new TreeMap<Long,ObjectNode>();
            data.put(key,rows);
            for(int i=1;i<=e.getValue().asInt();i++){
                var row=mapper.createObjectNode().put("id",i).put("status","ACTIVE")
                    .put("createdAt", LocalDate.of(2026,1,1).plusDays(i%330).toString());
                rows.put((long)i,row);ResourceMediaMapper.apply(key,row,i);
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
        for (String resource : data.keySet()) {
            catalog.get(resource).getRelations().forEach((field, target) -> link(resource, field, target));
        }
    }
    void link(String from,String field,String to){
        data.get(from).forEach((id,row)->{
            if(!row.has(field)){
                long ref=1+(id-1)%data.get(to).size();
                if(from.endsWith("order-items") && field.equals("productId")) ref=1+(id-1)%500;
                row.put(field,ref);
            }
        });
    }
}
