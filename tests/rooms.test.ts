import { beforeAll, describe, expect, it } from "vitest";
import { describe as tell } from "@/lib/answers";
import { buildSteps } from "@/lib/navigation";
import { roomNames, scopeOf, SIDE } from "@/lib/rooms";
import { change, EYE, facing, gray, shouldShoot } from "@/lib/scan";
import { search } from "@/lib/search";
import type { Detection, Space } from "@/lib/types";
import { contentWords } from "@/lib/words";
import { A, B, makeDb } from "./db";

const det = (id: string, photo: string, room: string, at: string, more: Partial<Detection> = {}): Detection => ({ id, photo_id: photo, space_id: room, label: "key", label_hi: "चाबी", synonyms: [], appearance: "", area: null, area_box: null, spot: null, confidence: 0.6, source: "ai", seen_at: at, x: 0.1, y: 0.1, w: 0.1, h: 0.1, ...more });
const PLACES = [{ id: "h", name: "Home" }, { id: "o", name: "Office" }, { id: "a", name: "Amit Room" }, { id: "k1", name: "Kitchen" }, { id: "k2", name: "Kitchen" }, { id: "c", name: "Car" }];

describe("naming a place in the question", () => {
  it.each([
    ["office mein meri key kahan hai", "o", ["key"]], ["meri key office mein kahan hai", "o", ["key"]], ["ghar me mera wallet kahan hai", "h", ["wallet"]], ["Where is my wallet in the office?", "o", ["wallet"]],
    ["amit room mein charger kahan hai", "a", ["charger"]], ["home wali key kahan hai", "h", ["key"]], ["ऑफिस में मेरी चाबी कहां है", "o", ["key"]], ["ghar ke andar mera phone kahan hai", "h", ["phone"]],
  ])("%s", (text, id, thing) => { const s = scopeOf(text, PLACES)!; expect(s.ids).toEqual([id]); expect(contentWords(s.rest)).toEqual(thing); });
  it("a place alone is enough when asking what is in it", () => expect(scopeOf("kitchen mein kya hai", PLACES, true)?.ids).toEqual(["k1", "k2"]));
  it("two rooms with the same name are both meant", () => expect(scopeOf("kitchen mein cup kahan hai", PLACES)?.ids).toEqual(["k1", "k2"]));
  it.each(["meri car ki key kahan hai", "where is my office bag", "mera wallet kahan hai", "office mein kahan hai"])("%s names no place", (text) => expect(scopeOf(text, PLACES)).toBeNull());
});

it("the container is said only when there are several", () => {
  const rooms = [{ id: "k", container_id: "h", name: "Kitchen" }, { id: "s", container_id: "hidden", name: "Shared" }] as Space[];
  expect(roomNames(rooms, [{ id: "h", name: "Home" }]).get("k")).toBe("Kitchen");
  const two = roomNames(rooms, [{ id: "h", name: "Home" }, { id: "o", name: "Office" }]); expect(two.get("k")).toBe("Home, Kitchen"); expect(two.get("s")).toBe("Shared");
});
it("the side of the room chosen by the user is part of the answer and the guidance", () => {
  const d = det("1", "p", "s", "2026-01-01T00:00:00Z");
  expect(tell(d, "Key", "Kitchen", "hinglish", undefined, SIDE.left).answer).toContain("Kitchen mein dekha gaya: left side."); expect(tell(d, "Key", "Kitchen", "hi", undefined, SIDE.up).speech).toContain("ऊपर की तरफ़"); expect(tell(d, "Key", "Kitchen", "en", undefined, SIDE.front).answer).toMatch(/seen in Kitchen\. Photo/);
  expect(buildSteps({ detection: d, name: "Key", room: "Kitchen", lang: "en", side: SIDE.right })[1].text).toContain("This photo shows the right side of the room. Stand where");
});
it("of several photos from one visit the clearest wins, but a later visit always wins", () => {
  const scan = [det("small", "p2", "s", "2026-01-01T10:01:00Z", { w: 0.05, h: 0.05 }), det("big", "p1", "s", "2026-01-01T10:00:00Z", { w: 0.3, h: 0.3 })];
  expect(search(["key"], scan, [], []).hits.map((h) => h.detection.id)).toEqual(["big"]);
  const later = [det("moved", "p3", "s", "2026-01-01T11:00:00Z", { w: 0.05, h: 0.05 }), ...scan], r = search(["key"], later, [], []);
  expect(r.hits.map((h) => h.detection.id)).toEqual(["moved"]); expect(r.older).toHaveLength(2);
});

