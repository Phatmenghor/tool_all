package com.shadowtools.free;
import java.time.Clock;
import java.util.*;
import jakarta.servlet.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.servlet.*;
import org.springframework.web.servlet.config.annotation.*;
import static com.shadowtools.free.Replies.*;

@Component
class Limits implements WebMvcConfigurer, HandlerInterceptor {
    final JdbcTemplate db;
    final Clock clock;
    final TransactionTemplate tx;
    Limits(JdbcTemplate db,Clock clock,TransactionTemplate tx){this.db=db;this.clock=clock;this.tx=tx;}
    public void addInterceptors(InterceptorRegistry r){r.addInterceptor(this).addPathPatterns("/api/v1/**");}
    int consume(String scope,long duration,int limit){
        long start=clock.millis()/duration*duration;
        String key=duration+"-"+scope;
        var hits=db.queryForList("select hits from counters where scope_key=? and window_start=?",Long.class,key,start);
        long next=hits.isEmpty()?1:hits.getFirst()+1;
        require(next<=limit,429,"RATE_LIMIT_EXCEEDED");
        if(next==1)db.update("insert into counters values(?,?,1)",key,start);
        else db.update("update counters set hits=? where scope_key=? and window_start=?",next,key,start);
        return limit-(int)next;
    }
    public boolean preHandle(HttpServletRequest r,HttpServletResponse response,Object handler){
        if("OPTIONS".equals(r.getMethod()))return true;
        response.setHeader("Cache-Control","no-store");
        response.setHeader("X-Content-Type-Options","nosniff");
        Integer remaining=tx.execute(status->{
            var p=db.queryForMap("select * from policy where id=1 for update");
            String key=r.getHeader("X-API-Key");
            var found=key==null?List.<Map<String,Object>>of():db.queryForList("select id,owner_id from boxes where digest=? and state='ACTIVE' and expires>?",Keys.hash(key),clock.millis());
            String scope=found.isEmpty()?"ip"+Keys.hash(r.getRemoteAddr()):"box"+found.getFirst().get("id");
            String prefix=found.isEmpty()?"guest":"key";
            int min=(int)p.get(prefix+"_minute"),day=(int)p.get(prefix+"_day");
            if(!found.isEmpty()){
                String owner="owner"+Keys.hash(found.getFirst().get("owner_id").toString());
                consume(owner,60000,min*2);consume(owner,Keys.DAY,day*2);
            }
            if(r.getRequestURI().matches(".*/(video|stream|trailer)"))consume("media"+scope,60000,(int)p.get("video_minute"));
            consume(scope,Keys.DAY,day);
            return consume(scope,60000,min);
        });
        response.setHeader("X-RateLimit-Remaining",String.valueOf(remaining));
        return true;
    }
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay=3600000)
    public void prune(){
        db.update("delete from counters where window_start<?",clock.millis()-Keys.DAY);
        db.update("delete from sessions where expires<=?",clock.millis());
    }
}
