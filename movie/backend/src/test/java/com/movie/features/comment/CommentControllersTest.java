package com.movie.features.comment;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.movie.exception.ApiException;
import com.movie.features.comment.controller.AdminCommentController;
import com.movie.features.comment.controller.CommentController;
import com.movie.features.comment.dto.filter.PublicCommentFilter;
import com.movie.features.comment.dto.request.CommentRequest;
import com.movie.features.comment.service.CommentService;
import com.movie.support.Fake;
import com.movie.support.Mvc;

import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class CommentControllersTest {
    private static final String PUBLIC = "/api/v1/comments";
    private static final String ADMIN = "/api/v1/admin/comments";
    private final UUID id = UUID.randomUUID();
    private final Fake<CommentService> fake = Fake.of(CommentService.class);
    private final CommentService service = fake.build();
    private final MockMvc mvc = Mvc.of(new CommentController(service), new AdminCommentController(service));

    @AfterEach
    void clearPrincipal() {
        Mvc.signOut();
    }

    @Test
    void publicListingAndAuthenticatedWrites() throws Exception {
        fake.on("publicComments", args -> {
            Assertions.assertEquals(id, ((PublicCommentFilter) args[0]).getMovieId());
            return null;
        });
        status(200, Mvc.json(post(PUBLIC + "/all"), "{\"movieId\":\"" + id + "\"}"));
        Mvc.signIn();
        fake.on("create", args -> {
            Assertions.assertEquals(new CommentRequest(id, "Hello"), args[0]);
            Assertions.assertEquals(Mvc.ADMIN, args[1]);
            return null;
        });
        status(201, Mvc.json(post(PUBLIC), "{\"movie_id\":\"" + id + "\",\"content\":\"Hello\"}"));
        fake.returns("update", null);
        fake.returns("delete", null);
        status(200, Mvc.json(put(PUBLIC + "/{id}", id), "{\"content\":\"Revised\"}"));
        status(200, delete(PUBLIC + "/{id}", id));
    }

    @Test
    void adminListGetAndDelete() throws Exception {
        fake.returns("search", null);
        fake.returns("get", null);
        fake.returns("adminDelete", null);
        status(200, Mvc.json(post(ADMIN + "/all"), "{}"));
        status(200, get(ADMIN + "/{id}", id));
        status(200, delete(ADMIN + "/{id}", id));
    }

    @Test
    void invalidBodiesAreRejectedBeforeServiceCalls() throws Exception {
        status(400, Mvc.json(post(PUBLIC + "/all"), "{}"));
        status(400, Mvc.json(post(PUBLIC), "{\"content\":\"Hello\"}"));
        status(400, Mvc.json(put(PUBLIC + "/{id}", id), "{\"content\":\" \"}"));
        status(400, Mvc.json(put(PUBLIC + "/{id}", id),
                "{\"content\":\"" + "x".repeat(2001) + "\"}"));
        status(400, Mvc.json(post(ADMIN + "/all"), "{\"pageNo\":0}"));
        Assertions.assertTrue(fake.calls().isEmpty());
    }

    @Test
    void reportsForbiddenAndNotFound() throws Exception {
        fake.on("delete", args -> { throw ApiException.forbidden("Access denied"); });
        fake.on("get", args -> { throw ApiException.notFound("Comment not found"); });
        status(403, delete(PUBLIC + "/{id}", id));
        status(404, get(ADMIN + "/{id}", id));
    }

    private void status(int expected, MockHttpServletRequestBuilder request) throws Exception {
        var response = mvc.perform(request).andReturn().getResponse();
        Assertions.assertEquals(expected, response.getStatus(), response.getContentAsString());
    }
}
