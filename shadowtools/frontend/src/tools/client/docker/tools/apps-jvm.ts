/* Application Dockerfile definitions: Java, Spring Boot, Maven, Gradle, Kotlin, Quarkus, Micronaut and Tomcat. */
import { ign, pathArg, type AppDef, type Ctx } from "../core/c-apps";
import { bo, invalid, se, tx } from "../core/c-kit";

const wget = ({ port, path }: { port: number; path: string }) => `wget -q --spider http://127.0.0.1:${port}${path} || exit 1`;
const buildOpt = se(
  "buildTool",
  ["maven", "gradle"],
  "maven",
  "Build tool used in the build stage.",
  "ឧបករណ៍ build ដែលប្រើក្នុងដំណាក់កាល build។",
);
const jarOpt = (def: string) =>
  tx("jarPath", def, "Path of the built jar (a glob must match exactly one file).", "ផ្លូវ jar ដែលបាន build (glob ត្រូវផ្គូផ្គងឯកសារតែមួយ)។");
const JAVA_OPTS = '"-XX:MaxRAMPercentage=75.0"';

/** Build stage for Maven or Gradle with a BuildKit cache; returns the stage lines. */
export function buildStage(c: Ctx, tool: string, target: string, task = "bootJar"): string[] {
  if (tool === "gradle")
    return [
      `FROM gradle:8-jdk${c.v} AS build`,
      "WORKDIR /src",
      "COPY . .",
      `RUN --mount=type=cache,target=/home/gradle/.gradle gradle --no-daemon ${task} -x test`,
      "",
      `# ${target}`,
    ];
  return [
    `FROM maven:3.9-eclipse-temurin-${c.v} AS build`,
    "WORKDIR /src",
    "COPY pom.xml ./",
    "RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline",
    "COPY src ./src",
    "RUN --mount=type=cache,target=/root/.m2 mvn -B -q package -DskipTests",
    "",
    `# ${target}`,
  ];
}
const user = ["RUN addgroup -S -g 10001 app && adduser -S -u 10001 -G app -H app"];

function jarImage(c: Ctx, tool: string, jar: string, task = "bootJar", env: string[] = []): string[] {
  return [
    ...buildStage(c, tool, "Runtime stage: JRE only, non-root.", task),
    `FROM eclipse-temurin:${c.v}-jre-alpine`,
    ...user,
    "WORKDIR /app",
    `COPY --from=build --chown=app:app /src/${pathArg(jar, "jarPath")} /app/app.jar`,
    ...env,
    "USER 10001:10001",
    `EXPOSE ${c.port}`,
    `ENTRYPOINT ["java", ${JAVA_OPTS}, "-jar", "/app/app.jar"]`,
  ];
}
const ignJava = ign("common", "java");

const java: AppDef = {
  slug: "java-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Java",
  label: "Java",
  khLabel: "Java",
  what: [
    "a Java application packaged as a jar, built with Maven or Gradle and run on a JRE-only image",
    "កម្មវិធី Java ដែលវេចខ្ចប់ជា jar build ជាមួយ Maven ឬ Gradle ហើយដំណើរការលើ image JRE តែប៉ុណ្ណោះ",
  ],
  version: "21",
  port: 8080,
  hcCmd: wget,
  extras: [buildOpt, jarOpt("target/*.jar")],
  ignore: ignJava,
  gen: (c) => jarImage(c, c.sel("buildTool", ["maven", "gradle"], "maven"), c.str("jarPath", "target/*.jar"), "jar"),
  samples: [{}, { buildTool: "gradle", jarPath: "build/libs/app.jar", version: "17", port: 9090 }],
  related: ["maven-dockerfile-generator", "gradle-dockerfile-generator", "spring-boot-dockerfile-generator"],
};

