import { NextResponse } from "next/server";

type VerifyBusinessRequest = {
  name?: string;
  area?: string;
  category?: string;
  gstNumber?: string;
  link?: string;
};

type OlostepAnswersResponse = {
  result?: {
    json_content?: string | Record<string, unknown>;
    sources?: string[];
  };
};

type OlostepScrapeResponse = {
  result?: {
    markdown_content?: string | null;
    text_content?: string | null;
  };
};

const OLOSTEP_TIMEOUT_MS = 10_000;

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function textMentionsBusiness(pageText: string, businessName: string): boolean {
  const normPage = normalizeText(pageText);
  const normName = normalizeText(businessName);
  if (!normPage || !normName) return false;
  if (normPage.includes(normName)) return true;

  // Fallback: check if all meaningful words (>= 3 chars) of the business name appear
  const words = normName.split(" ").filter((w) => w.length >= 3);
  if (words.length >= 2) {
    return words.every((word) => normPage.includes(word));
  }
  return false;
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const apiKey = process.env.OLOSTEP_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({
      ok: false,
      reason: "service_unavailable",
    });
  }

  let body: VerifyBusinessRequest;
  try {
    body = (await request.json()) as VerifyBusinessRequest;
  } catch {
    return NextResponse.json(
      { ok: false, reason: "invalid_request" },
      { status: 400 }
    );
  }

  const name = (body.name || "").trim();
  const area = (body.area || "").trim();
  const category = (body.category || "").trim();
  const link = (body.link || "").trim();

  if (!name || !area) {
    return NextResponse.json(
      { ok: false, reason: "missing_fields" },
      { status: 400 }
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, OLOSTEP_TIMEOUT_MS);

  try {
    // 1. Ask Olostep Answers API whether the business exists online
    const taskPrompt = `Does a ${category || "local"} business called "${name}" in "${area}" exist online? Verify using live web search and return sources.`;

    const answersRes = await fetch("https://api.olostep.com/v1/answers", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        task: taskPrompt,
        json_format: {
          exists_online: false,
          summary: "",
        },
      }),
      signal: controller.signal,
    });

    if (!answersRes.ok) {
      return NextResponse.json({
        ok: false,
        reason: "service_unavailable",
      });
    }

    const answersData = (await answersRes.json()) as OlostepAnswersResponse;
    const sources = Array.isArray(answersData.result?.sources)
      ? answersData.result.sources.filter((s): s is string => typeof s === "string")
      : [];

    let onlineFound = false;
    const rawJsonContent = answersData.result?.json_content;
    if (rawJsonContent) {
      try {
        const parsed =
          typeof rawJsonContent === "string"
            ? (JSON.parse(rawJsonContent) as Record<string, unknown>)
            : rawJsonContent;

        if (parsed.exists_online === true || parsed.exists_online === "true") {
          onlineFound = true;
        } else if (
          parsed.exists_online === false ||
          parsed.exists_online === "false"
        ) {
          onlineFound = false;
        } else if (
          typeof parsed.summary === "string" &&
          parsed.summary !== "NOT_FOUND" &&
          sources.length > 0 &&
          textMentionsBusiness(parsed.summary, name)
        ) {
          onlineFound = true;
        }
      } catch {
        // Ignore malformed JSON from LLM output and fall back safely
        onlineFound = false;
      }
    }

    // 2. If a link was provided, scrape it with Olostep Scrapes API
    let linkMentionsBusiness = false;
    if (link && isHttpUrl(link)) {
      try {
        const scrapeRes = await fetch("https://api.olostep.com/v1/scrapes", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            url_to_scrape: link,
            formats: ["text", "markdown"],
          }),
          signal: controller.signal,
        });

        if (scrapeRes.ok) {
          const scrapeData = (await scrapeRes.json()) as OlostepScrapeResponse;
          const combinedText = [
            scrapeData.result?.text_content || "",
            scrapeData.result?.markdown_content || "",
          ].join(" ");

          linkMentionsBusiness = textMentionsBusiness(combinedText, name);
        } else if (scrapeRes.status === 401 || scrapeRes.status === 403) {
          return NextResponse.json({
            ok: false,
            reason: "service_unavailable",
          });
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return NextResponse.json({
            ok: false,
            reason: "service_unavailable",
          });
        }
        // Individual page scrape failure should not crash verification
        linkMentionsBusiness = false;
      }
    }

    return NextResponse.json({
      ok: true,
      onlineFound,
      sources,
      linkMentionsBusiness,
    });
  } catch {
    return NextResponse.json({
      ok: false,
      reason: "service_unavailable",
    });
  } finally {
    clearTimeout(timer);
  }
}
