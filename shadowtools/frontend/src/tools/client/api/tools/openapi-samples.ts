/* Spec fixtures shared by the OpenAPI tool samples and the tests (real documents, written inline). */

export const PETSTORE3_YAML = `openapi: 3.0.3
info:
  title: Petstore
  version: 1.0.0
  description: A small pet store API.
servers:
  - url: https://api.petstore.example.com/v1
tags:
  - name: pets
    description: Everything about pets
paths:
  /pets:
    get:
      tags: [pets]
      summary: List pets
      operationId: listPets
      parameters:
        - name: limit
          in: query
          description: Maximum number of pets
          schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
      responses:
        "200":
          description: A list of pets
          content:
            application/json:
              schema:
                type: array
                items: { $ref: "#/components/schemas/Pet" }
        default:
          description: Unexpected error
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Error" }
    post:
      tags: [pets]
      summary: Create a pet
      operationId: createPet
      security:
        - bearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: "#/components/schemas/NewPet" }
      responses:
        "201":
          description: Created
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Pet" }
        "400":
          description: Invalid input
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Error" }
  /pets/{petId}:
    get:
      tags: [pets]
      summary: Get a pet
      operationId: getPet
      parameters:
        - name: petId
          in: path
          required: true
          description: The pet id
          schema: { type: integer, format: int64 }
      responses:
        "200":
          description: The pet
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Pet" }
        "404":
          description: Not found
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Error" }
    delete:
      tags: [pets]
      summary: Delete a pet
      operationId: deletePet
      security:
        - bearerAuth: []
      parameters:
        - name: petId
          in: path
          required: true
          schema: { type: integer, format: int64 }
      responses:
        "204":
          description: Deleted
components:
  schemas:
    Pet:
      type: object
      required: [id, name]
      properties:
        id: { type: integer, format: int64, example: 7 }
        name: { type: string, example: Rex }
        tag: { type: string, nullable: true }
        status: { type: string, enum: [available, sold] }
    NewPet:
      type: object
      required: [name]
      properties:
        name: { type: string, minLength: 1, maxLength: 40 }
        tag: { type: string }
    Error:
      type: object
      required: [code, message]
      properties:
        code: { type: integer, format: int32 }
        message: { type: string }
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
`;

/** The same API one release later: DELETE removed, a required query parameter and a required field added, an enum value removed. */
export const PETSTORE3_NEXT_YAML = PETSTORE3_YAML.replace("version: 1.0.0", "version: 2.0.0")
  .replace(
    `    delete:
      tags: [pets]
      summary: Delete a pet
      operationId: deletePet
      security:
        - bearerAuth: []
      parameters:
        - name: petId
          in: path
          required: true
          schema: { type: integer, format: int64 }
      responses:
        "204":
          description: Deleted
`,
    "",
  )
  .replace(
    "          description: Maximum number of pets\n          schema:",
    "          description: Maximum number of pets\n          required: true\n          schema:",
  )
  .replace("enum: [available, sold]", "enum: [available]")
  .replace(
    "required: [name]\n      properties:\n        name: { type: string, minLength",
    "required: [name, owner]\n      properties:\n        owner: { type: string }\n        name: { type: string, minLength",
  );

export const PETSTORE2_JSON = JSON.stringify(
  {
    swagger: "2.0",
    info: { title: "Petstore", version: "1.0.0", description: "Swagger 2.0 petstore" },
    host: "api.petstore.example.com",
    basePath: "/v1",
    schemes: ["https"],
    consumes: ["application/json"],
    produces: ["application/json"],
    tags: [{ name: "pets" }],
    paths: {
      "/pets": {
        get: {
          tags: ["pets"],
          summary: "List pets",
          operationId: "listPets",
          parameters: [
            {
              name: "limit",
              in: "query",
              type: "integer",
              format: "int32",
              minimum: 1,
              maximum: 100,
              description: "Maximum number of pets",
            },
          ],
          responses: { "200": { description: "A list of pets", schema: { type: "array", items: { $ref: "#/definitions/Pet" } } } },
        },
        post: {
          tags: ["pets"],
          summary: "Create a pet",
          operationId: "createPet",
          parameters: [{ name: "body", in: "body", required: true, schema: { $ref: "#/definitions/NewPet" } }],
          responses: { "201": { description: "Created", schema: { $ref: "#/definitions/Pet" } }, "400": { description: "Invalid input" } },
        },
      },
      "/pets/{petId}": {
        get: {
          tags: ["pets"],
          summary: "Get a pet",
          operationId: "getPet",
          parameters: [{ name: "petId", in: "path", required: true, type: "integer", format: "int64" }],
          responses: { "200": { description: "The pet", schema: { $ref: "#/definitions/Pet" } }, "404": { description: "Not found" } },
        },
      },
      "/pets/{petId}/photo": {
        post: {
          tags: ["pets"],
          summary: "Upload a photo",
          operationId: "uploadPhoto",
          consumes: ["multipart/form-data"],
          parameters: [
            { name: "petId", in: "path", required: true, type: "integer", format: "int64" },
            { name: "caption", in: "formData", type: "string" },
            { name: "file", in: "formData", type: "file", required: true },
          ],
          responses: { "200": { description: "Uploaded" } },
        },
      },
    },
    definitions: {
      Pet: {
        type: "object",
        required: ["id", "name"],
        properties: { id: { type: "integer", format: "int64" }, name: { type: "string" }, tag: { type: "string", "x-nullable": true } },
      },
      NewPet: { type: "object", required: ["name"], properties: { name: { type: "string" }, tag: { type: "string" } } },
    },
    securityDefinitions: { api_key: { type: "apiKey", name: "X-API-Key", in: "header" } },
    security: [{ api_key: [] }],
  },
  null,
  2,
);

