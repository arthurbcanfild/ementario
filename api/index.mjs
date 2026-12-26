// Entrada do servidor do plugin na hospedagem (Vercel). O trabalho está em plugin/servidor.mjs.
import { criar } from "../plugin/servidor.mjs";
export default { fetch: criar() };
