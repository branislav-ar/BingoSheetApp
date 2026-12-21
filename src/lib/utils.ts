/**
 * The class-name joiner, re-exported under the path `components.json` names in
 * its `utils` alias.
 *
 * Everything in the app imports `cn` straight from the package, and that stays
 * fine. This file exists so that `npx shadcn@latest add <name>`, which writes
 * `import { cn } from "@/lib/utils"` into whatever it generates, resolves
 * instead of landing a broken import.
 */
export { cn } from 'cn'
