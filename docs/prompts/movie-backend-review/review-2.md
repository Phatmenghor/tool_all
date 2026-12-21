Read-only review of the current source, the bundled Spring and Jackson behavior, and the resource-storage reference. No files changed and no tests were run.

### Critical

1. [Security.java:165](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/security/Security.java:165) — `/api/v1/admin/**` requires only authentication. A regular account can reach endpoints such as password reset, which has no separate administrator check. Give administration routes explicit authority requirements and use the existing JSON `403` handler for authenticated callers who lack those authorities.

### High

2. [MediaStorageClient.java:40](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/features/masterdata/component/MediaStorageClient.java:40) — This component has two constructors, neither selected for injection, and no no-arg constructor. Spring cannot instantiate it through component scanning. Annotate the configuration-properties constructor with `@Autowired` or register the client through an explicit `@Bean`.

3. [MediaReferencesImpl.java:53](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/features/masterdata/service/impl/MediaReferencesImpl.java:53) — Category and profile mutations delete the old image in Resource Storage before the database transaction commits. If a write fails or an optimistic-lock conflict returns `409`, the database can still reference the image already deleted. Queue the cleanup in the same database transaction and delete the image after commit, with retries for storage failures.

4. [VideoServiceImpl.java:351](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/features/video/service/impl/VideoServiceImpl.java:351) — Dailymotion and PeerTube treat HTTP `429` and `5xx` as `verified=false`. `verifySource` persists that result as `BROKEN`, and public playback excludes broken sources. Treat rate limits, upstream failures, and inconclusive responses as `verified=null`. Set `BROKEN` only for a definitive missing or unplayable video.

### Medium

5. [VideoServiceImpl.java:376](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/features/video/service/impl/VideoServiceImpl.java:376) — PeerTube marks any parseable HTTP `200` as verified, including `{}`, JSON `null`, and an empty body represented by Jackson as a missing node. Require a metadata object with a valid identity matching the requested video before marking the source `ACTIVE`. Treat malformed metadata as inconclusive.

6. [VideoServiceImpl.java:508](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/features/video/service/impl/VideoServiceImpl.java:508) — Playback event insertion and `markPlayed` commit in separate repository transactions. If `markPlayed` fails, the request returns an error after recording the event, and a retry can record it again. Put both writes in one service transaction.

7. [VideoServiceImpl.java:210](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/features/video/service/impl/VideoServiceImpl.java:210) — A provider test saves health and connection status in separate transactions. If the second write fails, the endpoint returns an error with the two status views out of sync. Run the network probe first, then save both results and assemble the response in one short transaction.

8. [ApiErrorHandler.java:131](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/exception/ApiErrorHandler.java:131) — A database connection failure while opening a JPA transaction arrives as `CannotCreateTransactionException`, so it falls through to `500` even though resource failures inside an existing transaction map to `503`. Map transaction-start failures caused by database unavailability to the same `503` envelope.

9. [Security.java:122](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/security/Security.java:122) — Spring’s default CORS processor writes and flushes a plain-text `403` for a malformed `Origin` before MVC or the security error handlers run. Configure a CORS processor that uses the shared JSON error writer for rejections.

10. [MediaStorageClient.java:145](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/features/masterdata/component/MediaStorageClient.java:145) — A nonstandard upstream `4xx` with a valid envelope triggers `IllegalArgumentException` and becomes a movie API `400`. A null value inside upstream `fields` triggers `Map.copyOf` and becomes a `500`. The same path forwards the upstream message verbatim. Validate the status, code, and fields against the supported storage errors, use local client-facing messages, and return `503` for invalid upstream envelopes.

11. [ProviderUploadServiceImpl.java:146](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/features/video/service/impl/ProviderUploadServiceImpl.java:146) — An invalid configured PeerTube instance URL returns `400 INVALID_VIDEO_SOURCE` for a valid upload request. Validate the instance URL when PeerTube upload is enabled and map runtime provider-configuration failures to a dependency error.

12. [VideoServiceImpl.java:250](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/features/video/service/impl/VideoServiceImpl.java:250) — A DNS or I/O failure on the first approved PeerTube origin aborts the probe before it checks the remaining origins. Handle address and transport failures per origin, continue probing the next origin, and still propagate interruption.

### Low

13. [PlaybackEvent.java:12](/Users/shadow/Freelance/tool_all/movie/backend/src/main/java/com/movie/features/video/dto/request/PlaybackEvent.java:12) — Jackson truncates JSON fractions for integral fields before Bean Validation runs. A `movie_id` of `1.9` can pass `@Positive` as `1` and record an event against the wrong movie. Disable float-to-integer coercion for request binding so fractional IDs, priorities, and page numbers return field-level `400` errors.