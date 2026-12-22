import { describe, expect, it } from "vitest";
import { PlayerCreateInputSchema, PlayerSchema } from "./player";

const validPlayer = {
  _id: "PLR502819",
  firstName: "Alex",
  surname: "Smith",
  number: 42,
  positions: ["Forward"],
  active: true,
  teamId: "TM551420",
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("PlayerSchema", () => {
  it("accepts a valid player", () => {
    expect(PlayerSchema.safeParse(validPlayer).success).toBe(true);
  });

  it.each([0, 100])("rejects number %d out of range", (number) => {
    const result = PlayerSchema.safeParse({ ...validPlayer, number });
    expect(result.success).toBe(false);
  });

  it("rejects a non-numeric number with the same clear message as an out-of-range one", () => {
    const nonNumeric = PlayerSchema.safeParse({
      ...validPlayer,
      number: Number("abc"),
    });
    const outOfRange = PlayerSchema.safeParse({ ...validPlayer, number: 0 });
    expect(nonNumeric.success).toBe(false);
    expect(outOfRange.success).toBe(false);
    if (!nonNumeric.success && !outOfRange.success) {
      expect(nonNumeric.error.issues[0].message).toBe(
        "Number must be between 1 and 99",
      );
      expect(nonNumeric.error.issues[0].message).toBe(
        outOfRange.error.issues[0].message,
      );
    }
  });

  it.each([1, 99])("accepts number %d at the boundary", (number) => {
    const result = PlayerSchema.safeParse({ ...validPlayer, number });
    expect(result.success).toBe(true);
  });

  it("rejects an empty positions array", () => {
    const result = PlayerSchema.safeParse({ ...validPlayer, positions: [] });
    expect(result.success).toBe(false);
  });

  it("accepts optional nickname and photo", () => {
    const result = PlayerSchema.safeParse({
      ...validPlayer,
      nickname: "Smitty",
      photo: { key: "players/PLR502819/photo-1761500000000.webp" },
    });
    expect(result.success).toBe(true);
  });

  it("rejects a photo key under another player's prefix", () => {
    const result = PlayerSchema.safeParse({
      ...validPlayer,
      photo: { key: "players/PLR000002/photo-1.webp" },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].path).toEqual(["photo", "key"]);
    }
  });

  it("rejects a non-WebP photo key", () => {
    const result = PlayerSchema.safeParse({
      ...validPlayer,
      photo: { key: "players/PLR502819/photo-1.jpg" },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].path).toEqual(["photo", "key"]);
    }
  });

  it("strips a legacy imagePath field", () => {
    const result = PlayerSchema.safeParse({ ...validPlayer, imagePath: "plr100010.jpg" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect("imagePath" in result.data).toBe(false);
    }
  });

  it("does not check number uniqueness across documents", () => {
    const other = { ...validPlayer, _id: "PLR999999" };
    expect(PlayerSchema.safeParse(validPlayer).success).toBe(true);
    expect(PlayerSchema.safeParse(other).success).toBe(true);
  });

  it("accepts an inactive player with no number at all", () => {
    const { number: _number, ...rest } = validPlayer;
    const result = PlayerSchema.safeParse({ ...rest, active: false });
    expect(result.success).toBe(true);
  });

  it.each([0, 100, 134])(
    "rejects an inactive player with an out-of-range number %d",
    (number) => {
      const result = PlayerSchema.safeParse({
        ...validPlayer,
        active: false,
        number,
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toEqual(["number"]);
      }
    },
  );

  it("rejects an active player with no number, with the same message as an out-of-range one", () => {
    const { number: _number, ...rest } = validPlayer;
    const result = PlayerSchema.safeParse({ ...rest, active: true });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        "Number must be between 1 and 99",
      );
      expect(result.error.issues[0].path).toEqual(["number"]);
    }
  });

  it("rejects an active player with an out-of-range number with a single error", () => {
    const result = PlayerSchema.safeParse({ ...validPlayer, number: 134 });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toHaveLength(1);
      expect(result.error.issues[0].path).toEqual(["number"]);
    }
  });
});

describe("PlayerCreateInputSchema", () => {
  it("accepts a payload without _id/createdAt/updatedAt", () => {
    const input = {
      firstName: "Alex",
      surname: "Smith",
      number: 42,
      positions: ["Forward"],
      active: true,
      teamId: "TM551420",
    };
    expect(PlayerCreateInputSchema.safeParse(input).success).toBe(true);
  });
});
