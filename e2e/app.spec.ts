import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { addSpace, ask, PASSWORD, signup, upload } from "./helpers";
const SHOTS = process.env.SHOTS === "1", shot = (n: string) => ({ path: `docs/screenshots/${n}.png` });

test("find, name, guide, move, confirm", async ({ page }) => {
  test.setTimeout(150_000);
  // A fake recogniser stands in for the browser's cloud speech service; everything after it is real.
  await page.addInitScript(() => {
    class R { onresult: ((e: object) => void) | null = null; onend: (() => void) | null = null; onerror = null; start() { setTimeout(() => { this.onresult?.({ results: [Object.assign([{ transcript: "मेरी कार की चाबी कहां है" }], { isFinal: true })] }); this.onend?.(); }, 300); } stop() {} abort() {} }
    Object.assign(window, { SpeechRecognition: R, webkitSpeechRecognition: R });
  });
  if (SHOTS) { await page.goto("/"); await page.waitForTimeout(2500); await page.screenshot(shot("landing")); }
  await signup(page, "Asha");
  await page.goto("/home"); await expect(page.getByRole("heading", { name: "Show me your home first" })).toBeVisible();
  await addSpace(page, "Bedroom");
  await upload(page, "1000x750", "2026:12:20 10:00:00", /2 things found/);
  await page.goto("/home"); await expect(page.getByRole("button", { name: "Ask by voice" })).toBeVisible(); if (SHOTS) await page.screenshot(shot("home"));

  await page.getByRole("button", { name: "Ask by voice" }).click({ force: true });
  await expect(page.getByTestId("answer")).toContainText("ko aakhri baar Bedroom mein dekha gaya tha"); await expect(page.getByText("meri car ki chabi kahan hai")).toBeVisible(); // Hindi speech, English letters
  await ask(page, "Meri car ki key kahan hai?");
  await expect(page.getByTestId("answer")).toContainText(/^Car key ko aakhri baar Bedroom mein dekha gaya tha, lakdi ki table par, laptop ke left mein\. Yeh photo mein left side hai\..* Photo 20 December.* ki hai\./);
  await ask(page, "Where is my car key?");
  await expect(page.getByTestId("answer")).toContainText(/Your car key was last seen in Bedroom, on the wooden table, left of the laptop\. It is on the left side of the photo\. The photo is from 20 December/);
  await expect(page.getByTestId("match")).toHaveCount(1);
  const box = page.getByTestId("found-box"); await expect(box).toBeVisible();
  expect(await box.evaluate((e) => ["left", "top", "width", "height"].map((k) => Math.round(parseFloat((e as HTMLElement).style[k as "left"])))) ).toEqual([12, 64, 14, 11]);
  await page.waitForTimeout(2000); if (SHOTS) await page.screenshot(shot("found"));

  await ask(page, "yeh meri car key hai"); await expect(page.getByTestId("answer")).toContainText("Save ho gaya.");
  await ask(page, "mera passport kahan hai"); await expect(page.getByTestId("answer")).toContainText("Bedroom ki ek nayi photo lijiye");
  await ask(page, "where is my car key"); await expect(page.getByTestId("match")).toHaveCount(1);
  await page.getByRole("link", { name: "Take me there" }).click();
  await page.waitForURL("**/guide/**"); await expect(page.getByTestId("step")).toContainText("was last seen in Bedroom");
  await page.getByRole("button", { name: "Next" }).click(); await expect(page.getByTestId("step")).toContainText("on the wooden table");
  await page.getByRole("button", { name: "Next" }).click(); await expect(page.getByTestId("step")).toContainText("left of the laptop");
  await page.waitForTimeout(2000); if (SHOTS) await page.screenshot(shot("guide"));
  await page.getByRole("button", { name: "Found it" }).click(); await expect(page.getByRole("heading", { name: "Found it!" })).toBeVisible();

  await addSpace(page, "Kitchen"); // same key, clear match: moves by itself
  await upload(page, "900x700", "2026:12:24 10:00:00", /1 thing found, 1 moved/);
  await page.goto("/items"); await expect(page.getByTestId("item")).toContainText("Last seen in Kitchen"); await expect(page.getByText("Earlier places (1)")).toBeVisible();
  await addSpace(page, "Office"); // two keys: must ask
  await upload(page, "800x700", "2026:12:26 10:00:00", /confirm a possible move/);
  await page.goto("/items"); await expect(page.getByTestId("item")).toContainText("Last seen in Kitchen"); await expect(page.getByTestId("question")).toHaveCount(2);
  await page.waitForTimeout(1800); if (SHOTS) await page.screenshot(shot("moved"));
  await page.getByRole("button", { name: "Yes, it is mine" }).first().click();
  await expect(page.getByTestId("question")).toHaveCount(0); await expect(page.getByTestId("item")).toContainText("Last seen in Office");
  await page.getByLabel("I take this when I leave home").check(); await page.waitForTimeout(500);
  await page.goto("/home"); await ask(page, "ghar se nikal raha hoon"); await page.waitForURL("**/leaving"); await expect(page.getByRole("main")).toContainText("Office");
  await page.goto("/home"); await ask(page, "key"); await ask(page, "wahan nahi hai"); await expect(page.getByTestId("answer")).toBeVisible();
});

