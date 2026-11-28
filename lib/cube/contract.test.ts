// Switching from lib/cube/fake to lib/cube must be a one-line change: every export of the fake
// exists in the real module with exactly the same type. (The type check runs in `tsc`.)
import { describe, expect, expectTypeOf, it } from "vitest";
import * as fake from "./fake";
import * as real from "./index";

type Fake = typeof fake;

describe("contract", () => {
  it("the real lib/cube has every fake export with the same type", () => {
    expectTypeOf<Pick<typeof real, keyof Fake>>().toEqualTypeOf<Fake>();
    for (const name of Object.keys(fake) as (keyof Fake)[]) {
      expect(typeof real[name], name).toBe(typeof fake[name]);
    }
  });
});
