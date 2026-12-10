import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const source = resolve(process.cwd(), "contract", "subvault", "plutus.json");
const targetDirectory = resolve(process.cwd(), "public", "contracts");
const target = resolve(targetDirectory, "plutus.json");

if (!existsSync(source)) {
  throw new Error("Missing contract/subvault/plutus.json. Run `bun run contracts:build` from the repository root.");
}

mkdirSync(targetDirectory, { recursive: true });
copyFileSync(source, target);
console.log(`Copied Aiken blueprint to ${target}`);
