import { parseArgs } from "node:util";
import { createOrPromoteAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

async function main() {
  const { values } = parseArgs({
    options: {
      username: { type: "string" },
      password: { type: "string" },
      displayName: { type: "string" },
    },
  });

  const username = values.username;
  const password = values.password;
  if (!username || !password) {
    throw new Error('Usage: npm run create-admin -- --username admin --password "your-password"');
  }

  const user = await createOrPromoteAdmin({
    username,
    password,
    displayName: values.displayName,
  });
  console.log(`Admin ready: ${user.username}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
