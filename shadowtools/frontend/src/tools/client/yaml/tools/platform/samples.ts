/* Reusable inputs for configuration docs and verification. */
export interface PlatformSample {
  source: string;
  options?: Record<string, unknown>;
}

const compose = "services:\n  web:\n    image: nginxinc/nginx-unprivileged:1.28-alpine\n    ports:\n      - '8080:8080'\n";
const composeAdvanced =
  "services:\n  web:\n    image: nginxinc/nginx-unprivileged:1.28-alpine\n    depends_on:\n      api:\n        condition: service_started\n  api:\n    image: node:22-alpine\n    profiles: [staging]\n";
const kubernetes = "apiVersion: v1\nkind: Service\nmetadata:\n  name: web\nspec:\n  selector:\n    app: web\n  ports:\n    - port: 8080\n";
const kubernetesAdvanced =
  "apiVersion: v1\nkind: Pod\nmetadata:\n  name: check\nspec:\n  containers:\n    - name: check\n      image: busybox:1.37\n      command: [true]\n      securityContext:\n        privileged: true\n";
const openapi =
  "openapi: 3.1.0\ninfo:\n  title: Status API\n  version: '1.0'\npaths:\n  /status:\n    get:\n      responses:\n        '200':\n          description: OK\n";
const cloud = "Queue:\n  Type: AWS::SQS::Queue\n";
const cloudAdvanced = "Queue:\n  Type: AWS::SQS::Queue\n  Properties:\n    QueueName: !Sub '${AWS::StackName}-events'\n";
const spring = "spring:\n  application:\n    name: example\nserver:\n  port: 8080\n";
const springAdvanced =
  "server:\n  port: 8080\n---\nspring:\n  config:\n    activate:\n      on-profile: stage\nserver:\n  port: '${PORT:8081}'\n";
const workflow =
  "on: push\npermissions:\n  contents: read\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm test\n";
const gitlab = "stages: [test]\nunit:\n  stage: test\n  script: [npm test]\n";
const azure = "trigger: [main]\npool:\n  vmImage: ubuntu-latest\nsteps:\n  - script: npm test\n";
const ansible = "- name: Verify hosts\n  hosts: all\n  tasks:\n    - ansible.builtin.ping: {}\n";
const asyncapi =
  "asyncapi: 3.0.0\ninfo:\n  title: Events\n  version: '1.0'\nchannels:\n  events:\n    address: app.events\n    messages:\n      event:\n        payload:\n          type: object\noperations:\n  consume:\n    action: receive\n    channel:\n      $ref: '#/channels/events'\n";

export const platformSamples: Record<string, PlatformSample> = {
  "docker-compose-validator": { source: compose },
  "docker-compose-analyzer": { source: compose },
  "docker-compose-converter": { source: compose, options: { target: "spec" } },
  "kubernetes-manifest-validator": { source: kubernetes },
  "kubernetes-manifest-analyzer": { source: kubernetes },
  "kubernetes-security-analyzer": { source: kubernetes },
  "helm-values-validator": { source: "replicaCount: 2\n" },
  "github-actions-workflow-validator": { source: workflow },
  "gitlab-ci-cd-validator": { source: gitlab },
  "azure-pipelines-validator": { source: azure },
  "ansible-playbook-validator": { source: ansible },
  "spring-boot-yaml-validator": { source: spring },
  "spring-boot-properties-converter": { source: spring, options: { target: "properties" } },
  "openapi-yaml-validator": { source: openapi },
  "swagger-yaml-viewer": { source: openapi },
  "asyncapi-yaml-validator": { source: asyncapi },
  "cloudformation-template-generator": { source: cloud },
  "cloudformation-template-validator": { source: "Resources:\n  " + cloud.replaceAll("\n", "\n  ").trimEnd() + "\n" },
};

export const advancedPlatformSamples: Record<string, PlatformSample> = {
  "docker-compose-validator": { source: composeAdvanced },
  "docker-compose-analyzer": {
    source: "services:\n  web:\n    image: '${IMAGE:-nginx:stable}'\n",
    options: { interpolate: true, environment: "IMAGE: nginx:1.28" },
  },
  "docker-compose-converter": { source: compose, options: { target: "kubernetes" } },
  "kubernetes-manifest-validator": { source: kubernetes + "---\n" + kubernetesAdvanced },
  "kubernetes-manifest-analyzer": { source: kubernetes + "---\n" + kubernetesAdvanced },
  "kubernetes-security-analyzer": { source: kubernetesAdvanced },
  "helm-values-validator": {
    source: "replicaCount: 2\n",
    options: { schema: '{"type":"object","required":["replicaCount"],"properties":{"replicaCount":{"type":"integer","minimum":1}}}' },
  },
  "github-actions-workflow-validator": {
    source: workflow + "  package:\n    needs: test\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm pack\n",
  },
  "gitlab-ci-cd-validator": { source: gitlab + "integration:\n  needs: [unit]\n  stage: test\n  script: [npm test]\n" },
  "azure-pipelines-validator": {
    source:
      "jobs:\n  - job: Build\n    steps:\n      - script: npm test\n  - job: Bundle\n    dependsOn: Build\n    steps:\n      - script: npm pack\n",
  },
  "ansible-playbook-validator": { source: ansible + "    - ansible.builtin.debug:\n        msg: Host responds\n" },
  "spring-boot-yaml-validator": { source: springAdvanced },
  "spring-boot-properties-converter": { source: "spring.application.name=example\nserver.port=8080\n", options: { target: "yaml" } },
  "openapi-yaml-validator": { source: openapi.replace("3.1.0", "3.0.3").replace("status", "health") },
  "swagger-yaml-viewer": { source: openapi, options: { search: "/status" } },
  "asyncapi-yaml-validator": {
    source:
      "asyncapi: 2.6.0\ninfo:\n  title: Events\n  version: '1.0'\nchannels:\n  events:\n    subscribe:\n      message:\n        payload:\n          type: object\n",
  },
  "cloudformation-template-generator": { source: cloudAdvanced },
  "cloudformation-template-validator": { source: "Resources:\n  " + cloudAdvanced.trimEnd().replaceAll("\n", "\n  ") + "\n" },
};
