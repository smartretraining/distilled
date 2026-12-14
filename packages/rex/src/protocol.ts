/**
 * RexProtocol -- hand-written.
 *
 * Rex is an RPC-style API. Every operation is a `POST` to
 * `/v1/rex/{Service}::{method}` whose JSON body is the method's named
 * arguments, and whose response is the envelope:
 *
 * ```json
 * { "result": <payload>, "error": <error|null>, "correlation": <id> }
 * ```
 *
 * `build-openapi.ts` emits one OpenAPI operation per Rex method, with the
 * `{Service}::{method}` URL as the path and all arguments as a JSON request
 * body. Generated output schemas describe the *inner* `result` payload --
 * envelope unwrapping happens here, so generated schemas stay clean.
 *
 * Auth: session token (see `credentials.ts`) sent as `Authorization: Bearer`,
 * plus the mandatory `X-App-Identifier` integration header
 * (`Integration:Company:Service` -- see `credentials.ts`).
 *
 * -------------------------------------------------------------------------
 * ENVELOPE ERRORS AS TYPED ERRORS:
 * Rex returns logical failures as HTTP 200 with a non-null `error` in the
 * envelope. The REST factory's error path only runs for non-2xx responses,
 * and its `transformResponse` hook is synchronous and cannot fail: a throw
 * there becomes core's `SdkError`.
 *
 * So {@link RexProtocol} reads a 2xx body for an envelope error before the
 * REST protocol decodes it, and fails with {@link RexApiError}. The response
 * caches its body, so the REST protocol's own read gets the same text.
 * {@link RexApiError} is part of the protocol's error type, so every
 * operation carries it and `Effect.catch("RexApiError", ...)` works on all
 * of them.
 * -------------------------------------------------------------------------
 */

import type { ErrorOf, Protocol } from "@distilled.cloud/core/protocol";
import { restProtocol, unknownErrorProps } from "@distilled.cloud/core/protocol-rest";
import * as Effect from "effect/Effect";
import type * as HttpClient from "effect/http/HttpClient";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Credentials } from "./credentials.ts";
import { RexApiError, UnknownRexError, RexParseError, type RexServiceError } from "./errors.ts";

/**
 * What every generated Rex operation fails with besides its own errors: the
 * service's errors and the protocol's. Generated service files annotate
 * operations with `API.OperationMethod<I, O, RexOpError, RexOpContext>`
 * explicitly so the compiler never infers these back out of the schema
 * generics.
 */
export type RexOpError = RexServiceError | ErrorOf<typeof RexProtocol>;

/** Context (requirements) shared by every generated Rex operation. */
export type RexOpContext = Credentials | HttpClient.HttpClient;

/** The `error` object carried inside a Rex response envelope. */
const RexEnvelopeError = Schema.Struct({
  message: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String),
  code: Schema.optional(Schema.Number),
  extra: Schema.optional(Schema.Unknown),
});

/** The full Rex response envelope. */
const RexEnvelope = Schema.Struct({
  result: Schema.optional(Schema.Unknown),
  error: Schema.optional(Schema.NullOr(RexEnvelopeError)),
  correlation: Schema.optional(Schema.Unknown),
});

const decodeEnvelope = Schema.decodeUnknownOption(RexEnvelope);

/**
 * The {@link RexApiError} a 2xx body carries in its envelope, if any. A body
 * that is not JSON, or not an envelope, carries none.
 */
const envelopeError = (text: string): RexApiError | undefined => {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return undefined;
  }
  const env = decodeEnvelope(body);
  if (env._tag === "None") return undefined;
  const { error } = env.value;
  if (error === undefined || error === null) return undefined;
  return new RexApiError({
    type: error.type,
    code: error.code,
    message: error.message,
    body: error,
  });
};

/**
 * Unwrap the `{ result, error, correlation }` envelope before schema decode.
 * An envelope that carries an error never gets here: {@link RexProtocol}
 * fails with it first.
 */
const transformResponse = (body: unknown): unknown => {
  const env = decodeEnvelope(body);
  if (env._tag === "None") {
    // Not an envelope -- hand the raw body to the output schema as-is.
    return body;
  }
  const { result } = env.value;
  // Rex returns `result: null` for void-ish operations; normalise to `{}`
  // so empty output structs still decode.
  return result === null || result === undefined ? {} : result;
};

/**
 * Base REST protocol. Rex uses the same `{ result, error, correlation }`
 * envelope on HTTP error responses, so the error envelope reads the inner
 * `error` object rather than the body's top level.
 */
const baseProtocol = /*@__PURE__*/ restProtocol({
  // The Credentials service holds an effect -- resolving it here (per
  // request, on the calling fiber) picks up context-provided credentials.
  credentials: /*@__PURE__*/ Effect.flatten(Credentials),
  baseUrl: (creds) => creds.apiBaseUrl,
  headers: (creds) => ({
    Authorization: `Bearer ${Redacted.value(creds.token)}`,
    "X-App-Identifier": creds.appIdentifier,
  }),
  errorEnvelope: (body) => {
    const env = decodeEnvelope(body);
    const inner = env._tag === "Some" && env.value.error ? env.value.error : undefined;
    return inner ? { code: inner.code, message: inner.message } : undefined;
  },
  transformResponse,
  /**
   * Rex reports logical failures through the envelope's `error` object on
   * error responses too, and its statuses do not always land in the shared
   * status map (a missing record comes back as a Rex exception, not a 404).
   * So when the body carries an envelope error, surface the structured
   * {@link RexApiError} -- with its `type` and `code` -- rather than flattening
   * it into {@link UnknownRexError}. Only bodies with no envelope error at
   * all fall through to the unknown case.
   */
  parseError: ({ body, cause }) => new RexParseError({ body, cause }),
  unknownError: (info): RexApiError | UnknownRexError => {
    const env = decodeEnvelope(info.body);
    const inner = env._tag === "Some" && env.value.error ? env.value.error : undefined;

    if (inner) {
      return new RexApiError({
        type: inner.type,
        code: inner.code,
        message: inner.message,
        body: inner,
      });
    }

    return new UnknownRexError(unknownErrorProps(info));
  },
});

/**
 * Rex protocol: {@link baseProtocol}, failing a 2xx response whose envelope
 * carries an error with {@link RexApiError}.
 *
 * It leaves out the base protocol's `call`: `API.make` runs `call` in place
 * of encode, send and decode, and `call` decodes without passing through
 * this `decode`, so keeping it would let envelope errors through.
 */
export const RexProtocol: Protocol<ErrorOf<typeof baseProtocol> | RexApiError, Credentials> = {
  encode: baseProtocol.encode,
  decode: (args) =>
    args.response.status >= 200 && args.response.status < 300
      ? Effect.flatMap(args.response.text, (text) => {
          const error = envelopeError(text);
          return error === undefined ? baseProtocol.decode(args) : Effect.fail(error);
        })
      : baseProtocol.decode(args),
};
