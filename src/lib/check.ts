/** Sends photos to be checked by the AI, from the browser. */
export const post = async (url: string, body?: FormData | string) => { const r = await fetch(url, { method: "POST", body }), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error ?? "Something went wrong."), { status: r.status }); return j; };
export async function analyze(id: string): Promise<string> { const r = await post(`/api/photos/${id}/analyze`); return `${r.found} thing${r.found === 1 ? "" : "s"} found${r.moved ? `, ${r.moved} moved` : ""}${r.ask ? ". Please confirm a possible move in My things" : ""}`; }
/** A second, closer look at one photo for one thing. */
export const seek = async (id: string, text: string): Promise<boolean> => (await post(`/api/photos/${id}/seek`, JSON.stringify({ text }))).found > 0;
export const said = (e: unknown) => (e instanceof TypeError ? "No connection. Try again." : (e as Error).message);
