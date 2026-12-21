package com.shadowtools.free.features.sandbox.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.auth.service.AuthenticationService;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.shared.dto.ApiResponse;
import com.shadowtools.free.shared.mapper.ResourceMediaMapper;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

@RequiredArgsConstructor
public abstract class AbstractCrudService {
    protected final ResourceRepository repository;
    protected final AuthenticationService practice;
    protected final Clock clock;
    protected final JdbcTemplate db;
    protected final SeedRepository samples;
    protected final ObjectMapper json;

    protected ObjectNode find(long box, String resource, long id) {
        var row = repository.visible(box, resource).get(id);
        require(row != null, 404, "NOT_FOUND");
        return row;
    }

    protected ResponseEntity<? extends ApiResponse<?>> remove(String base, long id, long box, int limit) {
        find(box, base, id);
        require(id > samples.schema(base).getProtectedIdsThrough(),409,"PROTECTED_RECORD");
        samples.resources().forEach(child -> samples.schema(child).getRelations().forEach((field,parent)->{
            if(parent.equals(base))require(repository.visible(box,child).values().stream().noneMatch(r->r.path(field).asLong()==id),409,"IN_USE");
        }));
        if(base.equals("users"))practice.clear(box,id);
        if(samples.rows(base).containsKey(id))repository.save(box,base,id,null,limit);
        else db.update("delete from edits where box_id=? and resource=? and record_id=?",box,base,id);
        return ok(null,200);
    }

    protected ResponseEntity<? extends ApiResponse<?>> write(String base, long id, long box, ObjectNode b, String method, int limit) {
        var rows = repository.visible(box, base);
        var old = rows.get(id);
        if (id != 0) require(old != null, 404, "NOT_FOUND");
        Set<String> fields = samples.schema(base).getFields();
        String password=base.equals("users")?b.path("password").asText():null;
        if(base.equals("users"))b.remove("password");
        require(!b.isEmpty(),400,"BODY_REQUIRED");
        require(fields.containsAll(b.properties().stream().map(Map.Entry::getKey).toList())&&!b.has("id")&&!b.has("createdAt")&&!b.has("updatedAt"),400,"INVALID_FIELD");
        var row=method.equals("PATCH")?old.deepCopy():json.createObjectNode().put("status","ACTIVE");
        row.setAll(b);
        for(var entry:b.properties()){
            var v = entry.getValue();
            var expected = samples.schema(base).getFieldTypes().get(entry.getKey());
            require(Number.class.isAssignableFrom(expected)?v.isNumber()&&Double.isFinite(v.asDouble()):expected == Boolean.class?v.isBoolean():v.isTextual()&&!v.asText().isBlank()&&v.asText().length()<=1000,400,"INVALID_VALUE");
        }
        for(var link:samples.schema(base).getRelations().entrySet()){
            var ref=row.path(link.getKey());
            require(ref.isIntegralNumber()&&ref.canConvertToLong()&&repository.visible(box,link.getValue()).containsKey(ref.asLong()),422,"INVALID_RELATION");
        }
        for (var constraint : samples.schema(base).getConstraints()) constraint.validate(base, id, row, old);
        for(String field:List.of("username","email","code"))if(fields.contains(field)){
            require(row.has(field),400,"REQUIRED_FIELD");
            require(rows.values().stream().noneMatch(r->r.path("id").asLong()!=id&&r.path(field).asText().equalsIgnoreCase(row.path(field).asText())),409,"DUPLICATE");
        }
        long key=id==0?repository.next(box):id;
        String now=clock.instant().toString();
        row.put("id",key).put("createdAt",old==null?now:old.path("createdAt").asText()).put("updatedAt",now);
        ResourceMediaMapper.apply(base,row,key);
        if(password!=null&&!password.isEmpty())practice.password(box,key,password);
        repository.save(box,base,key,row,limit);
        return ok(row,id==0?201:200);
    }
}
