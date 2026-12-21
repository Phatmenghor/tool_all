package com.movie.support;

import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/**
 * Hand-written fake for an interface: register an answer per method name; calls are recorded and an
 * unregistered call fails the test.
 */
public final class Fake<T> {
    private final Class<T> type;
    private final Map<String, Function<Object[], Object>> answers = new HashMap<>();
    private final List<String> calls = new ArrayList<>();
    private final List<Object[]> arguments = new ArrayList<>();

    private Fake(Class<T> type) {
        this.type = type;
    }

    public static <T> Fake<T> of(Class<T> type) {
        return new Fake<>(type);
    }

    /** Answers every call of {@code method} with the function result. */
    public Fake<T> on(String method, Function<Object[], Object> answer) {
        answers.put(method, answer);
        return this;
    }

    /** Answers every call of {@code method} with a constant. */
    public Fake<T> returns(String method, Object value) {
        return on(method, args -> value);
    }

    /** Method names in call order. */
    public List<String> calls() {
        return calls;
    }

    /** Arguments of the n-th recorded call. */
    public Object[] argsOf(int index) {
        return arguments.get(index);
    }

    public int count(String method) {
        return (int) calls.stream().filter(method::equals).count();
    }

    public T build() {
        InvocationHandler handler =
                (proxy, method, args) -> {
                    String name = method.getName();
                    if (method.getDeclaringClass() == Object.class) {
                        return switch (name) {
                            case "toString" -> "Fake(" + type.getSimpleName() + ")";
                            case "hashCode" -> System.identityHashCode(proxy);
                            case "equals" -> proxy == args[0];
                            default -> throw new AssertionError(name);
                        };
                    }
                    calls.add(name);
                    arguments.add(args == null ? new Object[0] : args);
                    var answer = answers.get(name);
                    if (answer == null) {
                        throw new AssertionError(
                                "Unexpected call " + type.getSimpleName() + "." + name);
                    }
                    return answer.apply(args == null ? new Object[0] : args);
                };
        return type.cast(
                Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type}, handler));
    }
}
