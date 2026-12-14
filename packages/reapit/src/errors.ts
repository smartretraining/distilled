/**
 * Reapit-specific error types.
 *
 * Re-exports the common HTTP errors from core and adds the Reapit fallback
 * errors. The generated service module additionally defines its own
 * per-status matcher classes for the statuses each operation declares --
 * those share `_tag`s with the core classes here, so `catch` works against
 * either.
 *
 * Reapit reports failures in three interchangeable envelope shapes (see
 * `protocol.ts`), all of which are normalised into {@link ReapitApiError}
 * or a status-mapped class before reaching callers.
 */
export {
  BadGateway,
  BadRequest,
  Conflict,
  ConfigError,
  Forbidden,
  GatewayTimeout,
  InternalServerError,
  Locked,
  NotFound,
  ServiceUnavailable,
  TooManyRequests,
  Unauthorized,
  UnprocessableEntity,
  HTTP_STATUS_MAP,
  DEFAULT_ERRORS,
  API_ERRORS,
} from "@distilled.cloud/core/errors";
export type { DefaultErrors } from "@distilled.cloud/core/errors";

import * as Category from "@distilled.cloud/core/category";
import { API_ERRORS, UnknownErrorFields } from "@distilled.cloud/core/errors";
import * as Schema from "@distilled.cloud/core/schema-lite-typed";

/**
 * A structured error from a Reapit `{ response: { errors: [...] } }` body.
 * Carries the API's own `code` and `title` alongside the human-readable
 * `detail`, so callers can match a specific failure without string-matching
 * the message.
 */
/**
 * Deliberately NOT categorised as a server error. These are *logical*
 * failures -- a missing required filter, a malformed body -- and the transient
 * retry policy retries server errors indefinitely, so categorising them that
 * way makes a request that can never succeed spend ~30s in exponential
 * backoff before surfacing.
 *
 * Genuinely transient conditions still retry: they arrive as HTTP 5xx and map
 * to `InternalServerError` / `ServiceUnavailable` / `BadGateway`, which keep
 * their own categories.
 */
export class ReapitApiError
  extends /*@__PURE__*/ Schema.TaggedError<ReapitApiError>()("ReapitApiError", {
    /** Reapit error code -- usually the HTTP status as a string, e.g. "422". */
    code: /*@__PURE__*/ Schema.optional(Schema.String),
    /** Short error class, e.g. "Unprocessable Entity Http Exception". */
    title: /*@__PURE__*/ Schema.optional(Schema.String),
    /** Human-readable explanation, e.g. "Please specify one of postcode...". */
    message: /*@__PURE__*/ Schema.optional(Schema.String),
    /** Every error the response carried, not just the first. */
    errors: Schema.Unknown,
    /** The full response body. */
    body: Schema.Unknown,
  }) {}

/**
 * Raised when the API rejects the `version` query parameter (code 300).
 * `protocol.ts` sends it on every request, so this indicates a bad
 * `REAPIT_API_VERSION` rather than a missing parameter.
 */
export class ReapitVersionError
  extends /*@__PURE__*/ Schema.TaggedError<ReapitVersionError>()("ReapitVersionError", {
    message: /*@__PURE__*/ Schema.optional(Schema.String),
    /** Versions the API says it accepts. */
    validVersions: /*@__PURE__*/ Schema.optional(Schema.Array(Schema.Number)),
    body: Schema.Unknown,
  }).pipe(Category.withBadRequestError) {}

/**
 * Unknown Reapit error -- returned when nothing else matches a non-5xx
 * failure. An undeclared 5xx is core's retryable `InternalServerError`.
 */
export class UnknownReapitError
  extends /*@__PURE__*/ Schema.TaggedError<UnknownReapitError>()(
    "UnknownReapitError",
    UnknownErrorFields,
  ) {}

/** Schema parse error wrapper -- raised when a response fails schema decoding. */
export class ReapitParseError
  extends /*@__PURE__*/ Schema.TaggedError<ReapitParseError>()("ReapitParseError", {
    body: Schema.Unknown,
    cause: Schema.Unknown,
  }).pipe(Category.withParseError) {}

/**
 * The errors declared on the Reapit service: every generated operation
 * lists them as its `serviceErrors`, so any of core's status classes (401,
 * 404, 429, the 5xx ...) can come back from any call.
 */
export const ReapitServiceErrors = API_ERRORS;
export type ReapitServiceError = InstanceType<(typeof ReapitServiceErrors)[number]>;
