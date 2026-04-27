"use client";

import { createElement } from "react";
import rehypeSanitize from "rehype-sanitize";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

export function MarkdownRenderer({ source }: { source: string }) {
  return createElement(
    "div",
    { className: "prose prose-neutral max-w-none dark:prose-invert" },
    createElement(
      ReactMarkdown,
      {
        remarkPlugins: [remarkGfm, remarkMath],
        rehypePlugins: [rehypeSanitize, rehypeKatex],
        components: {
          a: ({ href, children }) =>
            createElement("a", { href, rel: "noreferrer noopener", target: "_blank" }, children),
          code: ({ children, className }) => {
            const language = /language-(\w+)/.exec(className ?? "")?.[1];
            return createElement(
              "code",
              language ? { className, "data-language": language } : undefined,
              children,
            );
          },
        },
      },
      source,
    ),
  );
}
