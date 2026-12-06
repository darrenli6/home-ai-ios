import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  preview: {
    realtime: true, // live "designs left today" count (src/lib/quota.tsx)
  },
  // Provisioned but not used by the app: login is self-hosted Better Auth (src/lib/auth.ts) on this
  // Postgres, because Managed Auth's SDK has no React Native/Expo client.
  auth: true,
  // Images: OpenAI directly with private AWS S3 storage.
  functions: {
    generate: {
      name: "Generate design",
      source: "./functions/generate.ts",
      env: {
        OPENAI_API_KEY: { value: process.env.OPENAI_API_KEY, required: true },
        AW_ACCESS_KEY_ID: { value: process.env.AW_ACCESS_KEY_ID, required: true },
        AW_SECRET_ACCESS_KEY: { value: process.env.AW_SECRET_ACCESS_KEY, required: true },
        AW_BUCKET: { value: process.env.AW_BUCKET, required: true },
        AW_REGION: { value: process.env.AW_REGION, required: true },
        AW_PATH: { value: process.env.AW_PATH, required: true },
        IMAGEKIT_PRIVATE_KEY: { value: process.env.IMAGEKIT_PRIVATE_KEY, required: false, onUndefined: "skip" },
        IMAGEKIT_URL_ENDPOINT: { value: process.env.IMAGEKIT_URL_ENDPOINT, required: false, onUndefined: "skip" },
      },
    },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
