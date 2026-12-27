package com.shadowtools.features.masterdata.component;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.features.masterdata.models.ToolCategory;
import com.shadowtools.features.masterdata.models.ToolCategoryLink;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.repository.ToolCategoryLinkRepository;
import com.shadowtools.features.masterdata.repository.ToolCategoryRepository;
import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Loads the whole category hierarchy once (a few dozen rows) and derives paths and tool counts from
 * the live tools and links, so counts can never go stale.
 */
@Component
@RequiredArgsConstructor
public class CategoryTree {

    public static final int MAX_LEVEL = 2;

    private final ToolCategoryRepository categoryRepository;
    private final ToolDefinitionRepository toolRepository;
    private final ToolCategoryLinkRepository linkRepository;
    private final ToolUsability toolUsability;

    private record Counted(String stamp, Map<UUID, int[]> counts) {}

    private volatile Counted counted;

    /** Builds a snapshot inside the caller's transaction. */
    public Snapshot load() {
        List<ToolCategory> all = categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc();
        Map<UUID, ToolCategory> byId = new HashMap<>();
        Map<String, ToolCategory> bySlug = new HashMap<>();
        for (ToolCategory c : all) {
            byId.put(c.getId(), c);
            bySlug.put(c.getSlug(), c);
        }
        Map<UUID, List<ToolCategory>> children = new HashMap<>();
        List<ToolCategory> roots = new ArrayList<>();
        for (ToolCategory c : all) {
            UUID parentId = c.getParent() == null ? null : c.getParent().getId();
            if (parentId == null || !byId.containsKey(parentId)) {
                roots.add(c);
            } else {
                children.computeIfAbsent(parentId, k -> new ArrayList<>()).add(c);
            }
        }
        Comparator<ToolCategory> order =
                Comparator.comparing(ToolCategory::getSortOrder).thenComparing(ToolCategory::getName);
        roots.sort(order);
        children.values().forEach(l -> l.sort(order));
        Snapshot s = new Snapshot(byId, bySlug, children, roots);
        String stamp = stamp(all);
        Counted last = counted;
        if (last != null && last.stamp().equals(stamp)) {
            s.counts.putAll(last.counts());
        } else {
            // Reads every tool row, so only after something actually changed.
            s.countTools(
                    toolRepository.findAllActive(),
                    linkRepository.findByIsDeletedFalse(),
                    toolUsability);
            counted = new Counted(stamp, Map.copyOf(s.counts));
        }
        return s;
    }

    /** Fingerprint of everything the counts depend on; read from the database, so instances agree. */
    private String stamp(List<ToolCategory> all) {
        StringBuilder out = new StringBuilder();
        for (ToolCategory c : all) {
            out.append(c.getId()).append(c.getUpdatedAt()).append(c.getStatus()).append(';');
        }
        for (Object[] row : toolRepository.changeStamp()) out.append(Arrays.toString(row));
        for (Object[] row : linkRepository.changeStamp()) out.append(Arrays.toString(row));
        return out.toString();
    }

    /** Immutable view of the hierarchy and its counts. */
    public static final class Snapshot {
        private final Map<UUID, ToolCategory> byId;
        private final Map<String, ToolCategory> bySlug;
        private final Map<UUID, List<ToolCategory>> children;
        private final List<ToolCategory> roots;
        /** Per node: [0] active tools in the subtree, [1] usable in the subtree, [2] usable direct. */
        private final Map<UUID, int[]> counts = new HashMap<>();

        Snapshot(
                Map<UUID, ToolCategory> byId,
                Map<String, ToolCategory> bySlug,
                Map<UUID, List<ToolCategory>> children,
                List<ToolCategory> roots) {
            this.byId = byId;
            this.bySlug = bySlug;
            this.children = children;
            this.roots = roots;
        }

        void countTools(
                List<ToolDefinition> tools, List<ToolCategoryLink> links, ToolUsability usability) {
            Map<UUID, List<UUID>> linkedNodes = new HashMap<>();
            for (ToolCategoryLink l : links) {
                linkedNodes
                        .computeIfAbsent(l.getTool().getId(), k -> new ArrayList<>())
                        .add(l.getCategory().getId());
            }
            for (ToolDefinition t : tools) {
                boolean usable = usability.isPubliclyConfigured(t);
                Set<UUID> nodes = new HashSet<>();
                addWithAncestors(nodes, t.getCategory().getId());
                addWithAncestors(nodes, t.getSubcategory().getId());
                UUID primary = t.getSubcategory().getId();
                if (t.getGroup() != null) {
                    addWithAncestors(nodes, t.getGroup().getId());
                    primary = t.getGroup().getId();
                }
                for (UUID l : linkedNodes.getOrDefault(t.getId(), List.of())) {
                    addWithAncestors(nodes, l);
                }
                for (UUID n : nodes) {
                    int[] k = counts.computeIfAbsent(n, x -> new int[3]);
                    k[0]++;
                    if (usable) k[1]++;
                }
                if (usable) counts.computeIfAbsent(primary, x -> new int[3])[2]++;
            }
        }

        private void addWithAncestors(Set<UUID> out, UUID id) {
            ToolCategory c = byId.get(id);
            while (c != null && out.add(c.getId())) {
                c = c.getParent() == null ? null : byId.get(c.getParent().getId());
            }
        }

        public List<ToolCategory> roots() {
            return Collections.unmodifiableList(roots);
        }

        public List<ToolCategory> children(UUID id) {
            return children.getOrDefault(id, List.of());
        }

        public ToolCategory byId(UUID id) {
            return byId.get(id);
        }

        public ToolCategory bySlug(String slug) {
            return bySlug.get(slug);
        }

        public int[] counts(UUID id) {
            return counts.getOrDefault(id, new int[3]);
        }

        public ToolCategory parentOf(ToolCategory c) {
            return c.getParent() == null ? null : byId.get(c.getParent().getId());
        }

        /** Nodes from the top category down to {@code c}. */
        public List<ToolCategory> chain(ToolCategory c) {
            List<ToolCategory> out = new ArrayList<>();
            ToolCategory cur = c;
            while (cur != null && out.size() <= MAX_LEVEL + 1) {
                out.add(0, cur);
                cur = parentOf(cur);
            }
            return out;
        }

        public String path(ToolCategory c) {
            return String.join("/", chain(c).stream().map(ToolCategory::getSlug).toList());
        }

        /** The node's own id plus every descendant. */
        public Set<UUID> subtreeIds(UUID id) {
            Set<UUID> out = new LinkedHashSet<>();
            collect(id, out);
            return out;
        }

        private void collect(UUID id, Set<UUID> out) {
            if (!out.add(id)) return;
            for (ToolCategory c : children(id)) collect(c.getId(), out);
        }

        /** Depth of the subtree below {@code id} (0 = no children). */
        public int heightBelow(UUID id) {
            int h = 0;
            for (ToolCategory c : children(id)) h = Math.max(h, 1 + heightBelow(c.getId()));
            return h;
        }

        /** False when the node or one of its ancestors is disabled. */
        public boolean isEnabled(ToolCategory c) {
            for (ToolCategory n : chain(c)) {
                if (n.getStatus() == CategoryStatus.DISABLED) return false;
            }
            return true;
        }
    }
}