const springBoot: AppDef = {
  slug: "spring-boot-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Spring Boot",
  label: "Spring Boot",
  khLabel: "Spring Boot",
  what: [
    "a Spring Boot application with an optional layered jar so dependencies are cached separately from your code",
    "កម្មវិធី Spring Boot ជាមួយ jar ស្រទាប់ស្រេចចិត្ត ដើម្បី dependencies ត្រូវបាន cache ដោយឡែកពីកូដរបស់អ្នក",
  ],
  version: "21",
  port: 8080,
  hcCmd: wget,
  extras: [
    buildOpt,
    jarOpt("target/*.jar"),
    bo(
      "layered",
      true,
      "Use the layered jar (-Djarmode=layertools) for better layer caching.",
      "ប្រើ jar ស្រទាប់ (-Djarmode=layertools) សម្រាប់ layer caching ល្អជាង។",
    ),
    se(
      "bootVersion",
      ["3.2+", "2.3-3.1"],
      "3.2+",
      "Spring Boot line: sets the JarLauncher class name.",
      "ខ្សែ Spring Boot៖ កំណត់ឈ្មោះ class JarLauncher។",
    ),
  ],
  ignore: ignJava,
  gen: (c) => {
    const tool = c.sel("buildTool", ["maven", "gradle"], "maven");
    const jar = c.str("jarPath", "target/*.jar");
    if (!c.flag("layered", true)) return jarImage(c, tool, jar, "bootJar", ["ENV SPRING_PROFILES_ACTIVE=prod"]);
    const launcher =
      c.sel("bootVersion", ["3.2+", "2.3-3.1"], "3.2+") === "3.2+"
        ? "org.springframework.boot.loader.launch.JarLauncher"
        : "org.springframework.boot.loader.JarLauncher";
    return [
      ...buildStage(c, tool, "Extract the layers so unchanged dependencies stay cached.", "bootJar"),
      `FROM eclipse-temurin:${c.v}-jre-alpine AS extract`,
      "WORKDIR /extract",
      `COPY --from=build /src/${pathArg(jar, "jarPath")} app.jar`,
      "RUN java -Djarmode=layertools -jar app.jar extract",
      "",
      `FROM eclipse-temurin:${c.v}-jre-alpine`,
      ...user,
      "WORKDIR /app",
      "COPY --from=extract --chown=app:app /extract/dependencies/ ./",
      "COPY --from=extract --chown=app:app /extract/spring-boot-loader/ ./",
      "COPY --from=extract --chown=app:app /extract/snapshot-dependencies/ ./",
      "COPY --from=extract --chown=app:app /extract/application/ ./",
      "ENV SPRING_PROFILES_ACTIVE=prod",
      "USER 10001:10001",
      `EXPOSE ${c.port}`,
      `ENTRYPOINT ["java", ${JAVA_OPTS}, "${launcher}"]`,
    ];
  },
  samples: [{}, { buildTool: "gradle", jarPath: "build/libs/*.jar", layered: false, bootVersion: "2.3-3.1", version: "17" }],
  related: [
    "spring-boot-jar-dockerfile-generator",
    "spring-boot-native-image-dockerfile-generator",
    "spring-boot-war-dockerfile-generator",
  ],
};

const springJar: AppDef = {
  ...springBoot,
  slug: "spring-boot-jar-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Spring Boot JAR",
  label: "Spring Boot JAR",
  khLabel: "Spring Boot JAR",
  what: [
    "a Spring Boot executable jar run with java -jar on a JRE-only image",
    "jar ដែលអាចប្រតិបត្តិរបស់ Spring Boot ដំណើរការជាមួយ java -jar លើ image JRE តែប៉ុណ្ណោះ",
  ],
  extras: [buildOpt, jarOpt("target/*.jar"), tx("profile", "prod", "Spring profile to activate.", "profile Spring ដែលត្រូវបើក។")],
  gen: (c) => {
    const p = c.str("profile", "prod");
    if (!/^[A-Za-z0-9_,-]{1,40}$/.test(p)) invalid("profile");
    return jarImage(c, c.sel("buildTool", ["maven", "gradle"], "maven"), c.str("jarPath", "target/*.jar"), "bootJar", [
      `ENV SPRING_PROFILES_ACTIVE=${p}`,
    ]);
  },
  samples: [{}, { buildTool: "gradle", jarPath: "build/libs/*.jar", profile: "staging", port: 8081 }],
  related: ["spring-boot-dockerfile-generator", "maven-dockerfile-generator", "gradle-dockerfile-generator"],
};

