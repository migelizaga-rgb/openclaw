import { wrapWebContent } from "openclaw/plugin-sdk/security-runtime";
import { describe, expect, it, vi } from "vitest";
import { runPortableResearch, SourceUnreadable, type ResearchIO } from "./portable.js";

const quote = "The measured river length is 12 km.";

function fixture(questions: string[] = ["river length"]) {
  const responses = [
    { questions },
    {
      findings: [{ statement: "The river is 12 km long.", evidence: [{ sourceId: "S1", quote }] }],
      gaps: [],
      queries: [],
    },
    { verdicts: [{ index: 0, verdict: "supported", reason: "Stated." }], unanswered: [] },
  ];
  return {
    complete: vi.fn<ResearchIO["complete"]>(async () => ({
      text: JSON.stringify(responses.shift()),
    })),
    search: vi.fn<ResearchIO["search"]>(async () => [
      { url: "https://example.org/river", title: wrapWebContent("River", "web_search") },
    ]),
    fetch: vi.fn<ResearchIO["fetch"]>(async (url) => ({
      url,
      title: wrapWebContent("River", "web_fetch"),
      text: wrapWebContent(quote, "web_fetch"),
    })),
    assertCurrent: vi.fn(),
    progress: vi.fn(),
  } satisfies ResearchIO;
}

const request = { question: "How long is the river?" };

describe("portable research sources", () => {
  it("trims an over-long planned question instead of ending before any search", async () => {
    const io = fixture(["q".repeat(568)]);
    const result = await runPortableResearch(request, io);
    expect(io.search.mock.calls[0]?.[0]).toBe("q".repeat(500));
    expect(result.status).toBe("completed");
  });

  it("stores page titles without the untrusted-content wrapper", async () => {
    const result = await runPortableResearch(request, fixture());
    expect(result.sources[0]?.title).toBe("River");
    expect(result.sources[0]?.text).toContain("EXTERNAL_UNTRUSTED_CONTENT");
  });

  it("does not count a wrapped one-word shell page as a source", async () => {
    const io = fixture();
    io.fetch.mockImplementation(async (url) => ({
      url,
      title: "Forum",
      text: wrapWebContent("Forum", "web_fetch"),
    }));
    const result = await runPortableResearch(request, io);
    expect(result.sources).toEqual([]);
    expect(result.gaps).toContain(
      "No readable evidence: https://example.org/river (the page returned almost no text)",
    );
  });

  it("reports why a page failed and uses a labeled search excerpt in its place", async () => {
    const io = fixture();
    io.search.mockResolvedValue([
      {
        url: "https://example.org/river",
        title: wrapWebContent("River", "web_search"),
        snippet: wrapWebContent(quote, "web_search"),
      },
    ]);
    io.fetch.mockRejectedValue(new SourceUnreadable("Web fetch failed: HTTP 403"));
    const result = await runPortableResearch(request, io);
    expect(result.sources).toMatchObject([
      { title: "[Search excerpt only] River", extraction: "search-excerpt-v1" },
    ]);
    expect(result.gaps).toEqual(
      expect.arrayContaining([
        "Source unavailable: https://example.org/river (Web fetch failed: HTTP 403)",
        "Only a search excerpt was available, not the full page: https://example.org/river",
      ]),
    );
    expect(result.status).toBe("partial");
  });
});
