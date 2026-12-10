// The address this browser's requests reach the backend from.
import axios from "axios";
import { apiMessage } from "./apiError";

const API_BASE = process.env.REACT_APP_API_URL || "";

/**
 * The caller's IP as the backend sees it: the public address through the
 * host's proxy in production, a loopback address against a local backend.
 *
 * @returns {Promise<string|null>} the address, or null if the server could not tell.
 */
export async function getClientIp() {
  try {
    const { data } = await axios.get(`${API_BASE}/api/client-ip`);
    return data?.ip || null;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not read your IP address"));
  }
}
