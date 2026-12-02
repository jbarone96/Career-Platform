export function normalizeCompanyName(
  value: string,
): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeRoleName(
  value: string,
): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\bfull[\s-]?stack\b/g, "fullstack")
    .replace(/\bfront[\s-]?end\b/g, "frontend")
    .replace(/\bback[\s-]?end\b/g, "backend")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanExtractedRole(
  role: string | null,
  company: string | null,
): string | null {
  if (!role) return null;

  let cleaned = role
    .replace(
      /\s+job was submitted successfully[.!]?$/i,
      "",
    )
    .replace(
      /\s+was successfully submitted[.!]?$/i,
      "",
    )
    .trim();

  if (company) {
    const escapedCompany = company.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&",
    );

    cleaned = cleaned.replace(
      new RegExp(
        `\\s+at\\s+${escapedCompany}[.!]?$`,
        "i",
      ),
      "",
    );
  }

  return cleaned.trim() || null;
}