function tomcatImage(c: Ctx, tc: string, war: string, tool: string): string[] {
  return [
    ...buildStage(c, tool, "Tomcat runtime: the WAR is deployed as ROOT.", "war"),
    `FROM tomcat:${tc}-jre${c.v}-temurin`,
    "RUN rm -rf /usr/local/tomcat/webapps/* \\",
    " && groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid app --no-create-home app \\",
    " && mkdir -p /usr/local/tomcat/conf/Catalina \\",
    " && chown -R app:app /usr/local/tomcat/logs /usr/local/tomcat/temp /usr/local/tomcat/work /usr/local/tomcat/webapps /usr/local/tomcat/conf/Catalina",
    `COPY --from=build --chown=app:app /src/${pathArg(war, "warPath")} /usr/local/tomcat/webapps/ROOT.war`,
    "USER 10001:10001",
    "EXPOSE 8080",
    'CMD ["catalina.sh", "run"]',
  ];
}
const tomcatSel = se(
  "tomcat",
  ["9.0", "10.1", "11.0"],
  "10.1",
  "Tomcat line: 9.0 = javax, 10.1 and 11.0 = jakarta namespace.",
  "ខ្សែ Tomcat៖ 9.0 = javax, 10.1 និង 11.0 = namespace jakarta។",
);
const springWar: AppDef = {
  slug: "spring-boot-war-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Spring Boot WAR",
  label: "Spring Boot WAR",
  khLabel: "Spring Boot WAR",
  what: [
    "a Spring Boot WAR deployed to Tomcat as ROOT, running as a non-root user",
    "WAR របស់ Spring Boot ដែល deploy ទៅ Tomcat ជា ROOT ដំណើរការជាអ្នកប្រើដែលមិនមែន root",
  ],
  version: "21",
  port: 8080,
  hcCmd: () => "curl -fsS http://127.0.0.1:8080/ || exit 1",
  extras: [buildOpt, tomcatSel, tx("warPath", "target/*.war", "Path of the built WAR (one file).", "ផ្លូវ WAR ដែលបាន build (ឯកសារតែមួយ)។")],
  ignore: ignJava,
  gen: (c) =>
    tomcatImage(
      c,
      c.sel("tomcat", ["9.0", "10.1", "11.0"], "10.1"),
      c.str("warPath", "target/*.war"),
      c.sel("buildTool", ["maven", "gradle"], "maven"),
    ),
  samples: [{}, { buildTool: "gradle", warPath: "build/libs/*.war", tomcat: "11.0", version: "21" }],
  related: ["tomcat-dockerfile-generator", "spring-boot-jar-dockerfile-generator", "maven-dockerfile-generator"],
  note: ["The Tomcat image has no wget, but curl is available.", "image Tomcat គ្មាន wget ប៉ុន្តែមាន curl។"],
};
const tomcat: AppDef = {
  ...springWar,
  slug: "tomcat-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Tomcat",
  label: "Tomcat",
  khLabel: "Tomcat",
  what: [
    "a Java web application WAR on Apache Tomcat, built with Maven or Gradle, running as a non-root user",
    "WAR កម្មវិធីវេប Java លើ Apache Tomcat build ជាមួយ Maven ឬ Gradle ដំណើរការជាអ្នកប្រើដែលមិនមែន root",
  ],
  samples: [{}, { tomcat: "9.0", version: "17", warPath: "target/shop.war" }],
  related: ["spring-boot-war-dockerfile-generator", "java-dockerfile-generator", "maven-dockerfile-generator"],
};

