const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

interface SpamCheckOptions {
  checkContent?: string[];
}

interface SpamCheckResult {
  ok: boolean;
  reason?: "honeypot" | "too-fast" | "rate-limited" | "gibberish";
}

export function checkForSpam(
  request: Request,
  body: Record<string, unknown>,
  options: SpamCheckOptions = {}
): SpamCheckResult {
  // Layer 1: Honeypot
  if (body._website) {
    return { ok: false, reason: "honeypot" };
  }

  // Layer 2: Timestamp (must take at least 1 second — tight enough to stop
  // bots, loose enough that a real human autofilling won't get silently dropped)
  const loaded = Number(body._loaded);
  if (loaded && Date.now() - loaded < 1000) {
    return { ok: false, reason: "too-fast" };
  }

  // Layer 3: Rate limiting (30 per 15 minutes per IP — lead magnets are low
  // volume, and the old 5/15min threshold false-positived on admin testing)
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (entry) {
    if (now > entry.resetAt) {
      rateLimitMap.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    } else {
      entry.count++;
      if (entry.count > 30) {
        return { ok: false, reason: "rate-limited" };
      }
    }
  } else {
    rateLimitMap.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
  }

  // Layer 4: Gibberish detection
  if (options.checkContent) {
    for (const field of options.checkContent) {
      const value = body[field];
      if (typeof value === "string" && isGibberish(value)) {
        return { ok: false, reason: "gibberish" };
      }
    }
  }

  return { ok: true };
}

// Flags keyboard-mash text like "HsqYdClynkrkba". It looks at one word at a
// time: the old version glued every word together first, so a normal sentence
// ("...budget planner plan...") tripped the consonant rule and real leads were
// dropped while the visitor saw a thank you.
function isGibberish(text: string): boolean {
  const words = text.split(/[^a-zA-Z]+/).filter((w) => w.length >= 8);
  if (words.length === 0) return false;

  const bad = words.filter((w) => {
    const vowels = w.replace(/[^aeiouyAEIOUY]/g, "").length;
    if (vowels / w.length < 0.15) return true;
    if (/[^aeiouy]{7,}/i.test(w)) return true;
    if (/[a-z][A-Z][a-z][A-Z]/.test(w)) return true;
    return false;
  });

  // One odd word (a surname, a street, a product name) is not spam.
  return bad.length >= 2 || (words.length === 1 && bad.length === 1);
}