export const ORDERS31_YAML = `openapi: 3.1.0
info:
  title: Orders API
  version: 2.3.0
  summary: Order management
  license:
    name: Apache 2.0
    identifier: Apache-2.0
servers:
  - url: https://{region}.orders.example.com
    variables:
      region: { default: eu, enum: [eu, us] }
security:
  - oauth: [orders:read]
paths:
  /orders:
    get:
      tags: [orders]
      operationId: listOrders
      summary: List orders
      parameters:
        - name: status
          in: query
          schema: { type: string, enum: [open, paid, shipped] }
        - name: page
          in: query
          schema: { type: integer, exclusiveMinimum: 0, default: 1 }
      responses:
        "200":
          description: Orders
          content:
            application/json:
              schema:
                type: object
                properties:
                  items: { type: array, items: { $ref: "#/components/schemas/Order" } }
                  next: { type: [string, "null"], format: uri }
    post:
      tags: [orders]
      operationId: createOrder
      summary: Create an order
      security:
        - oauth: [orders:write]
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: "#/components/schemas/Order" }
      responses:
        "201":
          description: Created
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Order" }
webhooks:
  orderPaid:
    post:
      operationId: orderPaidHook
      requestBody:
        content:
          application/json:
            schema: { $ref: "#/components/schemas/Order" }
      responses:
        "200": { description: Acknowledged }
components:
  schemas:
    Order:
      type: object
      required: [id, items]
      properties:
        id: { type: string, format: uuid }
        currency: { const: EUR }
        note: { type: [string, "null"], maxLength: 200 }
        total: { type: number, exclusiveMinimum: 0, examples: [19.9] }
        parent: { $ref: "#/components/schemas/Order" }
        items:
          type: array
          minItems: 1
          items: { $ref: "#/components/schemas/Line" }
    Line:
      type: object
      required: [sku, qty]
      properties:
        sku: { type: string, pattern: "^[A-Z0-9-]{4,12}$" }
        qty: { type: integer, minimum: 1, maximum: 999 }
  securitySchemes:
    oauth:
      type: oauth2
      flows:
        clientCredentials:
          tokenUrl: https://auth.example.com/token
          scopes:
            orders:read: Read orders
            orders:write: Create orders
`;

export const POSTMAN_COLLECTION = JSON.stringify(
  {
    info: { name: "Shop", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
    variable: [{ key: "baseUrl", value: "https://shop.example.com/api" }],
    auth: { type: "bearer", bearer: [{ key: "token", value: "{{token}}", type: "string" }] },
    item: [
      {
        name: "Products",
        item: [
          {
            name: "List products",
            request: {
              method: "GET",
              header: [{ key: "X-Trace", value: "1" }],
              url: {
                raw: "{{baseUrl}}/products?limit=10&sort=name",
                host: ["{{baseUrl}}"],
                path: ["products"],
                query: [
                  { key: "limit", value: "10" },
                  { key: "sort", value: "name" },
                ],
              },
            },
          },
          {
            name: "Create product",
            request: {
              method: "POST",
              header: [{ key: "Content-Type", value: "application/json" }],
              body: {
                mode: "raw",
                raw: '{"name":"Lamp","price":19.9,"tags":["home"],"createdAt":"2024-01-15T10:30:00Z"}',
                options: { raw: { language: "json" } },
              },
              url: { raw: "{{baseUrl}}/products", host: ["{{baseUrl}}"], path: ["products"] },
            },
          },
          {
            name: "Get product",
            request: {
              method: "GET",
              url: {
                raw: "{{baseUrl}}/products/:productId",
                host: ["{{baseUrl}}"],
                path: ["products", ":productId"],
                variable: [{ key: "productId", value: "5" }],
              },
            },
          },
        ],
      },
    ],
  },
  null,
  2,
);

export const JSON_SCHEMA_SAMPLE = JSON.stringify(
  {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://example.com/person.json",
    title: "Person",
    type: "object",
    required: ["name"],
    properties: {
      name: { type: "string", minLength: 1 },
      nickname: { type: ["string", "null"] },
      age: { type: "integer", exclusiveMinimum: 0 },
      kind: { const: "human" },
      address: { $ref: "#/$defs/Address" },
    },
    $defs: { Address: { type: "object", properties: { city: { type: "string" }, zip: { type: "string", pattern: "^[0-9]{5}$" } } } },
  },
  null,
  2,
);
