package com.shadowtools.free.features.auth.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.apikeys.service.ApiKeyService;
import com.shadowtools.free.features.auth.dto.response.PasswordResetResponse;
import com.shadowtools.free.features.auth.dto.response.TokenResponse;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.shared.dto.ApiResponse;
import java.time.Clock;
import java.util.Locale;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

@Component
@RequiredArgsConstructor
public class AuthenticationService {
    private final ObjectMapper json;
    private final JdbcTemplate db;
    private final Clock clock;
    private final ApiKeyService keys;
    private final BCryptPasswordEncoder encoder=new BCryptPasswordEncoder();
    public void password(long box,long user,String value){
        require(value.length()>=8&&value.getBytes(java.nio.charset.StandardCharsets.UTF_8).length<=72,400,"PASSWORD_LENGTH");
        clear(box,user);
        db.update("insert into credentials values(?,?,?)",box,user,encoder.encode(value));
    }
    public void clear(long box,long user){
        db.update("delete from sessions where box_id=? and user_id=?",box,user);
        db.update("delete from credentials where box_id=? and user_id=?",box,user);
    }
    void verify(long box,long user,String value){
        var matches=db.queryForList("select verification from credentials where box_id=? and user_id=?",String.class,box,user);
        require(!matches.isEmpty()&&encoder.matches(value,matches.getFirst()),401,"INVALID_LOGIN");
    }
    String issue(long box,long user,String purpose,int minutes){
        String token=keys.secret();
        db.update("insert into sessions values(?,?,?,?,?)",box,user,ApiKeyService.hash(token),purpose,clock.millis()+minutes*60000L);
        return token;
    }
    long resolve(long box,String raw,String purpose){
        require(raw!=null,401,"TOKEN_REQUIRED");
        var ids=db.queryForList("select user_id from sessions where box_id=? and digest=? and purpose=? and expires>?",Long.class,box,ApiKeyService.hash(raw),purpose,clock.millis());
        require(!ids.isEmpty(),401,"INVALID_TOKEN");
        return ids.getFirst();
    }
    public ObjectNode current(long box,String header,ResourceRepository api){
        require(header!=null&&header.startsWith("Bearer "),401,"TOKEN_REQUIRED");
        var user=api.visible(box,"users").get(resolve(box,header.substring(7),"access"));
        active(user,box,api);
        return user;
    }
    void active(ObjectNode user,long box,ResourceRepository api){
        require(user!=null&&user.path("status").asText().equals("ACTIVE"),403,"INACTIVE_USER");
        var role=api.visible(box,"roles").get(user.path("roleId").asLong());
        require(role!=null&&role.path("status").asText().equals("ACTIVE"),403,"INACTIVE_ROLE");
    }
    public ResponseEntity<? extends ApiResponse<?>> handle(ResourceRepository api,long box,String path,String header,ObjectNode body,int limit){
        var users=api.visible(box,"users");
        String email=body.path("email").asText().strip().toLowerCase(Locale.ROOT);
        String name=body.path("username").asText().strip();
        String pass=body.path("password").asText();
        var match=users.values().stream().filter(r->r.path("email").asText().equalsIgnoreCase(email)||r.path("username").asText().equalsIgnoreCase(name)).findFirst().orElse(null);
        long id;
        switch(path){
            case "auth/register" -> {
                require(match==null,409,"DUPLICATE");
                require(name.matches("[a-zA-Z0-9_-]{3,50}")&&email.matches("[^ @]+@[^ @]+[.][^ @]+")&&email.length()<200&&!body.has("roleId"),400,"INVALID_PROFILE");
                id=api.next(box);
                var user=json.createObjectNode().put("id",id).put("username",name).put("name",name).put("email",email)
                    .put("status","ACTIVE").put("roleId",2).put("createdAt",clock.instant().toString());
                password(box,id,pass);api.save(box,"users",id,user,limit);return ok(user,201);
            }
            case "auth/login" -> {
                require(match!=null,401,"INVALID_LOGIN");
                id=match.path("id").asLong();
                verify(box,id,pass);
            }
            case "auth/refresh" -> {
                String token=body.path("refreshToken").asText();
                id=resolve(box,token,"refresh");
                db.update("delete from sessions where box_id=? and digest=?",box,ApiKeyService.hash(token));
            }
            case "auth/forgot-password" -> {
                require(header==null,403,"KEY_OWNER_ONLY");
                require(match!=null,404,"USER_NOT_FOUND");
                return ok(new PasswordResetResponse(issue(box,match.path("id").asLong(),"reset",10)),200);
            }
            case "auth/reset-password" -> {
                id=resolve(box,body.path("resetToken").asText(),"reset");
                password(box,id,body.path("newPassword").asText());return ok(null,200);
            }
            default -> {
                var user=current(box,header,api).deepCopy();
                id=user.path("id").asLong();
                switch(path){
                    case "auth/logout" -> {db.update("delete from sessions where box_id=? and user_id=?",box,id);return ok(null,200);}
                    case "auth/change-password" -> {
                        verify(box,id,body.path("currentPassword").asText());
                        password(box,id,body.path("newPassword").asText());return ok(null,200);
                    }
                    case "auth/profile" -> {
                        for(var entry:body.properties()){
                            require(Set.of("firstName","lastName","address","phone","gender","dateOfBirth").contains(entry.getKey())
                                &&entry.getValue().isTextual()&&entry.getValue().asText().length()<200,400,"INVALID_PROFILE");
                        }
                        user.setAll(body);user.put("updatedAt",clock.instant().toString());
                        api.save(box,"users",id,user,limit);
                    }
                }
                return ok(user,200);
            }
        }
        active(users.get(id),box,api);
        return ok(new TokenResponse(issue(box,id,"access",15),issue(box,id,"refresh",1440)),200);
    }
}
