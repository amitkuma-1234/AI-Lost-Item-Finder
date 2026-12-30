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
  await expect(page.getByText("Show me your home first")).toBeVisible();
  await addSpace(page, "Bedroom");
  await upload(page, "1000x750", "2026:12:20 10:00:00", /2 things found/);
  await page.goto("/home"); await expect(page.getByRole("button", { name: "Ask by voice" })).toBeVisible(); if (SHOTS) await page.screenshot(shot("home"));

  await page.getByRole("button", { name: "Ask by voice" }).click({ force: true });
  await expect(page.getByTestId("answer")).toContainText("आख़िरी बार Bedroom में");
  await ask(page, "Meri car ki key kahan hai?");
  await expect(page.getByTestId("answer")).toContainText("last seen: Bedroom mein, lakdi ki table par, laptop ke left mein. Photo: 20 December");
  await expect(page.getByTestId("match")).toHaveCount(1);
  const box = page.getByTestId("found-box"); await expect(box).toBeVisible();
  expect(await box.evaluate((e) => ["left", "top", "width", "height"].map((k) => Math.round(parseFloat((e as HTMLElement).style[k as "left"])))) ).toEqual([12, 64, 14, 11]);
  await page.waitForTimeout(2000); if (SHOTS) await page.screenshot(shot("found"));

  await ask(page, "yeh meri car key hai"); await expect(page.getByTestId("answer")).toContainText("Save ho gaya");
  await ask(page, "mera passport kahan hai"); await expect(page.getByTestId("answer")).toContainText("nahi dekha gaya. Bedroom ki ek nayi photo");
  await ask(page, "meri car key kahan hai"); await expect(page.getByTestId("match")).toHaveCount(1);
  await page.getByRole("link", { name: "Take me there" }).click();
  await expect(page.getByTestId("step")).toContainText("Bedroom mein dekha gaya tha");
  await page.getByRole("button", { name: "Aage" }).click(); await expect(page.getByTestId("step")).toContainText("lakdi ki table par");
  await page.getByRole("button", { name: "Aage" }).click(); await expect(page.getByTestId("step")).toContainText("laptop ke left mein");
  await page.waitForTimeout(2000); if (SHOTS) await page.screenshot(shot("guide"));
  await page.getByRole("button", { name: "Mil gaya" }).click(); await expect(page.getByRole("heading", { name: "Mil gaya!" })).toBeVisible();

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
  await page.goto("/settings"); await page.getByRole("button", { name: "Light", exact: true }).click(); await page.goto("/spaces"); await expect(page.locator("html")).toHaveAttribute("data-theme", "light"); await expect(page.getByRole("heading", { name: "Your spaces" })).toBeVisible(); await page.waitForTimeout(800); if (SHOTS) await page.screenshot(shot("light"));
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

  await a.getByRole("button", { name: "Invite family to this space" }).click(); const link = await a.getByLabel("Invite link").inputValue();
  await b.goto(link); await b.getByRole("button", { name: "Join this space" }).click(); await b.waitForURL(/spaces\//); await expect(b.getByText("Shared with you")).toBeVisible();
  await a.reload(); await a.getByRole("button", { name: "Remove" }).click(); await expect(a.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await b.goto(`/spaces/${space}`); await expect(b.getByText("We could not find that page")).toBeVisible();

  await b.goto("/settings"); await b.getByRole("button", { name: "Log out" }).click(); await b.waitForURL((u) => u.pathname === "/"); await b.goto("/home"); await b.waitForURL("**/login?next=*");
  await b.goto("/forgot"); await b.getByLabel("Email").fill(other); await b.getByRole("button", { name: "Send reset link" }).click(); await expect(b.getByRole("status")).toContainText("on its way");
  let mail = ""; await expect(async () => { const l = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=to:${other}`)).json(); mail = (await (await fetch(`http://127.0.0.1:54324/api/v1/message/${l.messages[0].ID}`)).json()).HTML; }).toPass({ timeout: 15_000 });
  await b.goto(mail.match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&")); await b.waitForURL("**/reset"); await b.getByLabel(/New password/).fill("brand-new-pass-7"); await b.getByRole("button", { name: "Save password" }).click(); await b.waitForURL("**/home");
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
  await page.goto(`/spaces/${id}`); await page.getByRole("button", { name: "Scan the whole room" }).click(); await page.getByRole("button", { name: "Start scan" }).click();
  await expect(page.getByText("Photo 2 of 8")).toBeVisible(); await page.getByRole("button", { name: "Finish now" }).click();
  await expect(page.getByText("All done.")).toBeVisible({ timeout: 20_000 }); await expect(page.getByText("0 things found")).toHaveCount(2);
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
