import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const source = resolve(process.cwd(), "contract", "plutus.json");
const targetDirectory = resolve(process.cwd(), "public", "contracts");
const target = resolve(targetDirectory, "plutus.json");

if (!existsSync(source)) {
}

mkdirSync(targetDirectory, { recursive: true });
copyFileSync(source, target);
console.log(`Copied Aiken blueprint to ${target}`);
