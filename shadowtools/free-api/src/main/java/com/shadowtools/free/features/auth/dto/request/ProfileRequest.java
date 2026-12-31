package com.shadowtools.free.features.auth.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.HashMap;
import java.util.Map;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Body of PUT and PATCH /auth/profile; any field that is not listed here is refused. */
@Data
public class ProfileRequest {

    @Size(max = 199, message = "firstName must be shorter than 200 characters")
    private String firstName;

    @Size(max = 199, message = "lastName must be shorter than 200 characters")
    private String lastName;

    @Size(max = 199, message = "address must be shorter than 200 characters")
    private String address;

    @Size(max = 199, message = "phone must be shorter than 200 characters")
    private String phone;

    @Size(max = 199, message = "gender must be shorter than 200 characters")
    private String gender;

    @Size(max = 199, message = "dateOfBirth must be shorter than 200 characters")
    private String dateOfBirth;

    /** Anything that is not a profile field lands here and fails validation. */
    @JsonIgnore
    @Size(max = 0, message = "only firstName, lastName, address, phone, gender and dateOfBirth can be changed")
    private Map<String, Object> unknown = new HashMap<>();

    @JsonAnySetter
    void unknown(String name, Object value) {
        unknown.put(name, value);
    }
}
