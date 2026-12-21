package com.shadowtools.free.features.sandbox.service.impl;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;
import java.util.TreeMap;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

@Service
@RequiredArgsConstructor
public class DashboardService {
    private final SandboxAccess access;

    private final ResourceRepository repository;
    private final SeedRepository samples;

    public ResponseEntity<? extends ApiResponse<?>> dashboard(long box,String module,String metric){
        var counts=new TreeMap<String,Integer>();
        samples.resources().stream().filter(k->k.startsWith(module+"/")).forEach(k->counts.put(k.split("/")[1],repository.visible(box,k).size()));
        if(metric.equals("summary"))return ok(counts,200);
        boolean movie=module.equals("movie");
        var rows=repository.visible(box,movie?"movie/movies":"ecommerce/orders").values();
        if(metric.equals("views"))return ok(rows.stream().mapToLong(r->r.path("views").asLong()).sum(),200);
        if(metric.equals("revenue")||metric.equals("sales")){
            var sales=new TreeMap<String,Double>();
            rows.stream().filter(r->!r.path("status").asText().equals("CANCELLED")).forEach(r->sales.merge(r.path("createdAt").asText().split("T")[0],r.path("total").asDouble(),Double::sum));
            return ok(metric.equals("sales")?sales:sales.values().stream().mapToDouble(Double::doubleValue).sum(),200);
        }
        if(metric.equals("low-stock"))return ok(repository.visible(box,"ecommerce/products").values().stream().filter(r->r.path("stock").asInt()<10).toList(),200);
        if(metric.equals("top-products")||metric.equals("top-genres")){
            var rank=new HashMap<Long,Long>();
            for(var row:movie?rows:repository.visible(box,"ecommerce/order-items").values())
                rank.merge(row.path(movie?"genreId":"productId").asLong(),row.path(movie?"views":"quantity").asLong(),Long::sum);
            return ok(rank.entrySet().stream().sorted(Map.Entry.<Long,Long>comparingByValue().reversed()).limit(10).toList(),200);
        }
        return ok(rows.stream().sorted(Comparator.comparing((ObjectNode r)->metric.startsWith("recent")?r.path("createdAt").asText():String.format("%010d",r.path(metric.equals("top-rated")?"rating":"views").asInt())).reversed()).limit(10).toList(),200);
    }
    @Transactional
    public ResponseEntity<? extends ApiResponse<?>> execute(String module, String metric, HttpServletRequest request) {
        var policy = access.policy(false);
        long box = access.authorize(request, policy, module, "");
        return dashboard(box, module, metric);
    }
}
