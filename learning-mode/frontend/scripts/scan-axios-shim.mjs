// Stand-in for "@/utils/axios" when the scan tools run under Node: posts JSON with fetch and throws axios-shaped errors.
const BASE = process.env.SCAN_BASE ?? "http://localhost:8080";

export const axiosClient = {
  async post(path, body) {
    let res;
    try {
      res = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    } catch (e) {
      throw { code: "ERR_NETWORK", message: String(e?.message ?? e) };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw { response: { status: res.status, data } };
    return { status: res.status, data };
  },
};
