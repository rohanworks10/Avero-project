import { NextResponse } from "next/server";

export const maxDuration = 35;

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

const OLOSTEP_ANSWERS_ENDPOINT = "https://api.olostep.com/v1/answers";
const OLOSTEP_SCRAPES_ENDPOINT = "https://api.olostep.com/v1/scrapes";
const OLOSTEP_TIMEOUT_MS = 30_000;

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

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof Error && err.name === "AbortError") ||
    (typeof DOMException !== "undefined" &&
      err instanceof DOMException &&
      err.name === "AbortError")
  );
}

export async function POST(request: Request) {
  const apiKey = process.env.OLOSTEP_API_KEY?.trim();
  console.log("[verify-business] key set:", Boolean(apiKey));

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

  const routeStart = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, OLOSTEP_TIMEOUT_MS);

  try {
    const taskPrompt = `Search the web for a ${category || "local"} called "${name}" in "${area}". Does this business exist online? Answer yes or no and include sources.`;

    // Run Answers check (and optional Scrapes check if a link was given) in parallel
    const answersPromise = (async () => {
      const start = Date.now();
      console.log("[verify-business] calling endpoint:", OLOSTEP_ANSWERS_ENDPOINT);
      try {
        const res = await fetch(OLOSTEP_ANSWERS_ENDPOINT, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            task: taskPrompt,
            json_format: {
              exists_online: "",
              summary: "",
            },
          }),
          signal: controller.signal,
        });
        console.log(
          "[verify-business] endpoint:",
          OLOSTEP_ANSWERS_ENDPOINT,
          "status:",
          res.status,
          "timeMs:",
          Date.now() - start
        );
        return res;
      } catch (err) {
        if (isAbortError(err)) {
          console.log(
            "[verify-business] endpoint:",
            OLOSTEP_ANSWERS_ENDPOINT,
            "timeout after",
            Date.now() - start,
            "ms"
          );
        }
        throw err;
      }
    })();

    const scrapePromise =
      link && isHttpUrl(link)
        ? (async () => {
            const start = Date.now();
            console.log(
              "[verify-business] calling endpoint:",
              OLOSTEP_SCRAPES_ENDPOINT
            );
            try {
              const res = await fetch(OLOSTEP_SCRAPES_ENDPOINT, {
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
              console.log(
                "[verify-business] endpoint:",
                OLOSTEP_SCRAPES_ENDPOINT,
                "status:",
                res.status,
                "timeMs:",
                Date.now() - start
              );
              return res;
            } catch (err) {
              if (isAbortError(err)) {
                console.log(
                  "[verify-business] endpoint:",
                  OLOSTEP_SCRAPES_ENDPOINT,
                  "timeout after",
                  Date.now() - start,
                  "ms"
                );
              }
              return null;
            }
          })()
        : Promise.resolve(null);

    const [answersRes, scrapeRes] = await Promise.all([
      answersPromise,
      scrapePromise,
    ]);

    if (!answersRes.ok) {
      return NextResponse.json({
        ok: false,
        reason: "service_unavailable",
      });
    }

    const answersData = (await answersRes.json()) as OlostepAnswersResponse;
    const sources = Array.isArray(answersData.result?.sources)
      ? answersData.result.sources.filter(
          (s): s is string => typeof s === "string"
        )
      : [];

    let onlineFound = false;
    const rawJsonContent = answersData.result?.json_content;
    if (rawJsonContent) {
      try {
        const parsed =
          typeof rawJsonContent === "string"
            ? (JSON.parse(rawJsonContent) as Record<string, unknown>)
            : rawJsonContent;

        const rawExists = parsed.exists_online;
        const existsStr =
          typeof rawExists === "string" ? rawExists.trim().toLowerCase() : "";

        if (
          rawExists === true ||
          existsStr === "true" ||
          existsStr === "yes"
        ) {
          onlineFound = true;
        } else if (
          rawExists === false ||
          existsStr === "false" ||
          existsStr === "no"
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
        onlineFound = false;
      }
    }

    let linkMentionsBusiness = false;
    if (scrapeRes) {
      if (scrapeRes.ok) {
        try {
          const scrapeData = (await scrapeRes.json()) as OlostepScrapeResponse;
          const combinedText = [
            scrapeData.result?.text_content || "",
            scrapeData.result?.markdown_content || "",
          ].join(" ");
          linkMentionsBusiness = textMentionsBusiness(combinedText, name);
        } catch {
          linkMentionsBusiness = false;
        }
      } else if (scrapeRes.status === 401 || scrapeRes.status === 403) {
        return NextResponse.json({
          ok: false,
          reason: "service_unavailable",
        });
      }
    }

    return NextResponse.json({
      ok: true,
      onlineFound,
      sources,
      linkMentionsBusiness,
    });
  } catch (err) {
    if (isAbortError(err)) {
      console.log(
        "[verify-business] timeout after",
        Date.now() - routeStart,
        "ms"
      );
    } else {
      console.log(
        "[verify-business] request failed after",
        Date.now() - routeStart,
        "ms"
      );
    }
    return NextResponse.json({
      ok: false,
      reason: "service_unavailable",
    });
  } finally {
    clearTimeout(timer);
  }
}
