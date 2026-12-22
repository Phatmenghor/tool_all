package com.movie.shared;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.features.auth.dto.request.RoleRequest;
import com.movie.features.auth.mapper.RoleMapper;
import com.movie.features.auth.mapper.UserMapper;
import com.movie.features.auth.mapper.UserResponseAssembler;
import com.movie.features.auth.models.Role;
import com.movie.features.masterdata.dto.request.MovieRequest;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.Category;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.models.MovieGroup;
import com.movie.features.masterdata.models.MovieType;
import com.movie.features.video.mapper.VideoMapper;
import com.movie.shared.enums.EntityStatus;
import com.movie.shared.mapper.PaginationMapper;
import com.movie.shared.mapper.SqlValueMapper;
import com.movie.support.VideoFixtures;

import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** MapStruct mappers, the user assembler, SQL value conversion and pagination mapping. */
class MappersTest {
    private static final CatalogMapper CATALOG = Mappers.getMapper(CatalogMapper.class);
    private final UserResponseAssembler assembler =
            new UserResponseAssembler(new ObjectMapper(), Mappers.getMapper(UserMapper.class));

    private static Map<String, Object> userRow(
            String displayName, String role, boolean enabled, String profile) {
        var row = new HashMap<String, Object>();
        row.put("public_id", UUID.randomUUID());
        row.put("email", "jane.doe@movie.local");
        row.put("display_name", displayName);
        row.put("role", role);
        row.put("role_name", "Role name");
        row.put("status", enabled ? "ACTIVE" : "INACTIVE");
        row.put("profile", profile);
        row.put("last_login_at", Timestamp.from(Instant.EPOCH));
        row.put("created_at", Timestamp.from(Instant.EPOCH));
        row.put("updated_at", Timestamp.from(Instant.EPOCH));
        row.put("created_by", "1");
        row.put("updated_by", "2");
        return row;
    }

    // ----- users -----

    @Test
    void userAssemblerCombinesRowAndProfileJson() {
        var json =
                "{\"description\":\"Hi\",\"phoneNumber\":\"+855"
                        + " 1\",\"birthDate\":\"1990-01-02\"}";

        var row = userRow("Jane", "EDITOR", true, json);
        row.put("avatar_url", "/a");
        row.put("cover_url", "/c");
        var user = assembler.toResponse(row);

        assertEquals("Jane", user.getDisplayName());
        assertEquals(EntityStatus.ACTIVE, user.getStatus());
        assertTrue(user.isAdminAccess() && user.isHasPassword());
        assertEquals("LOCAL", user.getAuthProvider());
        assertEquals("Role name", user.getRoleName());
        assertEquals(Instant.EPOCH, user.getLastLoginAt());
        assertEquals("Hi", user.getDescription());
        assertEquals("1990-01-02", user.getBirthDate());
        assertEquals("/a", user.getAvatarUrl());
        assertEquals("/c", user.getCoverUrl());
    }

    @Test
    void userAssemblerDerivesNameStatusAndAdminAccess() {
        var disabled = assembler.toResponse(userRow(null, "ADMIN", false, "{}"));
        assertEquals("jane.doe", disabled.getDisplayName());
        assertEquals(EntityStatus.INACTIVE, disabled.getStatus());
        assertFalse(disabled.isAdminAccess());
        assertNull(disabled.getAvatarUrl());

        assertFalse(assembler.toResponse(userRow("V", "VIEWER", true, "{}")).isAdminAccess());
    }

    @Test
    void userAssemblerRejectsCorruptProfiles() {
        assertThrows(
                IllegalStateException.class,
                () -> assembler.toResponse(userRow("J", "ADMIN", true, "{not json")));
    }

    // ----- roles -----

    @Test
    void roleMapperCreatesAndUpdatesFromRequests() {
        var mapper = Mappers.getMapper(RoleMapper.class);
        var role =
                mapper.toEntity(
                        new RoleRequest("ignored", "Editors", "Edit things"), "EDITORS", "7");

        assertEquals("EDITORS", role.getCode());
        assertEquals("Editors", role.getName());
        assertEquals("7", role.getCreatedBy());
        assertEquals("7", role.getUpdatedBy());

        mapper.updateEntity(new RoleRequest(null, "Renamed", null), "8", role);
        assertEquals("Renamed", role.getName());
        assertNull(role.getDescription());
        assertEquals("EDITORS", role.getCode());
        assertEquals("8", role.getUpdatedBy());
        assertEquals("7", role.getCreatedBy());
    }

    @Test
    void roleMapperConvertsToResponse() {
        var role = new Role();
        role.setId(UUID.randomUUID());
        role.setCode("EDITOR");
        role.setName("Editor");
        role.setCreatedAt(LocalDateTime.of(2026, 1, 1, 0, 0));

        var response = Mappers.getMapper(RoleMapper.class).toResponse(role);

        assertEquals(role.getId(), response.getId());
        assertEquals(Instant.parse("2026-01-01T00:00:00Z"), response.getCreatedAt());
        assertNull(response.getUpdatedAt());
        assertNull(Mappers.getMapper(RoleMapper.class).toInstant(null));
    }

    // ----- catalog -----