describe("room scan", () => {
  it("takes steady new views and nothing else", () => {
    expect(shouldShoot({ moved: 30, shake: 2, since: 1000 })).toBe(true);
    expect(shouldShoot({ moved: 3, shake: 1, since: 60_000 })).toBe(false); // the phone lies still
    expect(shouldShoot({ moved: 30, shake: 2, since: 300 })).toBe(false); // too soon
    expect(shouldShoot({ moved: 30, shake: 15, since: 1000 })).toBe(false); // blurred, wait
    expect(shouldShoot({ moved: 30, shake: 15, since: 2500 })).toBe(true); // it never rests
    expect(shouldShoot({ moved: 60, shake: 50, since: 9000 })).toBe(false); // far too fast
  });
  it("ignores a change of exposure", () => {
    const pic = (add: number, shift = 0) => gray(new Uint8ClampedArray(EYE.w * EYE.h * 4).map((_, i) => (((i >> 2) + shift) % EYE.w) * 5 + add));
    expect(change(pic(0), pic(60))).toBeLessThan(1); expect(change(pic(0), pic(0, 10))).toBeGreaterThan(12);
  });
  it("knows where the phone points", () => {
    expect(facing(0, 90, 0)).toEqual({ sector: 0, tilt: null }); expect(facing(270, 90, 0)).toEqual({ sector: 3, tilt: null });
    expect(facing(0, 150, 0).tilt).toBe("up"); expect(facing(0, 20, 0).tilt).toBe("down"); expect(facing(0, 0, 0).tilt).toBe("down");
  });
});

describe("containers", () => {
  let as: Awaited<ReturnType<typeof makeDb>>["as"], db: Awaited<ReturnType<typeof makeDb>>["db"], home = "", kitchen = "";
  const denied = /row-level security|permission denied/, one = async (u: string, sql: string, p: unknown[] = []) => (await as<{ id: string }>(u, sql, p))[0].id;
  beforeAll(async () => { ({ db, as } = await makeDb()); home = await one(A, "insert into containers (name) values ('Home') returning id"); kitchen = await one(A, "insert into spaces (name, container_id) values ('Kitchen', $1) returning id", [home]); }, 60_000);
  it("a stranger sees none and can change none", async () => {
    expect(await as(B, "select * from containers")).toEqual([]);
    await as(B, "update containers set name='hacked'"); await as(B, "delete from containers"); expect(await as(A, "select name from containers")).toEqual([{ name: "Home" }]);
    await expect(as(B, "insert into containers (name,owner_id) values ('x',$1)", [A])).rejects.toThrow(denied); await expect(as(null, "select * from containers")).rejects.toThrow(denied);
  });
  it("a room cannot go into someone else's container", async () => {
    await expect(as(B, "insert into spaces (name, container_id) values ('spy', $1)", [home])).rejects.toThrow(/foreign key/);
    const mine = await one(B, "insert into spaces (name) values ('Mine') returning id"); await expect(as(B, "update spaces set container_id=$1 where id=$2", [home, mine])).rejects.toThrow(/foreign key/);
    expect(await as(B, "select name from containers")).toEqual([{ name: "Home" }]); // made for a room without one
  });
  it("someone who shares a room does not see its container", async () => {
    await db.query("insert into space_members (space_id,user_id) values ($1,$2)", [kitchen, B]);
    expect(await as(B, "select 1 from spaces where id=$1", [kitchen])).toHaveLength(1); expect(await as(B, "select 1 from containers where id=$1", [home])).toEqual([]);
  });
  it("a container with rooms cannot be deleted, a room can move", async () => {
    await expect(as(A, "delete from containers where id=$1", [home])).rejects.toThrow(/foreign key/);
    const office = await one(A, "insert into containers (name) values ('Office') returning id"); await as(A, "update spaces set container_id=$1 where id=$2", [office, kitchen]); await as(A, "delete from containers where id=$1", [home]);
    expect(await as(A, "select name from containers")).toEqual([{ name: "Office" }]);
  });
  it("only the five sides are accepted", async () => {
    await as(A, "insert into photos (space_id,width,height,angle) values ($1,1,1,'left')", [kitchen]); await expect(as(A, "insert into photos (space_id,width,height,angle) values ($1,1,1,'behind')", [kitchen])).rejects.toThrow(/check constraint/);
  });
  it("deleting the account removes everything", async () => { await db.query("delete from auth.users where id=$1", [A]); expect((await db.query("select 1 from containers where owner_id=$1 union all select 1 from spaces where owner_id=$1", [A])).rows).toEqual([]); });
});
