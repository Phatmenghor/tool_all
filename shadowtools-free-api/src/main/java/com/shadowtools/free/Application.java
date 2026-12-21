package com.shadowtools.free;
import java.time.Clock;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.web.servlet.config.annotation.*;

@SpringBootApplication
@EnableScheduling
public class Application {
    public static void main(String[] args) { SpringApplication.run(Application.class,args); }
    @Bean Clock clock(){ return Clock.systemUTC(); }
    @Bean WebMvcConfigurer cors(@org.springframework.beans.factory.annotation.Value("${FREE_ORIGIN:http://localhost:4000}") String origin){
        return new WebMvcConfigurer(){
            public void addCorsMappings(CorsRegistry r){
                for(String path:new String[]{"/api/v1/**","/v3/api-docs"})
                    r.addMapping(path).allowedOrigins(origin).allowedMethods("GET","POST","PUT","PATCH","DELETE")
                        .allowedHeaders("Authorization","Content-Type","X-API-Key").exposedHeaders("X-RateLimit-Remaining");
            }
        };
    }
}
