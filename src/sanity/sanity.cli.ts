import { defineCliConfig } from "sanity/cli";

export default defineCliConfig({
  typegen: {
    path: "../**/*.{ts,tsx}",
    schema: "schema.json",
    generates: "./sanity.types.ts",
    overloadClientMethods: true,
  },
});
