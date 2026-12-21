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
        category.setCategoryId(1L);
        category.setName("Action");
        category.setNameKm("សកម្មភាព");
        var type = new MovieType();
        type.setMovieTypeId(2L);
        type.setName("Film");
        var group = new MovieGroup();
        group.setMovieGroupId(3L);
        group.setName("Featured");
        var movie = new Movie();
        movie.setMovieId(9L);
        movie.setId(UUID.randomUUID());
        movie.setTitle("Dune");
        movie.setRating(new BigDecimal("8.5"));
        movie.setCategory(category);
        movie.setMovieType(type);
        movie.setGroup(group);

        var response = CATALOG.movie(movie);

        assertEquals(9L, response.getId());
        assertEquals(movie.getId(), response.getPublic_id());
        assertEquals(1L, response.getCategory_id());
        assertEquals("សកម្មភាព", response.getCategory_km());
        assertEquals("Film", response.getMovie_type());
        assertEquals(3L, response.getGroup_id());
    }

    @Test
    void namedRecordsMapToSnakeCaseResponses() {
        var category = new Category();
        category.setCategoryId(4L);
        category.setName("Drama");
        category.setNameKm("ល្ខោន");
        category.setSortOrder(3);
        category.setImageUrl("/media/x");
        var response = CATALOG.category(category);
        assertEquals(4L, response.getId());
        assertEquals("ល្ខោន", response.getName_km());
        assertEquals(3, response.getSort_order());
        assertEquals("/media/x", response.getImage_url());

        var type = new MovieType();
        type.setMovieTypeId(5L);
        type.setStatus(EntityStatus.INACTIVE);
        assertEquals("INACTIVE", CATALOG.movieType(type).getStatus());
        var group = new MovieGroup();
        group.setMovieGroupId(6L);
        assertEquals(6L, CATALOG.group(group).getId());
    }

    @Test
    void updateMovieTouchesOnlyMappedFields() throws Exception {
        var movie = new Movie();
        movie.setMovieId(9L);
        var request =
                new ObjectMapper().readValue("{\"title\":\"x\",\"rating\":3}", MovieRequest.class);

        CATALOG.updateMovie(request, "Title", null, null, null, movie);

        assertEquals("Title", movie.getTitle());
        assertEquals(new BigDecimal("3"), movie.getRating());
        assertEquals(9L, movie.getMovieId());
        assertNull(movie.getCategory());
    }

    // ----- video -----

    @Test
    void videoMapperUsesTheMovieAndProviderAssociations() {
        var mapper = Mappers.getMapper(VideoMapper.class);
        var entity = VideoFixtures.source(5, 7, "DAILYMOTION");
        entity.setDurationSeconds(61);
        entity.setLastCheckedAt(Instant.EPOCH);

        var source = mapper.source(entity, "https://example.test/player");

        assertEquals(5L, source.getId());
        assertEquals(7L, source.getMovie_id());
        assertEquals("DAILYMOTION", source.getProvider());
        assertEquals("https://example.test/player", source.getEmbed_url());
        assertEquals(61, source.getDuration_seconds());
        assertEquals(Instant.EPOCH, source.getLast_checked_at());
        assertTrue(source.isEnabled());
        assertEquals(5L, mapper.playbackSource(java.util.Map.of("id", 5L)).getId());
        assertEquals(
                "DAILYMOTION",
                mapper.provider(VideoFixtures.provider(1, "DAILYMOTION", "{}")).getProvider_code());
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
