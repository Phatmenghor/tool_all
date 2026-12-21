package com.shadowtools.free.shared.specification;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.sandbox.dto.filter.ResourceFilter;
import com.shadowtools.free.shared.dto.ApiResponse;
import com.shadowtools.free.shared.pagination.PaginationResponse;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.ResponseEntity;
import static com.shadowtools.free.exception.ApiException.require;

public class ResourceSpecification {
    public static ResponseEntity<? extends ApiResponse<?>> list(Collection<ObjectNode> values,Set<String> fields,Map<String,String[]> query,boolean all){
        var filter = new ResourceFilter();
        var rows=new ArrayList<>(values);
        Set<String> selected = filter.getFields();
        for(var entry:query.entrySet()){
            require(entry.getValue().length==1,400,"DUPLICATE_PARAMETER");
            String k=entry.getKey(),v=entry.getValue()[0];
            switch(k){
                case "page" -> filter.setPage(Integer.parseInt(v));
                case "size" -> filter.setSize(Integer.parseInt(v));
                case "sort" -> filter.setSort(v);
                case "order" -> filter.setOrder(v);
                case "fields" -> selected.addAll(List.of(v.split(",",-1)));
                case "search" -> rows.removeIf(r->r.properties().stream().noneMatch(p->p.getValue().asText().toLowerCase(Locale.ROOT).contains(v.toLowerCase(Locale.ROOT))));
                case "minPrice","maxPrice","minRating" -> {
                    String field=k.endsWith("Price")?"price":"rating";
                    require(fields.contains(field),400,"INVALID_FILTER");
                    double n=Double.parseDouble(v);
                    require(Double.isFinite(n),400,"INVALID_FILTER");
                    rows.removeIf(r->k.startsWith("min")?r.path(field).asDouble()<n:r.path(field).asDouble()>n);
                }
                case "startDate","endDate" -> {
                    java.time.LocalDate.parse(v);
                    rows.removeIf(r->{int c=r.path("createdAt").asText().split("T")[0].compareTo(v);return k.equals("startDate")?c<0:c>0;});
                }
                default -> {
                    require(fields.contains(k),400,"INVALID_FILTER");
                    rows.removeIf(r->!r.path(k).asText().equalsIgnoreCase(v));
                }
            }
        }
        int page = filter.getPage(), size = filter.getSize();
        String sort = filter.getSort(), order = filter.getOrder();
        require(fields.containsAll(selected)&&fields.contains(sort)&&Set.of("asc","desc").contains(order),400,"INVALID_FIELD");
        require(page>0&&Set.of(5,10,20,25,50,100).contains(size),400,"INVALID_PAGE");
        String field=sort;
        Comparator<ObjectNode> by=(a,b)->{
            var x=a.path(field);var y=b.path(field);
            return x.isNumber()&&y.isNumber()?x.decimalValue().compareTo(y.decimalValue()):x.asText().compareToIgnoreCase(y.asText());
        };
        rows.sort((order.equals("desc")?by.reversed():by).thenComparingLong(r->r.path("id").asLong()));
        int n=rows.size(),pages=(n+size-1)/size,start=all?0:(int)Math.min(n,(long)(page-1)*size);
        var out=rows.subList(start,all?n:Math.min(n,start+size)).stream().map(r->selected.isEmpty()?r:r.deepCopy().retain(selected)).toList();
        var result = ApiResponse.builder().success(true).code(200).message("Success").data(out);
        if (all) {
            result.total(n);
        } else {
            result.pagination(new PaginationResponse(page, size, n, pages, page == 1, page >= pages, page < pages, page > 1));
        }
        return ResponseEntity.ok(result.build());
    }
}
