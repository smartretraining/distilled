/**
 * VaultRE-specific error types.
 *
 * Re-exports the common HTTP errors from core and adds the VaultRE fallbacks.
 * The generated service module additionally defines its own per-status matcher
 * classes for the statuses each operation declares -- those share `_tag`s with
 * the core classes here, so `catch` works against either.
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
 * A structured failure from VaultRE's `SuccessOrError` body --
 * `{ success: false, msg: "...", code: "..." }`.
 *
 * Deliberately NOT categorised as a server error. These are *logical*
 * failures -- a malformed body, an id that does not resolve -- and the
 * transient retry policy retries server errors indefinitely, so categorising
 * them that way would make a request that can never succeed spend ~30s in
 * backoff before surfacing. Genuinely transient conditions arrive as 5xx and
 * map to the core classes, which keep their own categories.
 */
export class VaultreApiError
  extends /*@__PURE__*/ Schema.TaggedError<VaultreApiError>()("VaultreApiError", {
    /** VaultRE's own error code, e.g. `INVALID_PHOTO_IDS: [99999]`. */
    code: /*@__PURE__*/ Schema.optional(Schema.String),
    /** The `msg` field -- a human-readable explanation. */
    message: /*@__PURE__*/ Schema.optional(Schema.String),
    /** The full response body. */
    body: Schema.Unknown,
  }) {}

/**
 * Unknown VaultRE error -- returned when nothing else matches a non-5xx
 * failure. An undeclared 5xx is core's retryable `InternalServerError`.
 */
export class UnknownVaultreError
  extends /*@__PURE__*/ Schema.TaggedError<UnknownVaultreError>()(
    "UnknownVaultreError",
    UnknownErrorFields,
  ) {}

/** Schema parse error wrapper -- raised when a response fails schema decoding. */
export class VaultreParseError
  extends /*@__PURE__*/ Schema.TaggedError<VaultreParseError>()("VaultreParseError", {
    body: Schema.Unknown,
    cause: Schema.Unknown,
  }).pipe(Category.withParseError) {}

/**
 * The errors declared on the VaultRE service: every generated operation
 * lists them as its `serviceErrors`, so any of core's status classes (401,
 * 404, 429, the 5xx ...) can come back from any call.
 */
export const VaultreServiceErrors = API_ERRORS;
export type VaultreServiceError = InstanceType<(typeof VaultreServiceErrors)[number]>;
