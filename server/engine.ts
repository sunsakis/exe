import Anthropic from "@anthropic-ai/sdk";
import { v4 as uuid } from "uuid";
import { automations, executions, healingLogs, type Automation } from "./db.js";

const client = new Anthropic();

const TOOLS: Anthropic.Messages.Tool[] = [
  {
    name: "web_search",
    description:
      "Search the web for current information. Use this to find recent news, articles, data, prices, or any real-time information needed to fulfill the automation prompt.",
    input_schema: {
      type: "object" as const,
      properties: {
        query: {
          type: "string",
          description: "The search query",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "scrape_url",
    description:
      "Scrape a specific URL to extract its content. Use when you need detailed content from a specific webpage. Requires FIRECRAWL_API_KEY to be set.",
    input_schema: {
      type: "object" as const,
      properties: {
        url: {
          type: "string",
          description: "The URL to scrape",
        },
      },
      required: ["url"],
    },
  },
];

const SYSTEM_PROMPT = `You are an automation engine for exe. The user has set up a recurring automation with a natural-language prompt. Your job is to fulfill that prompt by gathering current information and providing a comprehensive, well-structured summary.

You have access to tools:
- web_search: Search the web for current information
- scrape_url: Scrape a specific URL for detailed content (if FireCrawl is configured)

Strategy:
1. Use web_search to find the most relevant, recent information for the user's prompt
2. If specific URLs contain important details, use scrape_url to get full content
3. Synthesize everything into a clear, actionable summary

Rules:
- ALWAYS use web_search at least once to get current information
- Structure the output with clear sections, bullet points, and key takeaways
- Include dates and sources when possible
- Keep the summary concise but thorough (300-800 words)
- Use markdown formatting for readability
- End with a "Key Takeaways" section`;

async function handleToolCall(
  toolName: string,
  toolInput: Record<string, string>
): Promise<string> {
  if (toolName === "web_search") {
    return await webSearch(toolInput.query);
  }
  if (toolName === "scrape_url") {
    return await scrapeUrl(toolInput.url);
  }
  return "Unknown tool";
}

async function webSearch(query: string): Promise<string> {
  // Use Brave Search API if key is available
  const braveKey = process.env.BRAVE_SEARCH_API_KEY;
  if (braveKey) {
    try {
      const params = new URLSearchParams({ q: query, count: "8" });
      const res = await fetch(`https://api.search.brave.com/res/v1/web/search?${params}`, {
        headers: { "X-Subscription-Token": braveKey, Accept: "application/json" },
      });
      if (res.ok) {
        const data = await res.json();
        const results = (data.web?.results ?? [])
          .slice(0, 8)
          .map(
            (r: { title: string; url: string; description: string }, i: number) =>
              `${i + 1}. **${r.title}**\n   ${r.url}\n   ${r.description}`
          )
          .join("\n\n");
        return results || "No results found.";
      }
    } catch {
      // fall through to fallback
    }
  }

  // Fallback: use a simple DuckDuckGo HTML search
  try {
    const params = new URLSearchParams({ q: query });
    const res = await fetch(`https://html.duckduckgo.com/html/?${params}`, {
      headers: { "User-Agent": "exe-automation/1.0" },
    });
    const html = await res.text();
    // Extract result snippets from DDG HTML
    const snippets: string[] = [];
    const resultRegex = /<a rel="nofollow" class="result__a" href="([^"]*)"[^>]*>([^<]*)<\/a>[\s\S]*?<a class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
    let match;
    while ((match = resultRegex.exec(html)) !== null && snippets.length < 8) {
      const url = match[1];
      const title = match[2].replace(/<[^>]+>/g, "").trim();
      const snippet = match[3].replace(/<[^>]+>/g, "").trim();
      snippets.push(`${snippets.length + 1}. **${title}**\n   ${url}\n   ${snippet}`);
    }
    return snippets.join("\n\n") || `Search completed for: "${query}" - synthesize from your knowledge.`;
  } catch {
    return `Web search unavailable. Please synthesize information about: "${query}" from your training data, noting your knowledge cutoff.`;
  }
}

async function scrapeUrl(url: string): Promise<string> {
  const firecrawlKey = process.env.FIRECRAWL_API_KEY;

  if (firecrawlKey) {
    try {
      const res = await fetch("https://api.firecrawl.dev/v1/scrape", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${firecrawlKey}`,
        },
        body: JSON.stringify({
          url,
          formats: ["markdown"],
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const markdown = data.data?.markdown ?? "";
        // Truncate to prevent context overflow
        return markdown.slice(0, 8000) || "Page scraped but no content extracted.";
      }
    } catch {
      // fall through
    }
  }

  // Fallback: simple fetch
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "exe-automation/1.0" },
    });
    const html = await res.text();
    // Crude text extraction
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 6000);
    return text || "Could not extract content from URL.";
  } catch {
    return `Could not fetch URL: ${url}`;
  }
}

export async function runAutomation(automation: Automation): Promise<string> {
  const executionId = uuid();
  executions.create({ id: executionId, automation_id: automation.id });

  try {
    let messages: Anthropic.Messages.MessageParam[] = [
      {
        role: "user",
        content: `Execute this automation now: "${automation.prompt}"\n\nSearch the web for the most current information and provide a comprehensive summary.`,
      },
    ];

    let totalTokens = 0;
    let finalResult = "";

    // Agentic loop: let Claude use tools
    for (let i = 0; i < 6; i++) {
      const response = await client.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 2048,
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        messages,
      });

      totalTokens += (response.usage?.input_tokens ?? 0) + (response.usage?.output_tokens ?? 0);

      // Collect text from this response
      const textBlocks = response.content
        .filter((b): b is Anthropic.Messages.TextBlock => b.type === "text")
        .map((b) => b.text);

      if (textBlocks.length > 0) {
        finalResult = textBlocks.join("\n");
      }

      // If no tool use, we're done
      if (response.stop_reason === "end_of_turn" || !response.content.some((b) => b.type === "tool_use")) {
        break;
      }

      // Handle tool calls
      const toolResults: Anthropic.Messages.ToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type === "tool_use") {
          const result = await handleToolCall(block.name, block.input as Record<string, string>);
          toolResults.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: result,
          });
        }
      }

      messages = [
        ...messages,
        { role: "assistant", content: response.content },
        { role: "user", content: toolResults },
      ];
    }

    executions.complete(executionId, finalResult, totalTokens);
    return finalResult;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    executions.fail(executionId, errorMsg);

    // Attempt self-healing
    const healed = await attemptHealing(automation, executionId, errorMsg);
    if (healed) return healed;

    throw err;
  }
}

async function attemptHealing(
  automation: Automation,
  failedExecutionId: string,
  originalError: string
): Promise<string | null> {
  const healId = uuid();

  // Strategy 1: Retry with simplified prompt (no tools)
  try {
    const retryExecutionId = uuid();
    executions.create({ id: retryExecutionId, automation_id: automation.id });

    const message = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content: `Please provide a brief summary based on your knowledge for: "${automation.prompt}".\nNote: web search was unavailable, so use your training data.`,
        },
      ],
    });

    const result = message.content
      .filter((b): b is Anthropic.Messages.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n");

    const tokensUsed = (message.usage?.input_tokens ?? 0) + (message.usage?.output_tokens ?? 0);
    executions.complete(retryExecutionId, result, tokensUsed);

    healingLogs.create({
      id: healId,
      automation_id: automation.id,
      execution_id: failedExecutionId,
      issue: `Execution failed: ${originalError}`,
      resolution: "Retried without tools (fallback to training data) - succeeded",
      succeeded: 1,
    });

    return result;
  } catch (retryErr: unknown) {
    const retryError = retryErr instanceof Error ? retryErr.message : String(retryErr);

    if (retryError.includes("rate") || retryError.includes("429")) {
      healingLogs.create({
        id: healId,
        automation_id: automation.id,
        execution_id: failedExecutionId,
        issue: `Rate limited: ${retryError}`,
        resolution: "Scheduled delayed retry (next cycle)",
        succeeded: 1,
      });
      return null;
    }

    if (retryError.includes("401") || retryError.includes("auth")) {
      automations.update(automation.id, { status: "error" });
      healingLogs.create({
        id: healId,
        automation_id: automation.id,
        execution_id: failedExecutionId,
        issue: `Authentication error: ${retryError}`,
        resolution: "Paused automation - requires API key check",
        succeeded: 0,
      });
      return null;
    }

    healingLogs.create({
      id: healId,
      automation_id: automation.id,
      execution_id: failedExecutionId,
      issue: `Execution failed: ${originalError}`,
      resolution: `Retry also failed: ${retryError}`,
      succeeded: 0,
    });

    return null;
  }
}

export function validateResult(result: string): { valid: boolean; issue?: string } {
  if (!result || result.trim().length < 20) {
    return { valid: false, issue: "Result too short or empty" };
  }
  if (result.includes("I cannot") && result.includes("sorry")) {
    return { valid: false, issue: "Model refused to fulfill the prompt" };
  }
  return { valid: true };
}
