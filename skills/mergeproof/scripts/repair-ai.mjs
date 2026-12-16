import { request as http } from "node:http";
import { request as https } from "node:https";

function post(url, body, key) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "http:" ? http : https;
    const headers = {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(body),
    };
    if (key) headers.Authorization = "Bearer " + key;
    // No proxy configuration, redirects, retries or response logging.
    const req = transport(
      url,
      {
        method: "POST",
        agent: false,
        headers,
        signal: AbortSignal.timeout(30000),
      },
      (res) => {
        const chunks = [];
        let size = 0;
        if (res.statusCode !== 200) {
          res.destroy();
          return reject(Error("Model HTTP status " + res.statusCode));
        }
        res.on("error", () => reject(Error("Model response failed")));
        res.on("data", (chunk) => {
          size += chunk.length;
          if (size > 65536) {
            reject(Error("Model response too large"));
            res.destroy();
          } else chunks.push(chunk);
        });
        res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      },
    );
    req.on("error", () => reject(Error("Model request failed or timed out")));
    req.end(body);
  });
}

export async function advise(r, options) {
  if (
    !options ||
    options.share !== true ||
    typeof options.model !== "string" ||
    !options.model.trim() ||
    options.model.length > 200 ||
    typeof options.url !== "string"
  )
    throw Error(
      "Model use requires --ai-url, --model and explicit --share-repair",
    );
  let url;
  try {
    url = new URL(options.url);
  } catch {
    throw Error("Invalid model URL");
  }
  const local = ["127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !["http:", "https:"].includes(url.protocol) ||
    (!local && (options.allowRemote !== true || url.protocol !== "https:"))
  )
    throw Error(
      "Use a loopback IP or explicitly allow a remote HTTPS endpoint with --allow-remote. Omit URL credentials, queries and fragments.",
    );
  const key =
    options.useKey === true ? process.env.MERGEPROOF_AI_KEY : undefined;
  if (options.useKey === true && (!key || !/^\S+$/.test(key)))
    throw Error("Expected MERGEPROOF_AI_KEY");
  const numeric = r.op === "lte";
  const data = numeric
    ? {
        operation: r.op,
        current: r.edit.previous,
        minimum: r.edit.minimum,
        maximum: r.edit.maximum,
      }
    : {
        operation: r.op,
        currentCount: r.edit.previous.length,
        proposedCount: r.edit.replacement.length,
      };
  const instruction =
    "Explain this clean merge failure. Both parents passed independently. Return only a JSON object with a short explanation string" +
    (numeric
      ? " and an integer capacity between minimum and maximum. Prefer the minimum needed to support both requests."
      : " describing the proposed addition of missing entries to a provider list.") +
    " Mention the policy trade-off. No code.";
  const raw = await post(
    url,
    JSON.stringify({
      model: options.model,
      messages: [
        { role: "system", content: instruction },
        { role: "user", content: JSON.stringify(data) },
      ],
      stream: false,
    }),
    key,
  );
  let reply;
  try {
    reply = JSON.parse(JSON.parse(raw).choices[0].message.content);
  } catch {
    throw Error("Invalid model response");
  }
  if (
    !reply ||
    typeof reply.explanation !== "string" ||
    !reply.explanation.trim() ||
    reply.explanation.length > 2000 ||
    Object.keys(reply).some(
      (k) => k !== "explanation" && !(numeric && k === "capacity"),
    ) ||
    (numeric &&
      (!Number.isSafeInteger(reply.capacity) ||
        reply.capacity < data.minimum ||
        reply.capacity > data.maximum))
  )
    throw Error("Expected a bounded model suggestion and explanation only");
  return {
    model: options.model,
    local,
    shared: data,
    explanation: reply.explanation,
    ...(numeric ? { capacity: reply.capacity } : {}),
  };
}
