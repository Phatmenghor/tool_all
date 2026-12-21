package com.shadowtools.free.features.users.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;
import static com.shadowtools.free.shared.enums.ResourceConstraint.*;

@Getter
@Setter
@Resource(
        value = "users",
        protectedIdsThrough = 1,
        constraints = {ADMIN})
public class User extends BaseEntity {
    private String username;
    private String email;
    private String firstName;
    private String lastName;
    private String phone;
    private String gender;
    private String dateOfBirth;
    private String address;
    private String avatar;

    @Relation("roles")
    private Long roleId;
}
