package com.movie.features.auth.dto.request;

import static com.movie.features.middleware.media.constant.MediaHttp.MAX_IMAGE_PATH_LENGTH;

import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Size;

import lombok.Value;

import java.time.LocalDate;

@Value
public class ProfileUpdate {
    @Size(max = 120)
    String displayName;

    @Size(max = MAX_IMAGE_PATH_LENGTH)
    String avatarUrl;

    @Size(max = MAX_IMAGE_PATH_LENGTH)
    String coverUrl;

    @Size(max = 500)
    String description;

    @Size(max = 30)
    String phoneNumber;

    @Past LocalDate birthDate;
}
