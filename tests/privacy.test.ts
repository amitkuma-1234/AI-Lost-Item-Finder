import { beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { A, B, makeDb } from "./db";

let as: Awaited<ReturnType<typeof makeDb>>["as"];
let db: Awaited<ReturnType<typeof makeDb>>["db"];
let space = "", photo = "", det = "", item = "";
const denied = /row-level security|permission denied/;

beforeAll(async () => {
  ({ db, as } = await makeDb());
  space = (await as<{ id: string }>(A, "insert into spaces (name) values ('Bedroom') returning id"))[0].id;
  photo = (await as<{ id: string }>(A, "insert into photos (space_id,width,height) values ($1,100,100) returning id", [space]))[0].id;
  det = (await as<{ id: string }>(A, "insert into detections (photo_id,space_id,label,x,y,w,h,seen_at) values ($1,$2,'car key',.1,.1,.2,.2,now()) returning id", [photo, space]))[0].id;
  item = (await as<{ id: string }>(A, "insert into items (name) values ('my car key') returning id"))[0].id;
  await as(A, "insert into item_sightings (item_id,detection_id) values ($1,$2)", [item, det]);
  await as(A, "insert into storage.objects (bucket_id,name,owner_id) values ('photos',$1,$2)", [`${space}/${photo}.jpg`, A]);
}, 60000);

describe("one user can never see another user's data", () => {
  const tables = ["spaces", "photos", "detections", "items", "item_sightings", "space_links", "space_members", "space_invites", "ai_usage", "storage.objects"];
  it.each(tables)("%s is empty for a stranger", async (t) => expect(await as(B, `select * from ${t}`)).toEqual([]));
  it("a stranger sees only their own profile", async () => expect((await as<{ id: string }>(B, "select id from profiles")).map((r) => r.id)).toEqual([B]));
  it.each([...tables.slice(0, 9), "profiles"])("%s is closed to logged-out visitors", async (t) => {
    await expect(as(null, `select * from ${t}`)).rejects.toThrow(denied);
  });
  it("logged-out visitors get no files", async () => expect(await as(null, "select * from storage.objects")).toEqual([]));
  it("every public table has row-level security on", async () => {
    const r = await db.query("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity");
    expect(r.rows).toEqual([]);
  });
  it("the owner does see their data", async () => {
    for (const t of ["spaces", "photos", "detections", "items", "item_sightings", "storage.objects"]) expect(await as(A, `select * from ${t}`)).toHaveLength(1);
  });
});

describe("a stranger cannot write into someone else's space", () => {
  it("photo", () => expect(as(B, "insert into photos (space_id,width,height) values ($1,1,1)", [space])).rejects.toThrow(denied));
  it("detection", () => expect(as(B, "insert into detections (photo_id,space_id,label,x,y,w,h,seen_at) values ($1,$2,'x',0,0,.1,.1,now())", [photo, space])).rejects.toThrow(denied));
  it("file", () => expect(as(B, "insert into storage.objects (bucket_id,name) values ('photos',$1)", [`${space}/${photo}.jpg`])).rejects.toThrow(denied));
  it("claiming another user as owner", () => expect(as(B, "insert into spaces (name,owner_id) values ('x',$1)", [A])).rejects.toThrow(denied));
  it("joining without an invite", () => expect(as(B, "insert into space_members values ($1,$2)", [space, B])).rejects.toThrow(denied));
  it("linking their item to my detection", async () => {
    const mine = (await as<{ id: string }>(B, "insert into items (name) values ('b') returning id"))[0].id;
    await expect(as(B, "insert into item_sightings (item_id,detection_id) values ($1,$2)", [mine, det])).rejects.toThrow(denied);
  });
  it("updates and deletes touch nothing", async () => {
    await as(B, "update detections set label='hacked'"); await as(B, "delete from photos"); await as(B, "delete from spaces"); await as(B, "delete from items where name='my car key'");
    expect(await as(A, "select 1 from detections where label='car key'")).toHaveLength(1);
    expect(await as(A, "select 1 from items")).toHaveLength(1);
  });
  it("a photo cannot be moved to another space", () => expect(as(A, "update photos set space_id=$1", [space])).rejects.toThrow(denied));
});

describe("family sharing", () => {
  const token = "secret-token", hash = createHash("sha256").update(token).digest("hex");
  it("a stranger cannot create an invite", () => expect(as(B, "insert into space_invites (space_id,token_hash) values ($1,$2)", [space, hash])).rejects.toThrow(denied));
  it("a wrong token is refused", () => expect(as(B, "select accept_invite('nope')")).rejects.toThrow(/invalid or expired/));
  it("invite, view, remove", async () => {
    await as(A, "insert into spaces (name) values ('Private office')");
    await as(A, "insert into space_invites (space_id,token_hash) values ($1,$2)", [space, hash]);
    await as(B, "select accept_invite($1)", [token]);
    expect(await as(B, "select * from spaces")).toHaveLength(1); // only the shared one
    expect(await as(B, "select * from photos")).toHaveLength(1);
    expect(await as(B, "select * from items where name='my car key'")).toEqual([]); // names stay private
    await as(B, "delete from photos"); // members cannot delete my photo
    expect(await as(A, "select * from photos")).toHaveLength(1);
    await as(A, "delete from space_members where user_id=$1", [B]);
    expect(await as(B, "select * from spaces")).toEqual([]);
    expect(await as(B, "select * from storage.objects")).toEqual([]);
  });
  it("an invite works once", () => expect(as(B, "select accept_invite($1)", [token])).rejects.toThrow(/invalid or expired/));
  it("an expired invite is refused", async () => {
    await as(A, "insert into space_invites (space_id,token_hash,expires_at) values ($1,$2,now()-interval '1 minute')", [space, createHash("sha256").update("old").digest("hex")]);
    await expect(as(B, "select accept_invite('old')")).rejects.toThrow(/invalid or expired/);
  });
});

describe("limits and deletion", () => {
  it("AI calls stop at the hourly limit, per user", async () => {
    await db.query("insert into ai_usage (user_id,kind) select $1,'chat' from generate_series(1,59)", [A]);
    const use = async (u: string) => (await as<{ ok: boolean }>(u, "select consume_ai_quota('chat') ok"))[0].ok;
    expect(await use(A)).toBe(true); expect(await use(A)).toBe(false); expect(await use(B)).toBe(true);
  });
  it("users cannot erase their usage", () => expect(as(A, "delete from ai_usage")).rejects.toThrow(denied));
  it("deleting the account removes every row", async () => {
    await db.query("delete from auth.users where id=$1", [A]);
    for (const t of ["spaces", "photos", "detections", "item_sightings", "space_invites"]) expect((await db.query(`select 1 from ${t}`)).rows).toEqual([]);
    expect((await db.query("select 1 from items where owner_id=$1", [A])).rows).toEqual([]);
  });
});
