# CLAUDE.md

## Project
Product assistant for a home-improvement store: structured outputs, vector search, RAG, evals, an agent with tools and an MCP server. The full plan is in `PLAN.md` – always read it before starting a phase.

## Purpose
This is a **learning project**. The developer is a senior frontend engineer learning AI engineering. He must be able to explain every part in a job interview.
- Work in small steps. Implement one step at a time, then stop.
- After each step, explain briefly what you did and why, in plain language.
- Prefer simple, readable code over clever abstractions. No frameworks like LangChain unless the plan asks for it.
- When there is a trade-off, name it in one or two sentences.

## Stack and conventions
- TypeScript, Node 20+, ESM, run with `tsx`. Strict mode on.
- Anthropic SDK (`@anthropic-ai/sdk`). Model names come from `.env` via `src/config.ts` – never hardcode them.
- Validate every LLM output and every external input with `zod`.
- Every LLM call goes through `src/llm.ts`, which logs input tokens, output tokens and cost.
- Postgres + pgvector via `pg`. SQL in plain queries, no ORM.
- Embeddings via local Ollama.
- Pure functions (chunking, calculations, scoring) get Vitest tests.
- No unused code, no duplicated logic – reuse existing functions.
- Secrets only in `.env`; keep `.env.example` up to date.

## Cost safety
- Default to the cheap model for generation and eval judging.
- Agent loops have a max step limit.
- Never send the whole catalogue to the model; send only retrieved results.

## Language
- Code, comments and README in English.
- Product data in Lithuanian. The assistant answers in the user's language.
