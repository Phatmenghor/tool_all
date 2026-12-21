package com.shadowtools.free.features.media.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.apikeys.service.ApiKeyService;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Random;
import java.util.Set;
import java.util.stream.IntStream;
import javax.imageio.ImageIO;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;
import static com.shadowtools.free.shared.specification.ResourceSpecification.list;

@Service
@Transactional

@RequiredArgsConstructor
public class MediaService {
    private final ResourceRepository api;
    private final ApiKeyService keys;
    private final JdbcTemplate db;
    private final ObjectMapper json;
    long box(HttpServletRequest r,boolean guest){
        require(!db.queryForObject("select maintenance from policy where id=1",Boolean.class),503,"MAINTENANCE");
        return keys.authenticate(r.getHeader("X-API-Key"),guest);
    }
    public ResponseEntity<?> video(Long id,HttpServletRequest r){
        long box=box(r,true);
        if(id!=null){
            require(db.queryForObject("select movie from policy where id=1",Boolean.class),503,"MODULE_DISABLED");
            require(api.visible(box,"movie/movies").containsKey(id),404,"NOT_FOUND");
        }
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("video/webm")).body(new ClassPathResource("sunrise.webm"));
    }
    public ResponseEntity<?> image(Integer width,Integer height,
        int count,Integer seed,HttpServletRequest r) throws IOException{
        box(r,true);
        String path=r.getRequestURI();
        boolean portrait=path.endsWith("poster"),avatar=path.endsWith("avatar");
        int w=width==null?(portrait||avatar?240:480):width,h=height==null?(portrait?360:240):height;
        require(w>=32&&w<=1024&&h>=32&&h<=1024&&count>=1&&count<=20,400,"INVALID_DIMENSIONS");
        var rand=new Random(seed==null?keys.secret().hashCode():seed);
        if(count>1)return ok(IntStream.range(0,count).mapToObj(i->path+"?seed="+rand.nextInt()+"&width="+w+"&height="+h).toList(),200);
        var img=new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB);
        var g=img.createGraphics();
        g.setColor(Color.getHSBColor(rand.nextFloat(),.6f,.65f));g.fillRect(0,0,w,h);
        g.setColor(new Color(255,224,173));
        if(avatar){
            g.fillOval(w/3,h/6,w/3,h/3);g.fillOval(w/6,h*3/5,w*2/3,h*2/3);
        }else if(path.endsWith("product-image")){
            g.fillRoundRect(w/3,h/6,w/3,2*h/3,20,20);g.setColor(Color.DARK_GRAY);g.fillRect(w/3+8,h/6+8,w/3-16,2*h/3-25);
        }else{
            g.fillOval(w/3,h/5,w/4,w/4);g.setColor(new Color(20,46,62));g.fillPolygon(new int[]{0,w/3,w*2/3,w,w,0},new int[]{h/2,h/3,h*2/3,h/2,h,h},6);
        }
        g.dispose();return png(img);
    }
    ResponseEntity<byte[]> png(BufferedImage img)throws IOException{
        var out=new ByteArrayOutputStream();ImageIO.write(img,"png",out);
        return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).body(out.toByteArray());
    }
    ObjectNode store(long box,MultipartFile file) throws IOException{
        require(file.getSize()<=5242880,413,"FILE_TOO_LARGE");
        try(var input=ImageIO.createImageInputStream(file.getInputStream())){
            var readers=ImageIO.getImageReaders(input);
            require(readers.hasNext(),415,"IMAGE_REQUIRED");
            var reader=readers.next();
            try{
                require(Set.of("png","jpeg").contains(reader.getFormatName().toLowerCase(Locale.ROOT)),415,"UNSUPPORTED_IMAGE");
                reader.setInput(input);
                require((long)reader.getWidth(0)*reader.getHeight(0)<=4000000,413,"IMAGE_TOO_LARGE");
                byte[] bytes=png(reader.read(0)).getBody();
                require(db.queryForObject("select coalesce(sum(size_bytes),0) from uploads where box_id=?",Long.class,box)+bytes.length<=52428800,429,"STORAGE_LIMIT");
                long id=api.next(box);
                db.update("insert into uploads values(?,?,?,?,?)",box,id,"image/png",bytes.length,bytes);
                return json.createObjectNode().put("id",id).put("size",bytes.length).put("type","image/png");
            }finally{reader.dispose();}
        }catch(IOException e){throw new ApiException(415,"INVALID_IMAGE");}
    }
    public ResponseEntity<?> upload(MultipartFile file,HttpServletRequest r)throws IOException{return ok(store(box(r,false),file),201);}
    public ResponseEntity<?> multiple(MultipartFile[] files,HttpServletRequest r)throws IOException{
        long box=box(r,false);require(files.length>0&&files.length<=10,400,"FILE_COUNT");
        var result=new ArrayList<ObjectNode>();
        for(var file:files)result.add(store(box,file));
        return ok(result,201);
    }
    public ResponseEntity<?> files(Long id,HttpServletRequest r){
        long box=box(r,false);
        var rows=db.query("select id,size_bytes from uploads where box_id=? order by id",(rs,n)->json.createObjectNode().put("id",rs.getLong(1)).put("size",rs.getLong(2)).put("type","image/png"),box);
        if(id!=null)return ok(rows.stream().filter(v->v.path("id").asLong()==id).findFirst().orElseThrow(()->new ApiException(404,"NOT_FOUND")),200);
        return list(rows,Set.of("id","size","type"),r.getParameterMap(),r.getRequestURI().endsWith("/all"));
    }
    public ResponseEntity<?> download(long id,HttpServletRequest r){
        var files=db.queryForList("select content from uploads where box_id=? and id=?",byte[].class,box(r,false),id);
        require(!files.isEmpty(),404,"NOT_FOUND");
        return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).body(files.getFirst());
    }
    public ResponseEntity<?> delete(long id,HttpServletRequest r){
        require(db.update("delete from uploads where box_id=? and id=?",box(r,false),id)==1,404,"NOT_FOUND");return ok(null,200);
    }
}
