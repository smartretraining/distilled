import * as ResponseValidation from "@distilled.cloud/core/response-validation";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Layer from "effect/Layer";
import * as Result from "effect/Result";
import { describe, expect, it } from "vitest";
import { fromApiKey } from "../src/credentials.ts";
import * as Retry from "../src/retry.ts";
import { getListings } from "../src/services/reapit.ts";

/**
 * Offline: the live suite needs an IP registered against the key. These
 * answer from a stub client, so they check what `src/protocol.ts` adds to a
 * request and makes of a response.
 */
const run = async <A, E>(
  call: Effect.Effect<A, E, any>,
  status: number,
  body: unknown,
): Promise<{ readonly url: URL; readonly outcome: A | E }> => {
  const sent: URL[] = [];
  const client = HttpClient.make((request, url) =>
    Effect.sync(() => {
      sent.push(url);
      return HttpClientResponse.fromWeb(
        request,
        new Response(JSON.stringify(body), {
          status,
          headers: { "content-type": "application/json" },
        }),
      );
    }),
  );
  const result = await Effect.runPromise(
    call.pipe(
      Retry.none,
      Effect.result,
      Effect.provide(
        Layer.mergeAll(
          Layer.succeed(HttpClient.HttpClient, client),
          fromApiKey({ clientId: "client", apiKey: "key", version: "2" }),
          ResponseValidation.additionalProperties,
        ),
      ),
    ) as Effect.Effect<Result.Result<A, E>>,
  );
  return {
    url: sent[0]!,
    outcome: Result.isSuccess(result) ? result.success : result.failure,
  };
};

describe("ReapitProtocol", () => {
  it("sends the version query parameter and unwraps the response envelope", async () => {
    const { url, outcome } = await run(getListings({ limit: 1 }), 200, {
      response: { items: "0", current: "1", last: "1", listings: [] },
    });
    expect(url.searchParams.get("version")).toBe("2");
    expect(outcome).toEqual({ items: "0", current: "1", last: "1", listings: [] });
  });

  it("maps an enveloped 422 to the operation's typed error", async () => {
    const { outcome } = await run(getListings({ limit: 1 }), 422, {
      response: {
        errors: [
          { code: "422", title: "Unprocessable Entity Http Exception", detail: "Please specify" },
        ],
      },
    });
    expect(outcome).toMatchObject({ _tag: "UnprocessableEntity" });
  });

  it("keeps the API's own error on a status nothing declares", async () => {
    const { outcome } = await run(getListings({ limit: 1 }), 418, {
      response: { errors: [{ code: "418", title: "Teapot", detail: "No coffee here" }] },
    });
    expect(outcome).toMatchObject({
      _tag: "ReapitApiError",
      code: "418",
      message: "No coffee here",
    });
  });
});
