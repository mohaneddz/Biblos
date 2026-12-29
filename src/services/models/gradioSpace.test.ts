import { afterEach, describe, expect, it, vi } from "vitest";
import { glbIn, visitSpace } from "./gradioSpace";

const signal = new AbortController().signal;

/** A Space whose queue answers with the given messages, cut into awkward pieces on the way. */
function answering(...messages: object[]) {
  const text = messages.map((message) => `data: ${JSON.stringify(message)}\n\n`).join("");
  vi.stubGlobal("fetch", async (address: string) => {
    if (address.endsWith("/config")) return Response.json({ api_prefix: "/gradio_api", dependencies: [{ id: 7, api_name: "build" }] });
    if (address.endsWith("/queue/join")) return Response.json({ event_id: "e" });
    const bytes = new TextEncoder().encode(text);
    return new Response(
      new ReadableStream({
        start(controller) {
          for (let at = 0; at < bytes.length; at += 17) controller.enqueue(bytes.slice(at, at + 17));
          controller.close();
        },
      }),
    );
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("visitSpace", () => {
  it("follows the queue to the result", async () => {
    answering({ msg: "estimation", rank: 3 }, { msg: "heartbeat" }, { msg: "process_starts" }, { msg: "process_completed", success: true, output: { data: ["model"] } });
    const places: (number | null)[] = [];
    const space = await visitSpace("some-space", "", signal);
    expect(await space.run("build", [], (ahead) => places.push(ahead))).toEqual(["model"]);
    expect(places).toEqual([3, null]);
  });

  it("tells a used-up allowance apart from other failures", async () => {
    answering({ msg: "process_completed", success: false, output: { error: "You have exceeded your ZeroGPU quota (120s requested vs. 87s left)." } });
    await expect((await visitSpace("some-space", "", signal)).run("build", [])).rejects.toMatchObject({ reason: "quota" });
    answering({ msg: "process_completed", success: false, output: { error: null } });
    await expect((await visitSpace("some-space", "", signal)).run("build", [])).rejects.toMatchObject({ reason: "failed" });
  });

  it("does not wait forever when the connection drops", async () => {
    answering({ msg: "process_starts" });
    await expect((await visitSpace("some-space", "", signal)).run("build", [])).rejects.toMatchObject({ reason: "failed" });
  });
});

describe("glbIn", () => {
  it("finds the model whether or not the output is wrapped in an update", () => {
    const file = { path: "/tmp/out.glb", url: "https://space/out.glb" };
    expect(glbIn([null, { __type__: "update" }, { value: file, __type__: "update" }])).toBe(file.url);
    expect(glbIn([{ path: "/tmp/turn.mp4", url: "https://space/turn.mp4" }, file])).toBe(file.url);
    expect(() => glbIn([null])).toThrow();
  });
});