test("home map, correction by hand, light mode", async ({ page }) => {
  await signup(page, "Ravi"); await addSpace(page, "Kitchen"); const id = await addSpace(page, "Bedroom");
  await upload(page, "1000x750", "2026:12:20 10:00:00", /2 things found/);
  await page.goto("/map"); await page.getByRole("combobox", { name: /^From/ }).selectOption({ label: "Kitchen" }); await page.getByRole("combobox", { name: /^To/ }).selectOption({ label: "Bedroom" }); await page.getByLabel("What should I say?").fill("Kitchen se right mein"); await page.getByRole("button", { name: "Save" }).click(); await expect(page.getByText("Kitchen to Bedroom")).toBeVisible();
  await page.goto(`/spaces/${id}`); await page.locator('a[href^="/photos/"]').first().click();
  await page.getByRole("button", { name: "Mark something the AI missed" }).click();
  const c = (await page.getByTestId("canvas").boundingBox())!;
  await page.mouse.move(c.x + c.width * 0.6, c.y + c.height * 0.7); await page.mouse.down(); await page.mouse.move(c.x + c.width * 0.8, c.y + c.height * 0.9, { steps: 4 }); await page.mouse.up();
  await page.getByLabel("What is it?").fill("wallet"); await page.getByRole("button", { name: "Save" }).click(); await expect(page.locator("li").getByRole("button", { name: "wallet" })).toBeVisible();
  if (SHOTS) await page.screenshot(shot("editor"));
  await page.goto("/home"); await ask(page, "mera batua kahan hai"); await expect(page.getByTestId("match")).toContainText("wallet");
  await page.getByRole("link", { name: "Take me there" }).click(); await page.getByLabel("I am in").selectOption({ label: "Kitchen" }); await expect(page.getByTestId("step")).toHaveText("Kitchen se right mein");
  await page.goto("/settings"); await page.getByRole("button", { name: "Light", exact: true }).click(); await page.goto("/spaces"); await expect(page.locator("html")).toHaveAttribute("data-theme", "light"); await expect(page.getByRole("heading", { name: "Your places" })).toBeVisible(); await page.waitForTimeout(800); if (SHOTS) await page.screenshot(shot("light"));
});

