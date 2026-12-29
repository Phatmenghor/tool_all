package com.shadowtools.features.testing.component;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.stream.Collectors;

/** UTF-8 CSV with a byte order mark (for Khmer in Excel) whose cells can never run as formulas. */
public final class TestCsv {

    private final StringBuilder out = new StringBuilder("\uFEFF");

    public void line(List<?> cells) {
        out.append(cells.stream().map(TestCsv::cell).collect(Collectors.joining(","))).append("\r\n");
    }

    public byte[] bytes() {
        return out.toString().getBytes(StandardCharsets.UTF_8);
    }

    static String cell(Object value) {
        if (value == null) return "";
        String text = value.toString();
        String start = text.stripLeading();
        boolean formula = (!start.isEmpty() && "=+-@".indexOf(start.charAt(0)) >= 0)
                || text.startsWith("\t") || text.startsWith("\r");
        if (formula) text = "'" + text;
        return "\"" + text.replace("\"", "\"\"") + "\"";
    }
}
