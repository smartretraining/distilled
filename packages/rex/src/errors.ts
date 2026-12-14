/**
 * Rex-specific error types.
 *
 * Re-exports common HTTP errors from sdk-core and adds Rex-specific error
 * matching and API error types.
 *
 * Rex is an RPC-style API: most logical failures come back as HTTP 200 with
 * an `error` object inside the `{ result, error, correlation }` envelope
 * (see `protocol.ts`), discriminated by `error.type` (e.g.
 * `"BadMethodCallException"`, `"ValidationException"`). Transport-level
 * failures still use real HTTP status codes (401/403/429/5xx), which is what
 * `HTTP_STATUS_MAP` covers.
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
 * A structured error returned inside the Rex response envelope's `error`
 * field. Carries the Rex exception `type` and `code` so callers can match
 * on the specific failure.
 *
 * Deliberately NOT categorised as a server error. Envelope errors are
 * *logical* failures -- a missing record, a validation complaint, a bad
 * method call -- and the transient retry policy retries server errors
 * indefinitely. Categorising these as server errors made a plain
 * "record not found" spend 27 seconds in exponential backoff before
 * surfacing, since it can never succeed on retry.
 *
 * Genuinely transient conditions still retry: they arrive as HTTP 5xx and
 * map to `InternalServerError` / `ServiceUnavailable` / `BadGateway`, which
 * keep their own categories. A caller who wants to retry a specific Rex
 * exception can express that directly:
 *
 * ```ts
 * myEffect.pipe(
 *   Rex.Retry.policy({
 *     while: (e) => e._tag === "RexApiError" && e.type === "SomeTransientThing",
 *     schedule: Schedule.exponential("1 second"),
 *   }),
 * );
 * ```
 */
export class RexApiError
  extends /*@__PURE__*/ Schema.TaggedError<RexApiError>()("RexApiError", {
    /** Rex exception class name, e.g. "BadMethodCallException". */
    type: /*@__PURE__*/ Schema.optional(Schema.String),
    /** Rex numeric error code. */
    code: /*@__PURE__*/ Schema.optional(Schema.Number),
    message: /*@__PURE__*/ Schema.optional(Schema.String),
    /** The full `error` object from the envelope, including `extra`. */
    body: Schema.Unknown,
  }) {}

/**
 * Returned when a non-5xx Rex error response can't be matched to a known
 * shape. An undeclared 5xx is core's retryable `InternalServerError`.
 */
export class UnknownRexError
  extends /*@__PURE__*/ Schema.TaggedError<UnknownRexError>()(
    "UnknownRexError",
    UnknownErrorFields,
  ) {}

/** Schema parse error wrapper -- raised when a response fails schema decoding. */
export class RexParseError
  extends /*@__PURE__*/ Schema.TaggedError<RexParseError>()("RexParseError", {
    body: Schema.Unknown,
    cause: Schema.Unknown,
  }).pipe(Category.withParseError) {}

/**
 * The errors declared on the Rex service: every generated operation lists
 * them as its `serviceErrors`, so any of core's status classes (401, 404,
 * 429, the 5xx ...) can come back from any call.
 */
export const RexServiceErrors = API_ERRORS;
export type RexServiceError = InstanceType<(typeof RexServiceErrors)[number]>;