const native: AppDef = {
  slug: "spring-boot-native-image-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Spring Boot Native Image",
  label: "Spring Boot native image",
  khLabel: "Spring Boot native image",
  what: [
    "a Spring Boot GraalVM native executable built with the wrapper and run on a slim Debian image without a JVM",
    "executable native GraalVM របស់ Spring Boot ដែល build ជាមួយ wrapper ហើយដំណើរការលើ image Debian slim ដោយគ្មាន JVM",
  ],
  version: "21",
  port: 8080,
  extras: [
    buildOpt,
    tx("binary", "target/app", "Path of the native executable produced by the build.", "ផ្លូវ executable native ដែលផលិតដោយ build។"),
  ],
  ignore: ignJava,
  gen: (c) => {
    const gradle = c.sel("buildTool", ["maven", "gradle"], "maven") === "gradle";
    return [
      `FROM ghcr.io/graalvm/native-image-community:${c.v} AS build`,
      "WORKDIR /src",
      ...(gradle
        ? [
            "COPY gradlew settings.gradle* build.gradle* gradle.properties* ./",
            "COPY gradle gradle",
            "COPY . .",
            "RUN --mount=type=cache,target=/root/.gradle ./gradlew --no-daemon nativeCompile -x test",
          ]
        : [
            "COPY mvnw pom.xml ./",
            "COPY .mvn .mvn",
            "COPY . .",
            "RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -q -Pnative -DskipTests native:compile",
          ]),
      "",
      "FROM debian:bookworm-slim",
      "RUN groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid app --no-create-home app",
      "WORKDIR /app",
      `COPY --from=build --chown=app:app /src/${pathArg(c.str("binary", "target/app"), "binary")} /app/app`,
      "USER 10001:10001",
      `EXPOSE ${c.port}`,
      'ENTRYPOINT ["/app/app"]',
    ];
  },
  samples: [{}, { buildTool: "gradle", binary: "build/native/nativeCompile/app", version: "21", port: 8081 }],
  related: ["spring-boot-dockerfile-generator", "quarkus-dockerfile-generator", "micronaut-dockerfile-generator"],
  note: [
    "The slim Debian image has no HTTP client, so no HEALTHCHECK is added: use the orchestrator's probe on the actuator endpoint.",
    "image Debian slim គ្មាន HTTP client ដូច្នេះមិនបន្ថែម HEALTHCHECK ទេ៖ ប្រើ probe របស់ orchestrator លើ endpoint actuator។",
  ],
};

