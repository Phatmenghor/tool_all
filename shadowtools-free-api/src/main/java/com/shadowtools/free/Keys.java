package com.shadowtools.free;
import static com.shadowtools.free.Replies.*;
import java.time.*;
import java.security.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.http.ResponseEntity;
import jakarta.servlet.http.HttpServletRequest;

@Component
class Keys {
    final JdbcTemplate db;
    final Clock clock;
    final ObjectMapper json;
    final String bridge;
    final SecureRandom random=new SecureRandom();
    static final long DAY=86400000;
    Keys(JdbcTemplate db,Clock clock,ObjectMapper json,@org.springframework.beans.factory.annotation.Value("${FREE_BRIDGE:}") String bridge){
        this.db=db;this.clock=clock;this.json=json;this.bridge=bridge;
    }
    static String hash(String s){
        try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));}
        catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}
    }
    String secret(){
        byte[] bytes=new byte[32];random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
    String owner(HttpServletRequest r){
        String token=r.getHeader("X-Service-Token"),owner=r.getHeader("X-Account");
        require(bridge.length()>=32&&token!=null&&MessageDigest.isEqual(bridge.getBytes(StandardCharsets.UTF_8),token.getBytes(StandardCharsets.UTF_8))
            &&owner!=null&&!owner.isBlank(),401,"ACCOUNT_REQUIRED");
        return owner;
    }
    long authenticate(String key,boolean guest){
        if(key==null){require(guest,401,"API_KEY_REQUIRED");return 0;}
        var ids=db.queryForList("select id from boxes where digest=? for update",Long.class,hash(key));
        require(!ids.isEmpty(),401,"INVALID_API_KEY");
        long id=ids.getFirst();
        var box=details(id);
        require(!box.path("status").asText().equals("EXPIRED"),401,"API_KEY_EXPIRED");
        require(Set.of("ACTIVE","EXPIRING_SOON").contains(box.path("status").asText()),401,"API_KEY_INACTIVE");
        db.update("update boxes set hits=hits+1,last_used=? where id=?",clock.millis(),id);
        return id;
    }
    ObjectNode details(long id){
        return db.queryForObject("select * from boxes where id=?",(rs,n)->{
            long remaining=rs.getLong("expires")-clock.millis();
            String state=rs.getString("state");
            if(remaining<=0)state="EXPIRED";
            else if(state.equals("ACTIVE")&&remaining<=3*DAY)state="EXPIRING_SOON";
            return json.createObjectNode().put("id",id).put("name",rs.getString("label")).put("description",rs.getString("description"))
                .put("status",state).put("maskedKey","****"+rs.getString("suffix")).put("totalRequests",rs.getLong("hits"))
                .put("createdAt",Instant.ofEpochMilli(rs.getLong("created_at")).toString())
                .put("lastUsed",rs.getObject("last_used")==null?null:Instant.ofEpochMilli(rs.getLong("last_used")).toString())
                .put("expiresAt",Instant.ofEpochMilli(rs.getLong("expires")).toString()).put("remainingHours",Math.max(0,remaining/3600000))
                .put("records",db.queryForObject("select count(*) from edits where box_id=?",Integer.class,id).intValue());
        },id);
    }
    void reset(long id){
        for(String table:List.of("credentials","sessions","uploads","edits"))
            db.update("delete from "+table+" where box_id=?",id);
    }
    long expiry(ObjectNode b,long start,int max){
        long now=clock.millis();
        int days=b.path("extendDays").asInt(b.path("retentionDays").asInt(7));
        long end=b.has("expiresAt")?Instant.parse(b.path("expiresAt").asText()).toEpochMilli():start+days*DAY;
        require(end>now&&end<=now+max*DAY&&days>0,400,"INVALID_EXPIRY");
        return end;
    }
    ResponseEntity<?> manage(String owner,String path,long id,String method,ObjectNode b,HttpServletRequest r,int maxDays,int maxKeys){
        long now=clock.millis();
        var ids=db.queryForList("select id from boxes where owner_id=? order by id for update",Long.class,owner);
        boolean create=method.equals("POST")&&path.equals("api-keys");
        if(!path.contains("{id}")&&!create)
            return list(ids.stream().map(this::details).toList(),Set.of("id","name","status","createdAt","expiresAt"),r.getParameterMap(),path.endsWith("/all"));
        String name=b.path("name").asText("").strip(),desc=b.path("description").asText("");
        require(name.length()<=100&&desc.length()<=500,400,"INVALID_KEY_DETAILS");
        if(create){
            require(!name.isEmpty(),400,"NAME_REQUIRED");
            require(db.queryForObject("select count(*) from boxes where owner_id=? and expires>? and state<>'REVOKED'",Integer.class,owner,now)<maxKeys,429,"KEY_LIMIT");
            String secret=secret();
            db.update("insert into boxes(owner_id,digest,suffix,label,description,state,created_at,expires) values(?,?,?,?,?,?,?,?)",
                owner,hash(secret),secret.substring(37),name,desc,b.path("status").asText().equals("DISABLED")?"DISABLED":"ACTIVE",now,expiry(b,now,maxDays));
            return ok(details(db.queryForObject("select id from boxes where digest=?",Long.class,hash(secret))).put("secret",secret),201);
        }
        require(ids.contains(id),404,"KEY_NOT_FOUND");
        if(method.equals("GET"))return ok(details(id),200);
        if(method.equals("DELETE")){db.update("delete from boxes where id=? and owner_id=?",id,owner);return ok(null,200);}
        ObjectNode box=details(id);
        require(!Set.of("EXPIRED","REVOKED").contains(box.path("status").asText()),409,"KEY_INACTIVE");
        switch(path.substring(path.lastIndexOf('/')+1)){
            case "enable","disable","revoke" -> db.update("update boxes set state=? where id=?",path.endsWith("enable")?"ACTIVE":path.endsWith("disable")?"DISABLED":"REVOKED",id);
            case "regenerate" -> {
                String secret=secret();
                db.update("update boxes set digest=?,suffix=? where id=?",hash(secret),secret.substring(37),id);
                return ok(details(id).put("secret",secret),200);
            }
            case "reset" -> reset(id);
            default -> {
                if(b.has("name")||method.equals("PUT"))require(!name.isEmpty(),400,"NAME_REQUIRED");
                long old=Instant.parse(box.path("expiresAt").asText()).toEpochMilli();
                long end=path.endsWith("extend")?expiry(b,old,maxDays):b.has("expiresAt")||b.has("retentionDays")?expiry(b,now,maxDays):old;
                require(end>=old||b.path("confirmShorten").asBoolean(),409,"CONFIRM_SHORTEN");
                db.update("update boxes set label=?,description=?,expires=? where id=?",b.path("name").asText(box.path("name").asText()),
                    b.path("description").asText(box.path("description").asText()),end,id);
            }
        }
        return ok(details(id),200);
    }
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay=60000)
    @org.springframework.transaction.annotation.Transactional
    public void cleanup(){
        for(long id:db.queryForList("select id from boxes where expires<=? for update",Long.class,clock.millis()))
            reset(id);
    }
}
