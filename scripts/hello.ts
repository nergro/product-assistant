// Phase 0 smoke test: npm run hello ["your prompt"]
import { models } from "../src/config";
import { callModel, textOf } from "../src/llm";

const prompt =
  process.argv.slice(2).join(" ") ||
  "Pasisveikink ir vienu sakiniu pasakyk, kuo gali padėti statybinių prekių parduotuvės klientui.";

const { message } = await callModel(
  {
    model: models.cheap,
    max_tokens: 1024,
    // The system prompt sets the role and rules; the user message is the actual question.
    system: "You are a friendly assistant for a home-improvement store. Answer in the user's language, briefly.",
    messages: [{ role: "user", content: prompt }],
    // Low effort = less thinking = fewer output tokens. Plenty for a greeting.
    output_config: { effort: "low" },
  },
  "hello",
);

console.log(textOf(message));
