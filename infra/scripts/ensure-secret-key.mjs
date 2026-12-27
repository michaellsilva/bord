// Garante que existe uma BORD_SECRET_KEY no .env.local. É ela que protege os
// tokens das contas conectadas; o arquivo fica fora do Git.
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const envFile = resolve(import.meta.dirname, "../../.env.local");
const current = existsSync(envFile) ? readFileSync(envFile, "utf8") : "";

if (!/^BORD_SECRET_KEY=.+$/m.test(current)) {
  const separator = current === "" || current.endsWith("\n") ? "" : "\n";

  appendFileSync(
    envFile,
    `${separator}# Chave que protege os tokens guardados pelo bord. Não compartilhe nem
# apague: sem ela, as contas conectadas precisam ser conectadas de novo.
BORD_SECRET_KEY=${randomBytes(32).toString("base64")}
`,
    { mode: 0o600 },
  );

  console.log("Chave de criptografia criada em .env.local.");
}
