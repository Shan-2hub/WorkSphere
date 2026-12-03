import { describe, expect, it } from "vitest";
import {
  createOrganizationSchema,
  updateOrganizationSchema,
} from "./organization.validation";

describe("createOrganizationSchema", () => {
  it("accepts a valid organization name", () => {
    expect(
      createOrganizationSchema.safeParse({ name: "WorkSphere Inc" }).success,
    ).toBe(true);
  });

  it("trims whitespace from the name", () => {
    const result = createOrganizationSchema.parse({ name: "  WorkSphere  " });
    expect(result.name).toBe("WorkSphere");
  });

  it("rejects names shorter than 2 characters", () => {
    expect(createOrganizationSchema.safeParse({ name: "A" }).success).toBe(false);
  });

  it("rejects names longer than 100 characters", () => {
    expect(createOrganizationSchema.safeParse({ name: "A".repeat(101) }).success).toBe(false);
  });

  it("currently accepts unknown fields on creation", () => {
    expect(
      createOrganizationSchema.safeParse({
        name: "WorkSphere",
        extraField: "extra",
      }).success,
    ).toBe(true);
  });
});

describe("updateOrganizationSchema", () => {
  it("accepts a valid organization name update", () => {
    expect(
      updateOrganizationSchema.safeParse({ name: "Updated Organization" }).success,
    ).toBe(true);
  });

  it("rejects names shorter than 2 characters", () => {
    expect(updateOrganizationSchema.safeParse({ name: "A" }).success).toBe(false);
  });

  it("rejects names longer than 100 characters", () => {
    expect(updateOrganizationSchema.safeParse({ name: "A".repeat(101) }).success).toBe(false);
  });

  it("rejects unknown fields on update", () => {
    expect(
      updateOrganizationSchema.safeParse({
        name: "Updated Organization",
        extraField: "extra",
      }).success,
    ).toBe(false);
  });
});