test("privacy, sharing, reset and deletion", async ({ browser }) => {
  test.setTimeout(120_000);
  const [ac, bc] = [await browser.newContext(), await browser.newContext()], a = await ac.newPage(), b = await bc.newPage();
  const email = await signup(a, "Meera"), other = await signup(b, "Kabir");
  const space = await addSpace(a, "Bedroom"); await upload(a, "1000x750", "2026:12:20 10:00:00", /2 things found/);
  const href = (await a.locator('a[href^="/photos/"]').first().getAttribute("href"))!, photoId = href.split("/").pop()!;
  for (const url of [href, `/spaces/${space}`]) { await b.goto(url); await expect(b.getByText("We could not find that page")).toBeVisible(); }
  expect((await b.request.post(`/api/photos/${photoId}/analyze`)).status()).toBe(409);
  expect((await b.request.post("/api/photos", { multipart: { space_id: space, file: { name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") } } })).status()).toBe(415);
  expect((await a.request.post("/api/ask", { data: { text: "key" }, headers: { origin: "https://evil.example" } })).status()).toBe(403);

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!), path = `${space}/${photoId}.jpg`;
  expect((await db.storage.from("photos").download(path)).error).toBeTruthy(); // logged out
  await db.auth.signInWithPassword({ email: other, password: PASSWORD });
  expect((await db.from("photos").select("*")).data).toEqual([]); expect((await db.storage.from("photos").download(path)).error).toBeTruthy(); expect((await db.storage.from("photos").createSignedUrl(path, 60)).error).toBeTruthy();
  expect((await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/photos/${path}`)).ok).toBe(false);
  await db.auth.signInWithPassword({ email, password: PASSWORD });
  const file = Buffer.from(await (await db.storage.from("photos").download(path)).data!.arrayBuffer());
  expect(file.includes("Exif")).toBe(false); expect(file.includes("GPS-MARKER")).toBe(false);

  await a.getByRole("button", { name: "Invite family to this room" }).click(); const link = await a.getByLabel("Invite link").inputValue();
  await b.goto(link); await b.getByRole("button", { name: "Join this room" }).click(); await b.waitForURL(/spaces\//); await expect(b.getByText("Shared with you")).toBeVisible();
  await a.reload(); await a.getByRole("button", { name: "Remove" }).click(); await expect(a.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await b.goto(`/spaces/${space}`); await expect(b.getByText("We could not find that page")).toBeVisible();

  await b.goto("/settings"); await b.getByRole("button", { name: "Log out" }).click(); await b.waitForURL((u) => u.pathname === "/"); await b.goto("/home"); await b.waitForURL("**/login?next=*");
  await b.goto("/forgot"); await b.getByLabel("Email").fill(other); await b.getByRole("button", { name: "Send reset link" }).click(); await expect(b.getByRole("status")).toContainText("on its way");
  let mail = ""; await expect(async () => { const l = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=to:${other}`)).json(); mail = (await (await fetch(`http://127.0.0.1:54324/api/v1/message/${l.messages[0].ID}`)).json()).HTML; }).toPass({ timeout: 15_000 });
  await b.goto(mail.match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&")); await b.waitForURL("**/reset"); await b.getByLabel(/New password/).fill("brand-new-pass-7"); await b.getByRole("button", { name: "Save password" }).click(); await b.waitForURL("**/spaces");
  expect((await db.auth.signInWithPassword({ email: other, password: PASSWORD })).error).toBeTruthy();

  await a.goto("/settings"); await a.getByRole("button", { name: "Delete my account" }).click(); await a.getByLabel(/to confirm/).fill(email); await a.getByRole("button", { name: "Delete everything" }).click(); await a.waitForURL((u) => u.pathname === "/");
  expect((await db.auth.signInWithPassword({ email, password: PASSWORD })).error?.code).toBe("invalid_credentials");
  const root = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!); expect((await root.storage.from("photos").list(space)).data).toEqual([]);
});

test("live look and room scan with a camera", async ({ page }) => {
  await signup(page, "Zoya"); const id = await addSpace(page, "Bedroom"); await upload(page, "1000x750", "2026:12:20 10:00:00", /2 things found/);
  await page.goto("/home"); await ask(page, "where is my car key"); await page.getByRole("link", { name: "Live look" }).click();
  await expect(page.getByText("I can see the table. Look near it.")).toBeVisible({ timeout: 15_000 }); // landmark first
  await expect(page.getByText("Look, here it is!")).toBeVisible({ timeout: 15_000 }); // then the item, and it stops spending
  await expect(page.getByRole("button", { name: "Look again" })).toBeVisible();
  // A room scan. The stand-in camera shows one view for a moment, then turns to the next one.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement("canvas"); c.width = 960; c.height = 720; const g = c.getContext("2d")!; let t = 0, on = false;
      addEventListener("click", (e) => { if ((e.target as Element).closest("button")?.textContent?.includes("Start scan")) on = true; }, true); // it does not turn before the scan has started
      setInterval(() => { if (on) t++; const view = Math.min(3, Math.floor(t / 30)); for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(${view * 80 + i * 40} 60% ${(i * 3 + view * 5) % 8 * 11 + 8}%)`; g.fillRect(i * 120, 0, 120, 720); }
        window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 350 - view * 60, beta: 90, gamma: 0 })); }, 50);
      return c.captureStream(20);
    };
  });
  await page.goto(`/spaces/${id}`); await page.getByRole("button", { name: /Scan this room/ }).click(); if (SHOTS) { await page.waitForTimeout(800); await page.screenshot(shot("scan-start")); }
  await page.getByRole("button", { name: "Start scan" }).click(); await expect(page.getByTestId("scan-count")).toHaveText("4 of 30 photos", { timeout: 15_000 });
  await expect(page.getByRole("img", { name: "4 of 12 directions seen" })).toBeVisible(); if (SHOTS) await page.screenshot(shot("scan"));
  await page.waitForTimeout(1500); await expect(page.getByTestId("scan-count")).toHaveText("4 of 30 photos"); // standing still takes no more
  await page.getByRole("button", { name: "Finish" }).click(); await expect(page.getByRole("heading", { name: "4 photos of Bedroom" })).toBeVisible(); await page.getByRole("button", { name: "Photo 2", exact: true }).click(); if (SHOTS) await page.screenshot(shot("scan-review"));
  await page.getByRole("button", { name: "Save 3 photos" }).click();
  await expect(page.getByText("All done.")).toBeVisible({ timeout: 20_000 }); await expect(page.getByText("0 things found")).toHaveCount(3); await expect(page.locator('a[href^="/photos/"]')).toHaveCount(4);
});

test("places, rooms, sides, and searching in one place", async ({ page }) => {
  test.setTimeout(120_000);
  await signup(page, "Amit"); const room = await addSpace(page, "Amit Room");
  await page.getByRole("button", { name: "Left", exact: true }).click(); await upload(page, "1000x750", "2026:12:20 10:00:00", /2 things found/);
  await expect(page.getByRole("button", { name: "Left 1" })).toBeVisible(); await expect(page.locator('a[href^="/photos/"]').first()).toContainText("Left");
  await page.getByRole("button", { name: "Take photos" }).click(); const cam = page.getByRole("dialog"); await cam.getByRole("button", { name: "Up", exact: true }).click(); // the camera, with sides
  await cam.getByRole("button", { name: "Take photo", exact: true }).click(); await expect(cam.getByText("1 photo added")).toBeVisible(); await cam.getByRole("button", { name: "Take photo", exact: true }).click(); await expect(cam.getByRole("button", { name: "Up 2" })).toBeVisible();
  await cam.getByRole("button", { name: "Done" }).click(); await expect(page.getByText("All done.")).toBeVisible({ timeout: 20_000 }); if (SHOTS) await page.screenshot({ ...shot("room"), fullPage: true });
  await addSpace(page, "Cabin", "Office"); await upload(page, "900x700", "2026:12:24 10:00:00", /1 thing found/);

  await page.goto("/spaces"); await expect(page.getByTestId("container")).toHaveCount(2); await expect(page.getByTestId("container").first()).toContainText("1 room, 3 photos"); await page.waitForTimeout(800); if (SHOTS) await page.screenshot(shot("places"));
  await page.getByTestId("container").first().getByRole("link").click(); await expect(page.getByRole("heading", { name: "Find something in Home" })).toBeVisible(); // inside Home only Home is searched
  await ask(page, "where is my key"); await expect(page.getByTestId("answer")).toContainText(/last seen in Home, Amit Room, on the wooden table.*photo of the room's left side/); await expect(page.getByTestId("match")).toHaveCount(1); await page.waitForTimeout(1200); if (SHOTS) await page.screenshot(shot("search-in-home"));
  await ask(page, "office mein meri key kahan hai"); await expect(page.getByTestId("answer")).toContainText("ko aakhri baar Office, Cabin mein"); // a place said aloud wins
  await page.goto("/home"); await page.getByRole("button", { name: "Office", exact: true }).click(); await ask(page, "laptop kahan hai"); await expect(page.getByTestId("answer")).toContainText("Laptop ko Office mein nahi dekha gaya, lekin doosri jagah");
  await ask(page, "mera passport kahan hai"); await expect(page.getByTestId("answer")).toContainText("Cabin ki ek nayi photo lijiye");
  await page.getByRole("button", { name: "Everywhere" }).click(); await ask(page, "meri key kahan hai"); await expect(page.getByTestId("match")).toHaveCount(2);

  await page.goto(`/spaces/${room}`); await page.getByLabel("This room is in").selectOption({ label: "Office" }); await expect(page.getByRole("link", { name: "Back to Office" })).toBeVisible();
  await page.getByRole("link", { name: "Back to Office" }).click(); await page.getByRole("button", { name: "Delete place" }).click(); await page.getByRole("button", { name: "Yes, delete place" }).click(); await page.waitForURL("**/spaces");
  await expect(page.getByTestId("container")).toHaveCount(1); await expect(page.getByTestId("container")).toContainText("No rooms, no photos");
});

test("dashboard: add, search and delete places, rooms and photos, each at its own level", async ({ page }) => {
  test.setTimeout(120_000);
  await signup(page, "Nina"); await expect(page.getByText("No places yet.")).toBeVisible(); await expect(page.getByRole("searchbox")).toHaveCount(0); // a new user first sees how to add one
  const room = await addSpace(page, "Bedroom"); await upload(page, "1000x750", "2026:12:20 10:00:00", /2 things found/); await upload(page, "900x700", "2026:12:24 10:00:00", /1 thing found/); await addSpace(page, "Kitchen"); await addSpace(page, "Cabin", "Office");
  await page.goto("/spaces"); await page.getByRole("button", { name: "Add New Place" }).click(); await page.getByLabel("Place name").fill("Nani ka ghar"); await page.getByRole("button", { name: "Add", exact: true }).click(); await page.waitForURL(/containers/);
  // The dashboard: names and numbers only.
  await page.goto("/spaces"); const places = page.getByTestId("container"), find = page.getByRole("searchbox"); await expect(places).toHaveCount(3); await expect(page.locator("main img")).toHaveCount(0); await expect(page.getByRole("main")).not.toContainText("Bedroom"); await expect(page.getByRole("button", { name: "Add New Room" })).toHaveCount(0);
  await find.fill("off"); await expect(places).toHaveCount(1); await expect(places).toContainText("Office"); await find.fill("zzz"); await expect(page.getByText("No place matches")).toBeVisible(); await find.fill("");
  await page.getByRole("button", { name: "Delete Office" }).click(); await page.getByRole("button", { name: "Keep" }).click(); await expect(places).toHaveCount(3);
  await page.getByRole("button", { name: "Delete Office" }).click(); await page.getByRole("button", { name: "Yes, delete" }).click(); await expect(places).toHaveCount(2); await expect(page.getByRole("heading", { name: "Office" })).toHaveCount(0);
  if (SHOTS) await page.screenshot(shot("places"));
  // Inside Home: rooms by name, and a search for rooms and things.
  await places.filter({ hasText: "Home" }).getByRole("link").click(); await page.waitForURL(/containers/); const rooms = page.getByTestId("room"); await expect(rooms).toHaveCount(2); await expect(page.locator("main img")).toHaveCount(0); if (SHOTS) await page.screenshot(shot("rooms"));
  await find.fill("kit"); await expect(rooms).toHaveCount(1); await find.fill("chabi"); await expect(rooms).toHaveCount(0); await expect(page.getByRole("link", { name: /car key.*Bedroom/i })).toBeVisible(); await find.fill("");
  await page.getByRole("button", { name: "Delete Kitchen" }).click(); await page.getByRole("button", { name: "Yes, delete" }).click(); await expect(rooms).toHaveCount(1); await expect(rooms).toContainText("Bedroom");
  // Inside Bedroom: one photo goes, the other stays, and its file goes too.
  await rooms.getByRole("link").click(); await page.waitForURL(/spaces\//); const photos = page.getByTestId("photo"); await expect(photos).toHaveCount(2); const kept = await photos.nth(1).getByRole("link").getAttribute("href");
  await photos.first().getByRole("button", { name: /^Delete photo/ }).click(); await page.getByRole("button", { name: "Yes, delete" }).click(); await expect(photos).toHaveCount(1); expect(await photos.getByRole("link").getAttribute("href")).toBe(kept);
  const root = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!); expect((await root.storage.from("photos").list(room)).data).toHaveLength(1);
  // Deleting the place takes the last file with it.
  await page.goto("/spaces"); await page.getByRole("button", { name: "Delete Home" }).click(); await page.getByRole("button", { name: "Yes, delete" }).click(); await expect(places).toHaveCount(1); expect((await root.storage.from("photos").list(room)).data).toEqual([]);
});

test("public pages work without an account, on phone and desktop", async ({ page, request }) => {
  for (const size of [{ width: 360, height: 740 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    for (const [url, title] of [["/", "Lost items. Found intelligently."], ["/privacy", "Privacy"], ["/signup", "Create your account"]]) {
      await page.goto(url); await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${url} at ${size.width}px`).toBeLessThanOrEqual(0);
    }
  }
  if (SHOTS) { await page.goto("/"); await page.waitForTimeout(2500); await page.screenshot(shot("desktop")); }
  await page.goto("/"); const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  for (const [url, type] of [["/robots.txt", "text/plain"], ["/sitemap.xml", "xml"], ["/manifest.webmanifest", "json"], [new URL(image!).pathname, "image/png"]]) {
    const r = await request.get(url, { maxRedirects: 0 }); expect(r.status(), url).toBe(200); expect(r.headers()["content-type"]).toContain(type);
  }
  expect((await request.get("/spaces", { maxRedirects: 0 })).status()).toBe(307); expect((await request.get("/api/photos")).status()).toBe(401);
});

test("a microphone that never opens is reported", async ({ page, context }) => {
  await context.grantPermissions(["microphone"]);
  await page.addInitScript(() => { class R { start() {} stop() {} abort() {} } Object.assign(window, { SpeechRecognition: R, webkitSpeechRecognition: R }); });
  await signup(page, "Tara"); await addSpace(page, "Bedroom"); await upload(page, "1000x750", "2026:12:20 10:00:00", /2 things found/); await page.goto("/home");
  await page.getByRole("button", { name: "Ask by voice" }).click({ force: true });
  await expect(page.getByText("Starting the microphone")).toBeVisible();
  await expect(page.getByText("The microphone did not start")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Ask by voice" })).toBeEnabled();
});

test("photos that were never checked are checked when something is not found", async ({ page }) => {
  await signup(page, "Isha"); await addSpace(page, "Bedroom");
  await page.route("**/analyze", (r) => r.abort()); await upload(page, "1000x750", "2026:12:20 10:00:00", /No connection/); await page.unroute("**/analyze"); // saved, but the AI never saw it
  let let_go = () => {}; const held = new Promise<void>((ok) => { let_go = ok; }); await page.route("**/analyze", async (r) => { await held; await r.continue(); });
  await page.goto("/home"); await ask(page, "where is my car key");
  await expect(page.getByTestId("answer")).toContainText("1 photo is not checked yet"); await expect(page.getByText("Checking that photo now.")).toBeVisible(); let_go();
  await expect(page.getByTestId("answer")).toContainText("Your car key was last seen in Bedroom", { timeout: 20_000 }); await expect(page.getByTestId("match")).toHaveCount(1);
  await ask(page, "where is my passport"); await expect(page.getByTestId("answer")).toContainText("in any photo yet"); // everything is checked now
});

test("a question waits for a photo that another page is checking", async ({ page, context }) => {
  await signup(page, "Omar"); const id = await addSpace(page, "Bedroom");
  await page.route("**/analyze", (r) => r.abort()); await upload(page, "1000x750", "2026:12:20 10:00:00", /No connection/);
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!); await db.from("photos").update({ status: "analyzing", claimed_at: new Date().toISOString() }).eq("space_id", id);
  const other = await context.newPage(); await other.goto("/home"); await ask(other, "where is my car key"); await expect(other.getByText("Checking that photo now.")).toBeVisible(); await other.waitForTimeout(1500);
  const { data } = await db.from("photos").select("id,space_id,owner_id").eq("space_id", id).single(); await db.from("detections").insert({ photo_id: data!.id, space_id: id, label: "car key", label_hi: "", x: 0.1, y: 0.6, w: 0.1, h: 0.1, confidence: 0.9, source: "ai", seen_at: new Date().toISOString() }); await db.from("photos").update({ status: "ready" }).eq("space_id", id);
  await expect(other.getByTestId("answer")).toContainText("Your car key was last seen in Bedroom", { timeout: 15_000 }); await expect(other.getByText("already being checked")).toHaveCount(0);
});

test("a clear answer is shown and spoken in the chat, and the guide has its own page", async ({ page }) => {
  await page.addInitScript(() => { const said: string[] = []; Object.assign(window, { said }); speechSynthesis.speak = (u) => { said.push(`${u.lang} ${u.text}`); }; });
  const said = () => page.evaluate(() => (window as unknown as { said: string[] }).said);
  await signup(page, "Tony"); await addSpace(page, "Bedroom"); await upload(page, "1000x750", "2026:12:20 10:00:00", /2 things found/);
  await page.goto("/home"); await ask(page, "where is my car key"); await expect(page.getByTestId("answer")).toContainText(/last seen in Bedroom.*left of the laptop/); await expect(page.getByTestId("found-box")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0); expect(await said()).toEqual([expect.stringMatching(/^en-IN Your car key was last seen in Bedroom.*left of the laptop/)]); // nothing opens by itself
  await ask(page, "मेरी कार की चाबी कहां है"); await expect(page.getByTestId("answer")).toContainText("ko aakhri baar Bedroom mein dekha gaya tha"); expect((await said()).at(-1)).toMatch(/^hi-IN .*आख़िरी बार/); // written in English letters, spoken by a Hindi voice
  await page.getByRole("link", { name: "Take me there" }).click(); await page.waitForURL("**/guide/**"); await page.getByRole("button", { name: "Aage" }).click(); await expect(page.getByTestId("step")).toContainText("apne left mein"); expect(await page.getByRole("main").innerText()).not.toMatch(/[\u0900-\u097f]/);
  await page.getByRole("button", { name: "Aage" }).click(); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); await page.getByRole("button", { name: "Mil gaya" }).click(); await expect(page.getByRole("heading", { name: "Mil gaya!" })).toBeVisible();
});

test("questions about the scene, and a closer second look for what was missed", async ({ page }) => {
  await signup(page, "Ravi"); await addSpace(page, "Bedroom"); await upload(page, "1000x750", "2026:12:20 10:00:00", /2 things found/); await page.goto("/home"); const answer = page.getByTestId("answer");
  await ask(page, "where is my car key"); await expect(answer).toContainText("Your car key was last seen in Bedroom");
  await ask(page, "what is beside it?"); await expect(answer).toContainText("Around your car key: the laptop is to its right."); await expect(page.getByTestId("match")).toHaveCount(1);
  await ask(page, "is my laptop open?"); await expect(answer).toContainText("It looks closed in this photo."); await expect(page.getByTestId("match")).toContainText("laptop");
  await ask(page, "bedroom mein kya kya hai"); await expect(answer).toContainText(/Bedroom ki photos mein dikh raha hai: (car key, laptop|laptop, car key)\./);
  await ask(page, "what is on the table?"); await expect(answer).toContainText("photos of the table I can see");
  await ask(page, "badroom me kitne car key hai"); await expect(answer).toContainText(/Bedroom mein ginti: 2 .*Inme se 1 aadhe chhupe hain\. 1 aur ho sakte hain/); await ask(page, "how many car keys are in the bedroom?"); await expect(answer).toContainText("I can see 2 car keys in Bedroom: on the wooden table. 1 of them is partly hidden. There may be 1 more"); await expect(page.getByTestId("match")).toHaveCount(1);
  await ask(page, "that black thing with a red tag to open the car"); await expect(answer).toContainText("From your description, I think it is the car key. Your car key was last seen in Bedroom"); await expect(page.getByTestId("match")).toHaveCount(1);
  await ask(page, "something green and square"); await expect(answer).toContainText("I can't see anything in the photos that fits");
  await ask(page, "where is my torch"); await expect(answer).toContainText("I can't see Torch in any photo yet"); await expect(page.getByText("Looking again, more closely, at photo 1 of 1")).toBeVisible();
  await expect(answer).toContainText("Your torch was last seen in Bedroom"); await expect(page.getByTestId("found-box")).toBeVisible();
  await ask(page, "where is my passport"); await expect(page.getByText("I looked again closely at the newest photo and still can’t see it.")).toBeVisible(); await expect(answer).toContainText("I can't see Passport in any photo yet"); await expect(page.getByTestId("match")).toHaveCount(0);
});
