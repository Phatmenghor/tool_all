package com.shadowtools.features.engagement.feedback.specification;

import com.shadowtools.features.engagement.feedback.dto.filter.FeedbackFilterRequest;
import com.shadowtools.features.engagement.feedback.models.ToolFeedback;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

/**
 * Feedback list: not deleted, optional status / tool / read / rating, search on message, tool and
 * sender.
 */
public final class FeedbackSpecification extends BaseSpecification {
    private FeedbackSpecification() {}

    public static Specification<ToolFeedback> filter(FeedbackFilterRequest f) {
        Specification<ToolFeedback> rating =
                f.getRating() == null ? null : equalIfPresent("rating", f.getRating().shortValue());
        return BaseSpecification.<ToolFeedback>active()
                .and(equalIfPresent("status", f.getStatus()))
                .and(equalIfPresent("toolSlug", f.getToolSlug()))
                .and(equalIfPresent("isRead", f.getRead()))
                .and(rating)
                .and(
                        search(
                                f.getSearch(),
                                "message",
                                "toolName",
                                "toolSlug",
                                "contactName",
                                "contactEmail"));
    }
}