const maven: AppDef = {
  slug: "maven-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Maven",
  label: "Maven",
  khLabel: "Maven",
  what: [
    "a Maven project built in a Maven stage with a BuildKit cache for ~/.m2 and run on a JRE-only image",
    "គម្រោង Maven ដែល build ក្នុងដំណាក់កាល Maven ជាមួយ BuildKit cache សម្រាប់ ~/.m2 ហើយដំណើរការលើ image JRE តែប៉ុណ្ណោះ",
  ],
  version: "21",
  port: 8080,
  hcCmd: wget,
  extras: [jarOpt("target/*.jar")],
  ignore: ignJava,
  gen: (c) => jarImage(c, "maven", c.str("jarPath", "target/*.jar"), "jar"),
  samples: [{}, { jarPath: "target/service-1.0.jar", version: "17" }],
  related: ["gradle-dockerfile-generator", "java-dockerfile-generator", "spring-boot-jar-dockerfile-generator"],
};
const gradle: AppDef = {
  slug: "gradle-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Gradle",
  label: "Gradle",
  khLabel: "Gradle",
  what: [
    "a Gradle project built in a Gradle stage with a BuildKit cache for ~/.gradle and run on a JRE-only image",
    "គម្រោង Gradle ដែល build ក្នុងដំណាក់កាល Gradle ជាមួយ BuildKit cache សម្រាប់ ~/.gradle ហើយដំណើរការលើ image JRE តែប៉ុណ្ណោះ",
  ],
  version: "21",
  port: 8080,
  hcCmd: wget,
  extras: [
    tx(
      "task",
      "bootJar",
      "Gradle task that produces the jar (bootJar, jar, shadowJar).",
      "ភារកិច្ច Gradle ដែលផលិត jar (bootJar, jar, shadowJar)។",
    ),
    jarOpt("build/libs/*.jar"),
  ],
  ignore: ignJava,
  gen: (c) => {
    const t = c.str("task", "bootJar");
    if (!/^[A-Za-z][A-Za-z0-9:_-]{0,40}$/.test(t)) invalid("task");
    return jarImage(c, "gradle", c.str("jarPath", "build/libs/*.jar"), t);
  },
  samples: [{}, { task: "shadowJar", jarPath: "build/libs/app-all.jar", version: "17" }],
  related: ["maven-dockerfile-generator", "kotlin-dockerfile-generator", "java-dockerfile-generator"],
};
const kotlin: AppDef = {
  slug: "kotlin-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Kotlin",
  label: "Kotlin",
  khLabel: "Kotlin",
  what: [
    "a Kotlin (JVM) application built with Gradle into a fat jar and run on a JRE-only image",
    "កម្មវិធី Kotlin (JVM) ដែល build ជាមួយ Gradle ទៅជា fat jar ហើយដំណើរការលើ image JRE តែប៉ុណ្ណោះ",
  ],
  version: "21",
  port: 8080,
  hcCmd: wget,
  extras: [
    tx("task", "shadowJar", "Gradle task that produces the fat jar.", "ភារកិច្ច Gradle ដែលផលិត fat jar។"),
    jarOpt("build/libs/*-all.jar"),
  ],
  ignore: ignJava,
  gen: (c) => {
    const t = c.str("task", "shadowJar");
    if (!/^[A-Za-z][A-Za-z0-9:_-]{0,40}$/.test(t)) invalid("task");
    return jarImage(c, "gradle", c.str("jarPath", "build/libs/*-all.jar"), t);
  },
  samples: [{}, { task: "bootJar", jarPath: "build/libs/app.jar", port: 8082 }],
  related: ["gradle-dockerfile-generator", "java-dockerfile-generator", "spring-boot-dockerfile-generator"],
};
const quarkus: AppDef = {
  slug: "quarkus-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Quarkus",
  label: "Quarkus",
  khLabel: "Quarkus",
  what: [
    "a Quarkus fast-jar application built with Maven and run from the quarkus-app layout on a JRE-only image",
    "កម្មវិធី fast-jar Quarkus ដែល build ជាមួយ Maven ហើយដំណើរការពីប្លង់ quarkus-app លើ image JRE តែប៉ុណ្ណោះ",
  ],
  version: "21",
  port: 8080,
  hcCmd: ({ port, path }) => `wget -q --spider http://127.0.0.1:${port}${path} || exit 1`,
  ignore: ignJava,
  gen: (c) => [
    ...buildStage(c, "maven", "Quarkus fast-jar layout: lib, app, quarkus and quarkus-run.jar."),
    `FROM eclipse-temurin:${c.v}-jre-alpine`,
    ...user,
    "WORKDIR /app",
    "COPY --from=build --chown=app:app /src/target/quarkus-app/lib/ /app/lib/",
    "COPY --from=build --chown=app:app /src/target/quarkus-app/*.jar /app/",
    "COPY --from=build --chown=app:app /src/target/quarkus-app/app/ /app/app/",
    "COPY --from=build --chown=app:app /src/target/quarkus-app/quarkus/ /app/quarkus/",
    "ENV QUARKUS_HTTP_HOST=0.0.0.0",
    `ENV QUARKUS_HTTP_PORT=${c.port}`,
    "USER 10001:10001",
    `EXPOSE ${c.port}`,
    `ENTRYPOINT ["java", ${JAVA_OPTS}, "-jar", "/app/quarkus-run.jar"]`,
  ],
  samples: [{}, { version: "17", port: 8090 }],
  related: ["spring-boot-native-image-dockerfile-generator", "micronaut-dockerfile-generator", "maven-dockerfile-generator"],
};
const micronaut: AppDef = {
  slug: "micronaut-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Micronaut",
  label: "Micronaut",
  khLabel: "Micronaut",
  what: [
    "a Micronaut application built into a shaded jar with Maven or Gradle and run on a JRE-only image",
    "កម្មវិធី Micronaut ដែល build ទៅជា shaded jar ជាមួយ Maven ឬ Gradle ហើយដំណើរការលើ image JRE តែប៉ុណ្ណោះ",
  ],
  version: "21",
  port: 8080,
  hcCmd: wget,
  extras: [buildOpt, jarOpt("target/*.jar")],
  ignore: ignJava,
  gen: (c) =>
    jarImage(c, c.sel("buildTool", ["maven", "gradle"], "maven"), c.str("jarPath", "target/*.jar"), "shadowJar", [
      `ENV MICRONAUT_SERVER_PORT=${c.port}`,
    ]),
  samples: [{}, { buildTool: "gradle", jarPath: "build/libs/*-all.jar", port: 8081 }],
  related: ["quarkus-dockerfile-generator", "spring-boot-dockerfile-generator", "gradle-dockerfile-generator"],
};

export const JVM_APPS: AppDef[] = [java, springBoot, springJar, springWar, native, maven, gradle, kotlin, quarkus, micronaut, tomcat];
