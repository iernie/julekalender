import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { ALICE, BOB, newTestEnvironment, seed, seedLegacyCalendar, user } from "./helpers";

let env: RulesTestEnvironment;
let drawWinner: typeof import("../functions/src/index").drawWinner;
let resetWinner: typeof import("../functions/src/index").resetWinner;
let deleteCalendar: typeof import("../functions/src/index").deleteCalendar;

beforeAll(async () => {
  process.env.GCLOUD_PROJECT = "demo-julekal-rules-test";
  env = await newTestEnvironment();
  ({ drawWinner, resetWinner, deleteCalendar } = await import("../functions/src/index"));
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

const draw = (uid?: string) =>
  drawWinner.run({
    data: { calendarId: "kontoret", day: "1" },
    auth: uid ? { uid, token: {} } : undefined,
  } as Parameters<typeof drawWinner.run>[0]);
const reset = (uid?: string) =>
  resetWinner.run({
    data: { calendarId: "kontoret", day: "1" },
    auth: uid ? { uid, token: {} } : undefined,
  } as Parameters<typeof resetWinner.run>[0]);
const remove = (uid?: string) =>
  deleteCalendar.run({
    data: { calendarId: "kontoret" },
    auth: uid ? { uid, token: {} } : undefined,
  } as Parameters<typeof deleteCalendar.run>[0]);

describe("drawWinner", () => {
  it.each([undefined, BOB])("lets a public visitor draw (uid: %s)", async (uid) => {
    await seed(env, { calendarId: "kontoret", owner: ALICE });

    await expect(draw(uid)).resolves.toMatchObject({ id: "user-1" });
    const snapshot = await getDoc(
      doc(env.unauthenticatedContext().firestore(), "calendars/kontoret/users/user-1"),
    );
    expect(snapshot.data()?.won).toEqual(["1"]);
    await expect(draw(uid)).rejects.toMatchObject({ code: "already-exists" });
  });

  it("rejects an unauthenticated draw on a private calendar", async () => {
    await seed(env, { calendarId: "kontoret", owner: ALICE, isPublic: false });
    await expect(draw()).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("rejects a non-owner draw on a private calendar", async () => {
    await seed(env, { calendarId: "kontoret", owner: ALICE, isPublic: false });
    await expect(draw(BOB)).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("lets the owner draw on a private calendar", async () => {
    await seed(env, { calendarId: "kontoret", owner: ALICE, isPublic: false });
    await expect(draw(ALICE)).resolves.toMatchObject({ id: "user-1" });
  });

  it("treats a legacy calendar without a public field as public", async () => {
    await seedLegacyCalendar(env, "kontoret", ALICE);
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "calendars/kontoret/users/user-1"), user("user-1"));
    });
    await expect(draw()).resolves.toMatchObject({ id: "user-1" });
  });
});

describe("calendar management callables", () => {
  it("lets public visitors reset a winner", async () => {
    await seed(env, { calendarId: "kontoret", owner: ALICE, won: ["1"] });
    await expect(reset()).resolves.toEqual({ reset: 1 });
    const snapshot = await getDoc(
      doc(env.unauthenticatedContext().firestore(), "calendars/kontoret/users/user-1"),
    );
    expect(snapshot.data()?.won).toEqual([]);
  });

  it("lets a public visitor delete a calendar and its users", async () => {
    await seed(env, { calendarId: "kontoret", owner: ALICE });
    await expect(remove()).resolves.toEqual({ deleted: 1 });
    await env.withSecurityRulesDisabled(async (context) => {
      expect((await getDoc(doc(context.firestore(), "calendars/kontoret"))).exists()).toBe(false);
      expect(
        (await getDoc(doc(context.firestore(), "calendars/kontoret/users/user-1"))).exists(),
      ).toBe(false);
    });
  });

  it.each([undefined, BOB])(
    "rejects private calendar management by visitors (uid: %s)",
    async (uid) => {
      await seed(env, { calendarId: "kontoret", owner: ALICE, isPublic: false, won: ["1"] });
      const code = uid ? "permission-denied" : "unauthenticated";
      await expect(reset(uid)).rejects.toMatchObject({ code });
      await expect(remove(uid)).rejects.toMatchObject({ code });
      await expect(reset(ALICE)).resolves.toEqual({ reset: 1 });
      await expect(remove(ALICE)).resolves.toEqual({ deleted: 1 });
    },
  );
});
