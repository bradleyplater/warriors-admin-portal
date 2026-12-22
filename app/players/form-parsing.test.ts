import { describe, expect, it } from "vitest";
import { optionalString, parsePlayerFormData } from "./form-parsing";

describe("optionalString", () => {
  it("passes through a present non-empty value, trimmed", () => {
    expect(optionalString("  Lightning  ")).toBe("Lightning");
  });

  it("returns undefined for an empty string", () => {
    expect(optionalString("")).toBeUndefined();
  });

  it("returns undefined for a whitespace-only string", () => {
    expect(optionalString("   ")).toBeUndefined();
  });

  it("returns undefined for null", () => {
    expect(optionalString(null)).toBeUndefined();
  });
});

function baseFormData(): FormData {
  const formData = new FormData();
  formData.set("firstName", "Testy");
  formData.set("surname", "McTestface");
  formData.set("number", "61");
  formData.append("positions", "Forward");
  formData.set("active", "on");
  return formData;
}

describe("parsePlayerFormData", () => {
  it("parses a fully valid submission", () => {
    const result = parsePlayerFormData(baseFormData(), "TM551420");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({
        firstName: "Testy",
        surname: "McTestface",
        number: 61,
        positions: ["Forward"],
        active: true,
        teamId: "TM551420",
      });
    }
  });

  it("reads the stat-awards checkbox as a boolean either way", () => {
    const unticked = parsePlayerFormData(baseFormData(), "TM551420");
    expect(unticked.success && unticked.data.excludeFromStatAwards).toBe(false);

    const formData = baseFormData();
    formData.set("excludeFromStatAwards", "on");
    const ticked = parsePlayerFormData(formData, "TM551420");
    expect(ticked.success && ticked.data.excludeFromStatAwards).toBe(true);
  });

  it("omits nickname entirely when not submitted, rather than setting them to undefined", () => {
    const result = parsePlayerFormData(baseFormData(), "TM551420");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(Object.hasOwn(result.data, "nickname")).toBe(false);
    }
  });

  it("includes a trimmed nickname when submitted", () => {
    const formData = baseFormData();
    formData.set("nickname", "  Sparky  ");
    const result = parsePlayerFormData(formData, "TM551420");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.nickname).toBe("Sparky");
    }
  });

  it("never takes a photo from the form fields", () => {
    const formData = baseFormData();
    formData.set("photo", new File(["x"], "p.jpg", { type: "image/jpeg" }));
    formData.set("removePhoto", "on");
    const result = parsePlayerFormData(formData, "TM551420");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(Object.hasOwn(result.data, "photo")).toBe(false);
    }
  });

  it("omits number entirely when left blank for an inactive player, and accepts it (D9)", () => {
    const formData = baseFormData();
    formData.delete("number");
    formData.delete("active");
    const result = parsePlayerFormData(formData, "TM551420");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(Object.hasOwn(result.data, "number")).toBe(false);
      expect(result.data.active).toBe(false);
    }
  });

  it("rejects a blank number for an active player", () => {
    const formData = baseFormData();
    formData.delete("number");
    const result = parsePlayerFormData(formData, "TM551420");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.number).toEqual([
        "Number must be between 1 and 99",
      ]);
    }
  });
});
