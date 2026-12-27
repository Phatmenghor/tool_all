/* Docker Tools: catalog of the Compose stack generators: slug, label and the parts of core/stacks.ts they combine. */
export interface StackDef {
  slug: string;
  label: string;
  kh: string;
  parts: string[];
  /** Related technologies named in the overview. */
  has?: string;
  rel?: string[];
}
const D = (slug: string, label: string, parts: string[], kh = label): StackDef => ({ slug, label, kh, parts });

export const STACKS: StackDef[] = [
  D("spring-boot-postgresql-stack-generator", "Spring Boot + PostgreSQL", ["postgres", "spring"]),
  D("spring-boot-mysql-stack-generator", "Spring Boot + MySQL", ["mysql", "spring"]),
  D("spring-boot-redis-stack-generator", "Spring Boot + Redis", ["redis", "spring"]),
  D("spring-boot-kafka-stack-generator", "Spring Boot + Kafka", ["kafka", "spring"]),
  D("nextjs-spring-boot-stack-generator", "Next.js + Spring Boot", ["spring", "next"]),
  D("nextjs-spring-boot-postgresql-redis-stack-generator", "Next.js + Spring Boot + PostgreSQL + Redis", [
    "postgres",
    "redis",
    "spring",
    "next",
  ]),
  D("nextjs-nodejs-stack-generator", "Next.js + Node.js", ["node", "next"]),
  D("nextjs-postgresql-stack-generator", "Next.js + PostgreSQL", ["postgres", "next"]),
  D("nextjs-redis-stack-generator", "Next.js + Redis", ["redis", "next"]),
  D("react-spring-boot-stack-generator", "React + Spring Boot", ["spring", "react"]),
  D("python-postgresql-stack-generator", "Python + PostgreSQL", ["postgres", "python"]),
  D("fastapi-redis-stack-generator", "FastAPI + Redis", ["redis", "fastapi"]),
  D("django-postgresql-stack-generator", "Django + PostgreSQL", ["postgres", "django"]),
  D("laravel-mysql-stack-generator", "Laravel + MySQL", ["mysql", "laravel"]),
  D("nginx-backend-stack-generator", "Nginx + Backend", ["generic", "nginx"]),
  D("nginx-reverse-proxy-stack-generator", "Nginx Reverse Proxy", ["generic", "nginx"]),
  D("postgresql-stack-generator", "PostgreSQL", ["postgres"]),
  D("postgresql-pgbouncer-stack-generator", "PostgreSQL + PgBouncer", ["postgres", "pgbouncer"]),
  D("postgresql-pgadmin-stack-generator", "PostgreSQL + pgAdmin", ["postgres", "pgadmin"]),
  D("mysql-phpmyadmin-stack-generator", "MySQL + phpMyAdmin", ["mysql", "phpmyadmin"]),
  D("mariadb-stack-generator", "MariaDB", ["mariadb"]),
  D("redis-stack-generator", "Redis", ["redis"]),
  D("redis-redis-insight-stack-generator", "Redis + Redis Insight", ["redis", "redisinsight"]),
  D("mongodb-stack-generator", "MongoDB", ["mongodb"]),
  D("mongodb-mongo-express-stack-generator", "MongoDB + Mongo Express", ["mongodb", "mongoexpress"]),
  D("kafka-stack-generator", "Kafka", ["kafka"]),
  D("kafka-kraft-stack-generator", "Kafka KRaft", ["kafka-kraft"]),
  D("kafka-kafka-ui-stack-generator", "Kafka + Kafka UI", ["kafka", "kafka-ui"]),
  D("rabbitmq-stack-generator", "RabbitMQ", ["rabbitmq"]),
  D("elasticsearch-stack-generator", "Elasticsearch", ["elasticsearch"]),
  D("elasticsearch-kibana-stack-generator", "Elasticsearch + Kibana", ["elasticsearch", "kibana"]),
  D("opensearch-stack-generator", "OpenSearch", ["opensearch"]),
  D("prometheus-grafana-stack-generator", "Prometheus + Grafana", ["prometheus", "grafana"]),
  D("loki-grafana-stack-generator", "Loki + Grafana", ["loki", "grafana"]),
  D("opentelemetry-stack-generator", "OpenTelemetry", ["otel"]),
  D("jenkins-stack-generator", "Jenkins", ["jenkins"]),
  D("gitlab-stack-generator", "GitLab", ["gitlab"]),
  D("sonarqube-stack-generator", "SonarQube", ["sonarqube"]),
  D("nexus-repository-stack-generator", "Nexus Repository", ["nexus"]),
  D("minio-stack-generator", "MinIO", ["minio"]),
  D("keycloak-stack-generator", "Keycloak", ["keycloak"]),
  D("vault-stack-generator", "Vault", ["vault"]),
  D("portainer-stack-generator", "Portainer", ["portainer"]),
  D("traefik-stack-generator", "Traefik", ["traefik"]),
  D("haproxy-stack-generator", "HAProxy", ["haproxy"]),
  D("kong-api-gateway-stack-generator", "Kong API Gateway", ["kong"]),
  D("wordpress-stack-generator", "WordPress", ["mysql", "wordpress"]),
  D("ollama-stack-generator", "Ollama", ["ollama"]),
  D("local-ai-development-stack-generator", "Local AI Development", ["ollama", "open-webui"]),
  D("full-stack-application-generator", "Full-Stack Application", ["postgres", "redis", "node", "next", "nginx"]),
];
