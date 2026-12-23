import { describe, expect, it } from "vitest";
import { exactAmount, formatUnits, parseJson, toBigInt } from "../src/index.js";
import { quoteUnsafeIntegers } from "../src/json.js";

describe("lossless JSON", () => {
  it("keeps an integer past 2^53 exact, as a string", () => {
    // The value CLAUDE.md records being mangled by Number(): 6670866757953762928 -> ...3328
    const v = parseJson<{ value: number | string }>('{"value":6670866757953762928}');
    expect(v.value).toBe("6670866757953762928");
    expect(toBigInt(v.value)).toBe(6670866757953762928n);
  });

  it("leaves safe integers as numbers", () => {
    expect(parseJson<{ a: number }>('{"a":9007199254740991}').a).toBe(9007199254740991);
    expect(parseJson<{ a: number }>('{"a":1234567890123456}').a).toBe(1234567890123456);
  });

  it("never touches digits inside strings", () => {
    const s = '{"txid":"12345678901234567890123456789012","n":"99999999999999999999"}';
    expect(quoteUnsafeIntegers(s)).toBe(s);
  });

  it("handles escaped quotes inside strings", () => {
    const s = '{"a":"x\\"99999999999999999999","b":99999999999999999999}';
    expect(parseJson<{ a: string; b: string }>(s)).toEqual({ a: 'x"99999999999999999999', b: "99999999999999999999" });
  });

  it("leaves floats and exponents alone", () => {
    expect(parseJson<{ d: number }>('{"d":12345678901234567.5}').d).toBeCloseTo(12345678901234568);
    expect(parseJson<{ d: number }>('{"d":1.5e30}').d).toBe(1.5e30);
  });

  it("handles negative unsafe integers and arrays", () => {
    expect(parseJson<Array<number | string>>("[-99999999999999999999, 1]")).toEqual(["-99999999999999999999", 1]);
  });
});

describe("exactAmount", () => {
  // trumpow 45e7a29e9a61…98e638:0
  const large = '{"value":534940497967106400,"value_str":"534940497967106400"}';

  it("reads the string, whichever JSON parser produced the amount", () => {
    for (const parse of [parseJson, JSON.parse]) {
      const output = parse(large) as { value: number | string; value_str: string };
      expect(exactAmount(output.value, output.value_str)).toBe(534940497967106400n);
    }
  });

  it("takes a number only when it is a safe integer", () => {
    expect(exactAmount(0)).toBe(0n);
    expect(exactAmount(-5)).toBe(-5n);
    expect(exactAmount(9007199254740991)).toBe(9007199254740991n);
    for (const inexact of [9007199254740992, JSON.parse(large).value, 1.5, NaN, Infinity]) {
      expect(() => exactAmount(inexact)).toThrow(TypeError);
    }
  });

  it("takes an amount that is a string already", () => {
    expect(exactAmount("19858439000000000000")).toBe(19858439000000000000n);
  });

  it("takes a bigint as it is, as toBigInt does", () => {
    expect(exactAmount(19858439000000000000n)).toBe(19858439000000000000n);
    expect(exactAmount(0n)).toBe(0n);
  });

  it("throws on an unknown amount, never 0", () => {
    expect(() => exactAmount(undefined)).toThrow(TypeError);
    expect(() => exactAmount(null, null)).toThrow(TypeError);
    expect(() => exactAmount(undefined, undefined)).toThrow(/unknown/);
  });

  it("does not fall back to the number when the string is malformed", () => {
    for (const malformed of ["", " ", "1.5", "1e8", "0x10", "12 "]) {
      expect(() => exactAmount(12, malformed)).toThrow(/not an exact amount/);
    }
  });
});

describe("formatUnits", () => {
  it("formats exactly, past 2^53 too", () => {
    expect(formatUnits(123456789, 8)).toBe("1.23456789");
    expect(formatUnits(100000000, 8)).toBe("1");
    expect(formatUnits("19450000000000000001", 8)).toBe("194500000000.00000001");
    expect(formatUnits(-5, 2)).toBe("-0.05");
  });
});
