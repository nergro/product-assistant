// Shared helpers for the command-line scripts.
import { z } from "zod";

/** Reads the text after the command (e.g. npm run ask "…"), or prints usage and exits if there is none. */
export function textFromArgs(usage: string): string {
  const parsed = z.string().trim().min(1).safeParse(process.argv.slice(2).join(" "));
  if (!parsed.success) {
    console.error(`Usage: ${usage}`);
    process.exit(1);
  }
  return parsed.data;
}
