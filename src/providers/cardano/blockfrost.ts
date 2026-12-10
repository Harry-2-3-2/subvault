import { BLOCKFROST_API_KEY } from "@/constants/enviroments";
import { BlockfrostProvider } from "@meshsdk/provider";

/**
 * Mesh data/evaluation provider for browser transactions.
 * Blockfrost is used by the server-only verification route because its project
 * ID must never be exposed to the browser.
 */
export const meshProvider = new BlockfrostProvider(BLOCKFROST_API_KEY);
