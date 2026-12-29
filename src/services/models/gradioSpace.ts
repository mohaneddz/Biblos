import { ModelError } from "./modelError";

type SpaceConfig = {
  api_prefix?: string;
  dependencies: { id?: number; api_name?: string | false }[];
};

type QueueMessage =
  | { msg: "estimation"; rank: number }
  | { msg: "process_starts" }
  | { msg: "process_completed"; success: boolean; output: { data?: unknown[]; error?: string | null } }
  | { msg: "unexpected_error" | "queue_full"; message?: string }
  | { msg: "heartbeat" | "log" | "progress" | "process_generating" | "close_stream" };

export type SpaceFile = { path: string; url?: string };

/** Runs ahead of ours in the queue, or null once ours has started. */
export type OnQueue = (ahead: number | null) => void;

function failureOf(message: string): ModelError {
  return new ModelError(/quota|gpu duration/i.test(message) ? "quota" : "failed", message);
}

async function* messagesOf(response: Response): AsyncGenerator<QueueMessage> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let waiting = "";
  try {
    for (let step = await reader.read(); !step.done; step = await reader.read()) {
      const events = (waiting + step.value).split("\n\n");
      waiting = events.pop() ?? "";
      for (const event of events) if (event.startsWith("data:")) yield JSON.parse(event.slice(5)) as QueueMessage;
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

/**
 * One visit to a public Hugging Face Space, over Gradio's queue protocol.
 * The official client leaves out hidden button values, which Stable Fast 3D needs.
 */
export async function visitSpace(host: string, token: string, signal: AbortSignal) {
  const root = `https://${host}.hf.space`;
  const auth: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const opening = await fetch(`${root}/config`, { headers: auth, signal });
  if (!opening.ok) throw new ModelError("busy", `The Space answered ${opening.status}.`);
  const config = (await opening.json()) as SpaceConfig;
  const api = `${root}${config.api_prefix ?? ""}`;
  const session = crypto.randomUUID().replace(/-/g, "").slice(0, 12);

  return {
    async upload(picture: Blob): Promise<SpaceFile> {
      const form = new FormData();
      form.append("files", picture, "animal.png");
      const response = await fetch(`${api}/upload`, { method: "POST", headers: auth, body: form, signal });
      if (!response.ok) throw new ModelError("failed", `The upload answered ${response.status}.`);
      const [path] = (await response.json()) as string[];
      return { path, orig_name: "animal.png", mime_type: "image/png", meta: { _type: "gradio.FileData" } } as SpaceFile;
    },

    async run(name: string, data: unknown[], onQueue: OnQueue = () => undefined): Promise<unknown[]> {
      const at = config.dependencies.findIndex((dependency) => dependency.api_name === name);
      if (at < 0) throw new ModelError("failed", `The Space no longer offers "${name}".`);
      const joining = await fetch(`${api}/queue/join`, {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ data, fn_index: config.dependencies[at].id ?? at, session_hash: session, event_data: null, trigger_id: null }),
        signal,
      });
      if (joining.status === 503) throw new ModelError("busy");
      if (!joining.ok) throw failureOf(await joining.text());

      const stream = await fetch(`${api}/queue/data?session_hash=${session}`, { headers: auth, signal });
      if (!stream.ok || !stream.body) throw new ModelError("failed", `The queue answered ${stream.status}.`);
      for await (const message of messagesOf(stream)) {
        if (message.msg === "estimation") onQueue(message.rank);
        if (message.msg === "process_starts") onQueue(null);
        if (message.msg === "queue_full") throw new ModelError("busy");
        if (message.msg === "unexpected_error") throw failureOf(message.message ?? "");
        if (message.msg === "process_completed") {
          if (message.success && message.output.data) return message.output.data;
          throw failureOf(message.output.error ?? "The Space gave no reason.");
        }
      }
      throw new ModelError("failed", "The Space closed the connection early.");
    },
  };
}

/** The first GLB among a Space's outputs. Some versions wrap each output in an update. */
export function glbIn(outputs: unknown[]): string {
  for (const output of outputs) {
    const file = ((output as { value?: unknown } | null)?.value ?? output) as SpaceFile | null;
    if (typeof file?.path === "string" && /\.glb$/i.test(file.path) && file.url) return file.url;
  }
  throw new ModelError("failed", "The Space returned no model.");
}
