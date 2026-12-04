import { describe, it, expect } from "vitest";
import { safeMarkdown } from "@/lib/markdown-safe";

describe("markdown the agents wrote from the web", () => {
  it("renders headings, lists and safe links", () => {
    const html = safeMarkdown("## Getting around\n\n- Get a [PRESTO card](https://www.prestocard.ca)\n- Ask the office");
    expect(html).toContain("<h2>Getting around</h2>");
    expect(html).toContain('<a href="https://www.prestocard.ca" target="_blank" rel="noopener noreferrer nofollow">PRESTO card</a>');
  });

  it("never lets a page's html or script through", () => {
    const html = safeMarkdown('Hello <script>alert(1)</script> <img src=x onerror=alert(1)> [click](javascript:alert(1)) ![x](https://evil.example/p.png)');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("&lt;script&gt;");
  });
});
