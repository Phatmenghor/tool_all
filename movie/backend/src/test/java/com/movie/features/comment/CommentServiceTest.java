package com.movie.features.comment;

import com.movie.exception.ApiException;
import com.movie.features.auth.models.User;
import com.movie.features.auth.repository.AccountRepository;
import com.movie.features.comment.dto.filter.CommentFilter;
import com.movie.features.comment.dto.filter.PublicCommentFilter;
import com.movie.features.comment.dto.request.CommentRequest;
import com.movie.features.comment.dto.request.CommentUpdateRequest;
import com.movie.features.comment.mapper.CommentMapper;
import com.movie.features.comment.models.MovieComment;
import com.movie.features.comment.repository.MovieCommentRepository;
import com.movie.features.comment.service.impl.CommentServiceImpl;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.repository.MovieRepository;
import com.movie.security.Security;
import com.movie.shared.mapper.PaginationMapper;
import com.movie.support.Fake;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

class CommentServiceTest {
    private final Fake<MovieCommentRepository> comments = Fake.of(MovieCommentRepository.class);
    private final Fake<MovieRepository> movies = Fake.of(MovieRepository.class);
    private final Fake<AccountRepository> accounts = Fake.of(AccountRepository.class);
    private final CommentServiceImpl service = new CommentServiceImpl(
            comments.build(), movies.build(), accounts.build(), new CommentMapper(), new PaginationMapper());
    private final Movie movie = new Movie();
    private final User author = new User();
    private final MovieComment comment = new MovieComment();
    private final Security.Principal actor = new Security.Principal(17L, UUID.randomUUID());

    @BeforeEach
    void setup() {
        author.setId(UUID.randomUUID());
        author.setDisplayName("Ada");
        author.setAvatarUrl("/ada.jpg");
        movie.setId(UUID.randomUUID());
        movie.setTitle("Arrival");
        comment.setId(UUID.randomUUID());
        comment.setMovie(movie);
        comment.setUser(author);
        comment.setContent("Beautiful");
        movies.on("findByIdAndIsDeletedFalse", args ->
                movie.getId().equals(args[0]) ? Optional.of(movie) : Optional.empty());
        accounts.on("findActiveByLegacyId", args -> {
            Assertions.assertEquals(actor.getUserId(), args[0]);
            return Optional.of(author);
        });
        comments.on("findByIdAndIsDeletedFalse", args ->
                comment.getId().equals(args[0]) && !comment.getIsDeleted()
                        ? Optional.of(comment) : Optional.empty());
        comments.returns("flush", null);
    }

    @Test
    void createResolvesMovieAndAuthor() {
        comments.on("saveAndFlush", args -> args[0]);
        var response = service.create(new CommentRequest(movie.getId(), "Hello"), actor);
        Assertions.assertEquals(movie.getId(), response.getMovie_id());
        Assertions.assertEquals("Arrival", response.getMovie_title());
        Assertions.assertEquals(author.getId(), response.getUser_id());
        Assertions.assertEquals("Ada", response.getAuthor_name());
        Assertions.assertEquals("/ada.jpg", response.getAuthor_avatar());
        Assertions.assertEquals("Hello", response.getContent());
    }

    @Test
    void publicAndAdminListsMapPagedResults() {
        comments.on("findAll", args -> {
            var pageable = (Pageable) args[1];
            Assertions.assertTrue(pageable.getSort().getOrderFor("createdAt").isDescending());
            return new PageImpl<>(List.of(comment), pageable, 1);
        });
        var filter = new PublicCommentFilter();
        filter.setMovieId(movie.getId());
        Assertions.assertEquals(comment.getId(), service.publicComments(filter).getContent().get(0).getId());
        Assertions.assertEquals(1, service.search(new CommentFilter()).getTotalElements());
    }

    @Test
    void ownerCanUpdateAndDelete() {
        var updated = service.update(comment.getId(), new CommentUpdateRequest("Updated"), actor);
        Assertions.assertEquals("Updated", updated.getContent());
        service.delete(comment.getId(), actor);
        Assertions.assertTrue(comment.getIsDeleted());
    }

    private User otherUser(String role) {
        var other = new User();
        other.setId(UUID.randomUUID());
        other.setRole(role);
        accounts.returns("findActiveByLegacyId", Optional.of(other));
        return other;
    }

    @Test
    void nonOwnerNeedsModeratorRoleToDeleteAndAdminRoleToEdit() {
        var other = otherUser("USER");
        var update = new CommentUpdateRequest("Edited");
        assertStatus(403, () -> service.update(comment.getId(), update, actor));
        assertStatus(403, () -> service.delete(comment.getId(), actor));
        other.setRole("EDITOR");
        assertStatus(403, () -> service.update(comment.getId(), update, actor));
        service.delete(comment.getId(), actor);
        Assertions.assertTrue(comment.getIsDeleted());
    }

    @Test
    void adminCanEditAndModerateAnotherAuthorsComment() {
        otherUser("ADMIN");
        service.update(comment.getId(), new CommentUpdateRequest("Revised"), actor);
        Assertions.assertEquals("Revised", service.get(comment.getId()).getContent());
        Assertions.assertEquals(comment.getId(), service.adminDelete(comment.getId()).getId());
        assertStatus(404, () -> service.adminDelete(comment.getId()));
        assertStatus(404, () -> service.get(comment.getId()));
    }

    @Test
    void missingMovieAndCommentReturnNotFound() {
        var missing = UUID.randomUUID();
        assertStatus(404, () -> service.create(new CommentRequest(missing, "Hello"), actor));
        assertStatus(404, () -> service.get(missing));
        assertStatus(404, () -> service.update(missing, new CommentUpdateRequest("Hello"), actor));
        assertStatus(404, () -> service.delete(missing, actor));
    }

    private void assertStatus(int status, Runnable action) {
        var error = Assertions.assertThrows(ApiException.class, action::run);
        Assertions.assertEquals(status, error.getStatusCode().value());
    }
}
