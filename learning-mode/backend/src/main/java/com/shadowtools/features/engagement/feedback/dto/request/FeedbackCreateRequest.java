package com.shadowtools.features.engagement.feedback.dto.request;

import com.shadowtools.shared.constants.FeedbackConstants;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * Public form on a tool page. {@code website} is a hidden honeypot: people leave it empty, bots
 * fill it.
 */
@Data
public class FeedbackCreateRequest {

    @NotBlank
    @Size(max = 100)
    @Pattern(regexp = "^[a-z0-9-]+$", message = "Invalid tool")
    private String toolSlug;

    @Min(value = FeedbackConstants.MIN_RATING, message = "Rating is 1 to 5")
    @Max(value = FeedbackConstants.MAX_RATING, message = "Rating is 1 to 5")
    private Integer rating;

    @NotBlank(message = "Message is required")
    @Size(min = 5, max = 2000, message = "Message must be 5 to 2000 characters")
    private String message;

    @Size(max = 100, message = "Name is too long")
    private String contactName;

    @Email(message = "Enter a valid email")
    @Size(max = 255)
    private String contactEmail;

    @Size(max = 10)
    @Pattern(regexp = "^[a-zA-Z-]*$", message = "Invalid locale")
    private String locale;

    @Size(max = 200)
    private String website;
}
