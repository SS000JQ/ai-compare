// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { MarkdownRenderer } from "@/components/markdown/MarkdownRenderer";

describe("MarkdownRenderer", () => {
  it(
    "renders markdown, GFM, math, and code without raw HTML execution",
    () => {
      render(
        createElement(MarkdownRenderer, {
          source:
            "# Hello\n\n$x^2$\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n```ts\nconst x = 1\n```\n\n<script>alert(1)</script>",
        }),
      );
      expect(screen.getByRole("heading", { name: "Hello" })).toBeInTheDocument();
      expect(document.querySelector(".katex")).not.toBeNull();
      expect(document.querySelector("table")).not.toBeNull();
      expect(document.querySelector("pre code")).not.toBeNull();
      expect(document.querySelector("script")).toBeNull();
    },
    20_000,
  );

  it("sanitizes dangerous links from markdown output", () => {
    render(createElement(MarkdownRenderer, { source: "[bad](javascript:alert(1))" }));
    const link = screen.getByText("bad").closest("a");
    expect(link).not.toBeNull();
    expect(link).not.toHaveAttribute("href", "javascript:alert(1)");
  });
});
