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

const INVALID_COMPANY_NAMES =
  /^(unknown|n\/a|none|our company|our team|us|the company|the position|our organization|the organization|hiring team|recruiting team|talent acquisition)$/i;

const ROLE_INDICATORS =
  /\b(engineer|developer|designer|architect|manager|director|analyst|specialist|consultant|lead|scientist|administrator|coordinator|recruiter|associate|intern|executive|technician|officer|researcher|representative|writer|accountant|assistant|programmer|strategist|president|head|partner|producer|editor|controller|counsel|devops|sre|qa|tester|owner|supervisor|advisor|auditor|designer|fellow)\b/i;

export function cleanExtractedCompany(
  value: string | null | undefined,
): string | null {
  if (!value) return null;

  const cleaned = value
    .normalize("NFKC")

    // Remove decorative emoji and variation selectors.
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\uFE0E\uFE0F\u200D]/g, "")

    // Remove common introductory phrases.
    .replace(
      /^(?:joining|join)\s+(?:our|the)\s+team\s+at\s+/i,
      "",
    )
    .replace(
      /^(?:working|work)\s+(?:with|at|for)\s+/i,
      "",
    )
    .replace(
      /^(?:a career|careers|opportunities)\s+(?:with|at)\s+/i,
      "",
    )
    .replace(
      /^(?:the team|our team)\s+at\s+/i,
      "",
    )

    // Remove trailing application-related prose.
    .split(/\s+\|\s+/)[0]
    .split(/\s+for the\b/i)[0]
    .split(/\s+and (?:we|our)\b/i)[0]
    .split(/\s+we (?:will|are|have|appreciate)\b/i)[0]
    .split(/\s+regarding your\b/i)[0]
    .split(/\s+about your application\b/i)[0]
    .split(/[.!?]\s+(?:We|Our|Thank|Your)\b/i)[0]

    // Remove recruiting signature suffixes.
    .replace(
      /\s+(?:careers|recruiting|talent acquisition)\s+team$/i,
      "",
    )

    .replace(/^[\s*•–—-]+/, "")
    .replace(/[\s!?,;:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

  if (
    cleaned.length < 2 ||
    cleaned.length > 100 ||
    cleaned.split(/\s+/).length > 8 ||
    INVALID_COMPANY_NAMES.test(cleaned) ||
    !/\p{L}/u.test(cleaned) ||
    /\b(your application|thank you|we will|your interest|considering our|joining our team)\b/i.test(
      cleaned,
    )
  ) {
    return null;
  }

  return cleaned;
}

export function cleanExtractedRole(
  value: string | null | undefined,
  company: string | null = null,
): string | null {
  if (!value) return null;

  let cleaned = value
    .normalize("NFKC")
    .replace(/^[\s*•–—-]+/, "")
    .replace(
      /^(?:the|a|an)\s+/i,
      "",
    )
    .replace(
      /^.*?your application has been received for\s+(?:the\s+)?/i,
      "",
    )
    .replace(
      /^.*?we (?:have )?received your application for\s+(?:the\s+)?/i,
      "",
    )

    // Remove prose following a position title.
    .split(
      /\s+(?:position|role|opening|opportunity)\s+(?:and|with|at|has|was|is|we|for)\b/i,
    )[0]
    .split(/\s+and (?:we|our team|will|are|would)\b/i)[0]
    .split(
      /\s+we (?:will|are|have|appreciate|look forward|would)\b/i,
    )[0]
    .split(/\s+if your\b/i)[0]
    .split(/\s+at our company\b/i)[0]
    .split(/\s+with our team\b/i)[0]
    .split(
      /[.!?]\s+(?:We|Our|Thank|Your)\b/i,
    )[0]

    // Remove confirmation fragments.
    .replace(
      /\s+job was submitted successfully[.!]?$/i,
      "",
    )
    .replace(
      /\s+was successfully submitted[.!]?$/i,
      "",
    )
    .replace(
      /\s+has been received[.!]?$/i,
      "",
    )

    .replace(/\s+/g, " ")
    .trim();

  // Remove a known company suffix without stripping
  // meaningful title qualifiers.
  if (company) {
    const escapedCompany = company.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&",
    );

    cleaned = cleaned.replace(
      new RegExp(
        `\\s+(?:at|with)\\s+${escapedCompany}[.!]?$`,
        "i",
      ),
      "",
    );
  }

  cleaned = cleaned
    .replace(
      /\s+(?:position|role|opening|opportunity)[.!?,;:]?$/i,
      "",
    )
    .replace(/^[\s*•–—-]+/, "")
    .replace(/[\s*•!?,;:.]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

  if (
    cleaned.length < 3 ||
    cleaned.length > 150 ||
    cleaned.split(/\s+/).length > 20 ||
    !ROLE_INDICATORS.test(cleaned) ||
    /\b(your application|thank you|good fit|reach out|has been received|considering our team|delighted|your interest)\b/i.test(
      cleaned,
    )
  ) {
    return null;
  }

  return cleaned;
}