import { expect, type Page } from "@playwright/test";
import sharp from "sharp";
export const PASSWORD = "correct-horse-9";
export async function signup(page: Page, name: string) {
  const email = `${name.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
  await page.goto("/signup"); await page.getByLabel("Your name").fill(name); await page.getByLabel("Email").fill(email); await page.getByLabel(/password/i).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click(); await page.waitForURL("**/home");
  return email;
}
/** Second key in the 800x700 photo, where ai-server.mjs reports it. */
const STEEL_KEY = `<circle cx="522" cy="606" r="15" stroke="#e3e6ea" stroke-width="9" fill="none"/><path d="M537 606h96m-24 0v18m16-18v22" stroke="#e3e6ea" stroke-width="9" fill="none"/>`;
/** A drawn desk photo carrying GPS data, so the test can prove that it is removed. */
export async function photo(w: number, h: number, key: [number, number], taken: string) {
  const [x, y] = key;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#cfc4b4"/><rect x="40" y="${h * 0.5}" width="${w - 80}" height="${h * 0.46}" rx="14" fill="#8a5a33"/><path d="M400 540 430 320h270l25 220z" fill="#23262e"/><path d="M425 520 447 338h238l18 182z" fill="#5d86b8"/><rect x="${x}" y="${y}" width="46" height="40" rx="14" fill="#17181c"/><path d="M${x + 44} ${y + 20}h76m-22 0v16m14-16v20" stroke="#c9ccd2" stroke-width="9" fill="none"/><circle cx="${x - 12}" cy="${y + 40}" r="13" fill="#d22f3d"/>${w === 800 ? STEEL_KEY : ""}</svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).withExif({ IFD0: { Copyright: "GPS-MARKER" }, IFD2: { DateTimeOriginal: taken }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "28/1 36/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "77/1 12/1 0/1" } }).toBuffer();
}
export const KEY: Record<string, [number, number]> = { "1000x750": [135, 495], "900x700": [610, 432], "800x700": [112, 432] };
export async function upload(page: Page, size: keyof typeof KEY | string, taken: string, done: RegExp) {
  const [w, h] = size.split("x").map(Number);
  await page.getByTestId("file").setInputFiles({ name: `${size}.jpg`, mimeType: "image/jpeg", buffer: await photo(w, h, KEY[size] ?? [100, 100], taken) });
  await expect(page.getByText(done).first()).toBeVisible({ timeout: 30_000 });
}
/** Opens a place, or makes it, and adds a room to it. Ends on the room's page. */
export async function addSpace(page: Page, name: string, place = "Home") {
  await page.goto("/spaces"); await expect(page.getByRole("heading", { name: "Your places" })).toBeVisible();
  const box = page.getByTestId("container").filter({ has: page.getByRole("heading", { name: place, exact: true }) });
  if (await box.count()) await box.click(); else await page.getByRole("button", { name: place, exact: true }).click();
  await page.waitForURL(/containers\/[0-9a-f-]{36}/); await page.getByLabel("Room name").fill(name); await page.locator("form", { has: page.getByLabel("Room name") }).getByRole("button", { name: "Add" }).click();
  await page.getByRole("link", { name: new RegExp(name) }).click(); await page.waitForURL(/spaces\/[0-9a-f-]{36}/); return page.url().split("/").pop()!;
}
/** Asks, and closes the guide that a clear answer opens, so that the chat below can be read. */
export async function ask(page: Page, text: string) {
  await closeGuide(page); await page.getByLabel("Your question").fill(text); const reply = page.waitForResponse("**/api/ask"); await page.getByRole("button", { name: "Ask", exact: true }).click();
  const r = await (await reply).json(); if (r.intent === "find" && r.matches.length === 1) { await page.getByTestId("step").waitFor(); await closeGuide(page); }
}
export async function closeGuide(page: Page) { if (await page.getByTestId("step").count()) { await page.keyboard.press("Escape"); await expect(page.getByTestId("step")).toHaveCount(0); } }
