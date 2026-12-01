import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  type RulesTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";
import { ALICE, BOB, newTestEnvironment, seed } from "./helpers";

let env: RulesTestEnvironment;

const png = (bytes = 8) => new Uint8Array(bytes).fill(1) as unknown as Uint8Array<ArrayBuffer>;
const PNG = { contentType: "image/png" };

beforeAll(async () => {
  env = await newTestEnvironment();
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearStorage();
  await env.clearFirestore();
  await seed(env, { calendarId: "kontoret", owner: ALICE });
});

describe("calendar uploads", () => {
  it("are world readable", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await uploadBytes(ref(context.storage(), "kontoret/user-1"), png(), PNG);
    });
    await assertSucceeds(getBytes(ref(env.unauthenticatedContext().storage(), "kontoret/user-1")));
  });

  it("lets the calendar owner upload an avatar", async () => {
    await assertSucceeds(
      uploadBytes(ref(env.authenticatedContext(ALICE).storage(), "kontoret/user-1"), png(), PNG),
    );
  });

  it("lets visitors upload and delete public calendar avatars", async () => {
    await assertSucceeds(
      uploadBytes(ref(env.authenticatedContext(BOB).storage(), "kontoret/user-1"), png(), PNG),
    );
    await assertSucceeds(
      deleteObject(ref(env.unauthenticatedContext().storage(), "kontoret/user-1")),
    );
  });

  it("lets an unauthenticated visitor upload to a public calendar", async () => {
    await assertSucceeds(
      uploadBytes(ref(env.unauthenticatedContext().storage(), "kontoret/user-1"), png(), PNG),
    );
  });

  it("only lets the owner upload and delete private calendar avatars", async () => {
    await seed(env, { calendarId: "kontoret", owner: ALICE, isPublic: false });
    const owner = ref(env.authenticatedContext(ALICE).storage(), "kontoret/user-1");
    const stranger = ref(env.authenticatedContext(BOB).storage(), "kontoret/user-1");
    const guest = ref(env.unauthenticatedContext().storage(), "kontoret/user-1");
    await assertFails(uploadBytes(stranger, png(), PNG));
    await assertFails(uploadBytes(guest, png(), PNG));
    await assertSucceeds(uploadBytes(owner, png(), PNG));
    await assertFails(deleteObject(stranger));
    await assertFails(deleteObject(guest));
    await assertSucceeds(deleteObject(owner));
  });

  it("rejects non-image content types", async () => {
    await assertFails(
      uploadBytes(ref(env.authenticatedContext(ALICE).storage(), "kontoret/user-1"), png(), {
        contentType: "application/pdf",
      }),
    );
  });

  it("rejects files over 2 MB", async () => {
    await assertFails(
      uploadBytes(
        ref(env.authenticatedContext(ALICE).storage(), "kontoret/user-1"),
        png(2 * 1024 * 1024 + 1),
        PNG,
      ),
    );
  });
});

describe("everything else", () => {
  it("is denied", async () => {
    await assertFails(
      uploadBytes(
        ref(env.authenticatedContext(ALICE).storage(), "random/path/file.png"),
        png(),
        PNG,
      ),
    );
  });
});