    @Test
    void movieMapsAssociationsToFlatFields() {
        var category = new Category();
        category.setId(UUID.randomUUID());
        category.setName("Action");
        category.setNameKm("សកម្មភាព");
        var type = new MovieType();
        type.setId(UUID.randomUUID());
        type.setName("Film");
        var group = new MovieGroup();
        group.setId(UUID.randomUUID());
        group.setName("Featured");
        var movie = new Movie();
        movie.setId(UUID.randomUUID());
        movie.setTitle("Dune");
        movie.setRating(new BigDecimal("8.5"));
        movie.setThumbnailUrl("/media/movie/2026-12/00000000-0000-0000-0000-000000000001");
        movie.setProvider("DAILYMOTION");
        movie.setVideoUrl("https://www.dailymotion.com/video/x8abcde");
        movie.setEmbedUrl("https://www.dailymotion.com/embed/video/x8abcde");
        movie.setExternalVideoId("x8abcde");
        movie.setDurationSeconds(120);
        movie.setCategory(category);
        movie.setMovieType(type);
        movie.setGroup(group);

        var response = CATALOG.movie(movie);

        assertEquals(movie.getId(), response.getId());
        assertEquals(category.getId(), response.getCategory_id());
        assertEquals("សកម្មភាព", response.getCategory_km());
        assertEquals("Film", response.getMovie_type());
        assertEquals(group.getId(), response.getGroup_id());
        assertEquals(movie.getThumbnailUrl(), response.getThumbnail_url());
        assertEquals("DAILYMOTION", response.getProvider());
        assertEquals(movie.getEmbedUrl(), response.getEmbed_url());
        assertEquals("x8abcde", response.getExternal_video_id());
        assertEquals(120, response.getDuration_seconds());
    }

    @Test
    void namedRecordsMapToSnakeCaseResponses() {
        var category = new Category();
        category.setId(UUID.randomUUID());
        category.setName("Drama");
        category.setNameKm("ល្ខោន");
        category.setSortOrder(3);
        category.setImageUrl("/media/x");
        var response = CATALOG.category(category);
        assertEquals(category.getId(), response.getId());
        assertEquals("ល្ខោន", response.getName_km());
        assertEquals(3, response.getSort_order());
        assertEquals("/media/x", response.getImage_url());

        var type = new MovieType();
        type.setId(UUID.randomUUID());
        type.setStatus(EntityStatus.INACTIVE);
        assertEquals("INACTIVE", CATALOG.movieType(type).getStatus());
        var group = new MovieGroup();
        group.setId(UUID.randomUUID());
        assertEquals(group.getId(), CATALOG.group(group).getId());
    }

    @Test
    void updateMovieTouchesOnlyMappedFields() throws Exception {
        var movie = new Movie();
        var id = UUID.randomUUID();
        movie.setId(id);
        var request =
                new ObjectMapper().readValue("{\"title\":\"x\",\"rating\":3}", MovieRequest.class);

        CATALOG.updateMovie(request, "Title", null, null, null, movie);

        assertEquals("Title", movie.getTitle());
        assertEquals(new BigDecimal("3"), movie.getRating());
        assertEquals(id, movie.getId());
        assertNull(movie.getCategory());
    }

    // ----- video -----

    @Test
    void videoMapperMapsProviders() {
        var mapper = Mappers.getMapper(VideoMapper.class);
        var id = UUID.randomUUID();

        var provider = mapper.provider(VideoFixtures.provider(id, "DAILYMOTION", "{}"));

        assertEquals(id, provider.getId());
        assertEquals("DAILYMOTION", provider.getProvider_code());
    }

    // ----- SQL values and pagination -----

    @Test
    void sqlValueMapperConvertsTimestampsAndNumbers() {
        var instant = Instant.parse("2026-01-01T00:00:00Z");

        assertEquals(instant, SqlValueMapper.instant(Timestamp.from(instant)));
        assertEquals(instant, SqlValueMapper.instant(instant));
        assertEquals(
                instant,
                SqlValueMapper.instant(OffsetDateTime.ofInstant(instant, ZoneOffset.ofHours(7))));
        assertEquals(instant, SqlValueMapper.instant(LocalDateTime.of(2026, 1, 1, 0, 0)));
        assertNull(SqlValueMapper.instant(null));
        assertThrows(IllegalArgumentException.class, () -> SqlValueMapper.instant("2026"));
        assertEquals(5, SqlValueMapper.integer(5L));
        assertNull(SqlValueMapper.integer(null));
        assertEquals(7L, SqlValueMapper.longNumber(7));
        assertNull(SqlValueMapper.longNumber(null));
        assertEquals(List.of("a"), SqlValueMapper.strings(List.of("a")));
        assertNull(SqlValueMapper.strings(null));
        assertEquals("t", SqlValueMapper.text("t"));
        assertTrue(SqlValueMapper.bool(true));
        assertTrue(SqlValueMapper.hasValue(1));
        assertFalse(SqlValueMapper.hasValue(null));
    }

    @Test
    void paginationMapperIsOneBased() {
        var page = new PageImpl<>(List.of(1, 2), PageRequest.of(1, 2), 5);
        var mapper = new PaginationMapper();

        var plain = mapper.toPaginationResponse(page);
        var mapped = mapper.toPaginationResponse(page, List.of("a", "b"));

        assertEquals(2, plain.getPageNo());
        assertEquals(3, plain.getTotalPages());
        assertEquals(5, plain.getTotalElements());
        assertTrue(plain.isHasNext() && plain.isHasPrevious());
        assertFalse(plain.isFirst() || plain.isLast());
        assertEquals(List.of("a", "b"), mapped.getContent());
    }
}
