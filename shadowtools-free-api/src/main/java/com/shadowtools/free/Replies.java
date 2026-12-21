package com.shadowtools.free;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import com.fasterxml.jackson.databind.node.*;

@RestControllerAdvice
class Replies {
    static class Problem extends RuntimeException {
        final int status;
        Problem(int status,String code){super(code);this.status=status;}
    }
    static void require(boolean ok,int status,String error){if(!ok) throw new Problem(status,error);}
    @ExceptionHandler(Problem.class)
    ResponseEntity<?> error(Problem e){
        return ResponseEntity.status(e.status).body(Map.of("success",false,"code",e.status,"errorCode",e.getMessage(),
            "message",e.getMessage().replace('_',' ').toLowerCase(Locale.ROOT)));
    }
    @ExceptionHandler({IllegalArgumentException.class,org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class,
        org.springframework.http.converter.HttpMessageNotReadableException.class,java.time.DateTimeException.class})
    ResponseEntity<?> invalid(){return error(new Problem(400,"INVALID_INPUT"));}
    static ResponseEntity<?> ok(Object value,int code){
        var result=new LinkedHashMap<String,Object>();
        result.put("success",true); result.put("code",code);result.put("message",code==201?"Created":"Success");result.put("data",value);
        return ResponseEntity.status(code).body(result);
    }
    static ResponseEntity<?> list(Collection<ObjectNode> values,Set<String> fields,Map<String,String[]> query,boolean all){
        String sort="id",order="asc";
        int page=1,size=10;
        var rows=new ArrayList<>(values);
        Set<String> selected=new HashSet<>();
        for(var entry:query.entrySet()){
            require(entry.getValue().length==1,400,"DUPLICATE_PARAMETER");
            String k=entry.getKey(),v=entry.getValue()[0];
            switch(k){
                case "page" -> page=Integer.parseInt(v);
                case "size" -> size=Integer.parseInt(v);
                case "sort" -> sort=v;
                case "order" -> order=v;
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
        return ResponseEntity.ok(Map.of("success",true,"code",200,"message","Success","data",out,all?"total":"pagination",
            all?n:Map.of("page",page,"size",size,"totalElements",n,"totalPages",pages,"first",page==1,"last",page>=pages,"hasNext",page<pages,"hasPrevious",page>1)));
    }
}
