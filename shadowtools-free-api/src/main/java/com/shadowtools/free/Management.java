package com.shadowtools.free;
import java.time.Clock;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import jakarta.servlet.http.HttpServletRequest;
import static com.shadowtools.free.Replies.*;

@RestController
class Management {
    final Keys keys;
    final JdbcTemplate db;
    final Clock clock;
    Management(Keys keys,JdbcTemplate db,Clock clock){this.keys=keys;this.db=db;this.clock=clock;}
    Map<String,Object> policy(){
        var result=new TreeMap<String,Object>();
        db.queryForMap("select * from policy where id=1").forEach((k,v)->result.put(k.toLowerCase(Locale.ROOT),v));
        result.remove("id");return result;
    }
    @GetMapping("/internal/settings")
    Map<String,Object> read(HttpServletRequest r){
        keys.owner(r);
        return Map.of("policy",policy(),"keys",db.queryForObject("select count(*) from boxes",Long.class),
            "requests",db.queryForObject("select coalesce(sum(hits),0) from boxes",Long.class),
            "uploads",db.queryForObject("select count(*) from uploads",Long.class));
    }
    @Transactional
    @PutMapping("/internal/settings")
    public Map<String,Object> save(@RequestBody Map<String,Object> body,HttpServletRequest r){
        String actor=keys.owner(r);
        var current=policy();
        require(body.keySet().equals(current.keySet()),400,"INVALID_SETTINGS");
        current.forEach((k,v)->{
            Object value=body.get(k);
            require(v instanceof Boolean?value instanceof Boolean:value instanceof Integer i&&i>0&&i<=(k.equals("max_days")?90:1000000),400,"INVALID_SETTINGS");
            db.update("update policy set "+k+"=? where id=1",value);
        });
        db.update("insert into audit_events values(?,?,?)",actor,clock.millis(),"settings updated");
        return read(r);
    }
}
