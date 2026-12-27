import connection, { type Connection } from "@/models/connection";
import googleAccount from "@/models/google-account";

/**
 * Desconecta uma conta: avisa o serviço de origem quando ele tem como revogar
 * o acesso e apaga a conexão, junto com os dados copiados dela.
 */
async function disconnect(id: string): Promise<Connection> {
  const found = await connection.findOneById(id);

  if (found.provider === "google") {
    await googleAccount.revokeAccess(found.id);
  }

  return connection.remove(found.id);
}

const connectedAccount = { disconnect };

export default connectedAccount;
