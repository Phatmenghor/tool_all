package com.shadowtools;

import com.shadowtools.security.SecurityUtils;
import java.net.URI;
import java.net.http.*;
import java.net.http.HttpRequest;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import jakarta.servlet.http.HttpServletRequest;

@RestController
public class FreeApiBridge {
    private final HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
    private final SecurityUtils security;
    private final String origin,token;
    public FreeApiBridge(SecurityUtils security,@Value("${FREE_INTERNAL_URL:http://localhost:8082}") String origin,
                         @Value("${FREE_BRIDGE:}") String token){
        this.security=security;this.origin=origin;this.token=token;
    }

    @RequestMapping(value={"/api/v1/api-keys","/api/v1/api-keys/**","/api/v1/admin/free-api"},
        method={RequestMethod.GET,RequestMethod.POST,RequestMethod.PUT,RequestMethod.PATCH,RequestMethod.DELETE})
    public ResponseEntity<byte[]> forward(HttpServletRequest request,@RequestBody(required=false) byte[] body){
        String actor=security.currentUserId().toString();
        String path=request.getRequestURI();
        if(path.equals("/api/v1/admin/free-api"))path="/internal/settings";
        else if(!path.matches("/api/v1/api-keys(?:/all|/[0-9]+(?:/(?:regenerate|extend|enable|disable|revoke|reset|usage|statistics))?)?"))
            return ResponseEntity.notFound().build();
        if(token.length()<32)return ResponseEntity.status(503).build();
        try{
            var req=HttpRequest.newBuilder(URI.create(origin+path)).timeout(Duration.ofSeconds(8))
                .header("X-Service-Token",token).header("X-Account",actor).header("Content-Type","application/json")
                .method(request.getMethod(),body==null?HttpRequest.BodyPublishers.noBody():HttpRequest.BodyPublishers.ofByteArray(body)).build();
            var res=client.send(req,HttpResponse.BodyHandlers.ofByteArray());
            return ResponseEntity.status(res.statusCode()).cacheControl(CacheControl.noStore()).contentType(MediaType.APPLICATION_JSON).body(res.body());
        }catch(InterruptedException e){
            Thread.currentThread().interrupt();return ResponseEntity.status(503).build();
        }catch(java.io.IOException e){return ResponseEntity.status(503).build();}
    }
}
