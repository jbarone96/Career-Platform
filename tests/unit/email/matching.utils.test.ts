import {
  describe,
  expect,
  it,
} from "vitest";

import {
  cleanExtractedCompany,
  cleanExtractedRole,
  normalizeCompanyName,
  normalizeRoleName,
} from "@/server/email/matching/matching.utils";

describe("cleanExtractedCompany", () => {
  it.each([
    ["ClickUp! 🦄", "ClickUp"],
    ["joining our team at LiveKit", "LiveKit"],
    ["MetaMask!", "MetaMask"],
    ["Owner and we appreciate your interest", "Owner"],
    ["Toast for the Software Engineer role", "Toast"],
    ["Ramp", "Ramp"],
    ["Airbnb", "Airbnb"],
    ["Peter Millar", "Peter Millar"],
    ["Example, Inc.", "Example, Inc."],
    ["G/FORE", "G/FORE"],
  ])("cleans %s to %s", (input, expected) => {
    expect(
      cleanExtractedCompany(input),
    ).toBe(expected);
  });

  it.each([
    "",
    "Unknown",
    "Our team",
    "Our company",
    "Hiring team",
    "Thank you for your application",
  ])("rejects invalid company %s", (input) => {
    expect(
      cleanExtractedCompany(input),
    ).toBeNull();
  });
});

describe("cleanExtractedRole", () => {
  it.each([
    [
      "Senior Frontend Engineer,",
      "Senior Frontend Engineer",
    ],
    [
      "Senior Software Engineer: Assets position",
      "Senior Software Engineer: Assets",
    ],
    [
      "Design Engineer, Web/Brand position",
      "Design Engineer, Web/Brand",
    ],
    [
      "Senior Software Engineer, Full-Stack opening and are delighted you're considering our team",
      "Senior Software Engineer, Full-Stack",
    ],
    [
      "Software Engineer II",
      "Software Engineer II",
    ],
    [
      "Senior Full-Stack Engineer",
      "Senior Full-Stack Engineer",
    ],
    [
      "Staff Frontend Engineer",
      "Staff Frontend Engineer",
    ],
    [
      "Senior Software Engineer role",
      "Senior Software Engineer",
    ],
    [
      "the Senior Software Engineer position",
      "Senior Software Engineer",
    ],
    [
      "Frontend Engineer job was submitted successfully",
      "Frontend Engineer",
    ],
    [
      "Product Engineer",
      "Product Engineer",
    ],
    [
      "Engineering Manager",
      "Engineering Manager",
    ],
  ])("cleans %s to %s", (input, expected) => {
    expect(
      cleanExtractedRole(input),
    ).toBe(expected);
  });

  it("removes a known company suffix", () => {
    expect(
      cleanExtractedRole(
        "Senior Software Engineer at Netflix",
        "Netflix",
      ),
    ).toBe("Senior Software Engineer");
  });

  it.each([
    "",
    "Unknown",
    "Thank you for your application",
    "We appreciate your interest",
    "Good fit for our team",
  ])("rejects invalid role %s", (input) => {
    expect(
      cleanExtractedRole(input),
    ).toBeNull();
  });
});

describe("application matching normalization", () => {
  it("normalizes decorative company punctuation", () => {
    expect(
      normalizeCompanyName("ClickUp! 🦄"),
    ).toBe(
      normalizeCompanyName("ClickUp"),
    );
  });

  it("normalizes frontend spelling variations", () => {
    expect(
      normalizeRoleName("Senior Front-End Engineer"),
    ).toBe(
      normalizeRoleName("Senior Frontend Engineer"),
    );
  });

  it("normalizes full-stack spelling variations", () => {
    expect(
      normalizeRoleName("Senior Full-Stack Engineer"),
    ).toBe(
      normalizeRoleName("Senior Full Stack Engineer"),
    );
  });

  it("preserves meaningful seniority differences", () => {
    expect(
      normalizeRoleName("Senior Software Engineer"),
    ).not.toBe(
      normalizeRoleName("Staff Software Engineer"),
    );
  });

  it("preserves meaningful specialization differences", () => {
    expect(
      normalizeRoleName("Software Engineer, Backend"),
    ).not.toBe(
      normalizeRoleName("Software Engineer, Frontend"),
    );
  });
});