export type Trace = {
  model?: string;
  stage?: string;
  rejections?: string[];
  bank_size?: number;
  input_chars?: number;
  used?: string;
  endpoint: "ollama" | "examine" | "follow-up";
  turn: number;
  result: string;
  retrieval?: string;
  retrieval_ms?: number;
  answer_signal?: string;
  policy?: string;
  policy_reason?: string;
  decision_origin?: string;
  generation_failure?: string;
  candidate_count?: number;
  reserve_count?: number;
  topic_hits?: number;
  report_hits?: number;
  covered_sources?: number;
  elapsed_ms: number;
  http?: number;
  llm_ms?: number;
  attempts?: number;
  load_ms?: number;
  prompt_eval_ms?: number;
  eval_ms?: number;
  inference_ms?: number;
  inference_interrupted?: boolean;
  refill_interrupted?: boolean;
  eval_count?: number;
  prompt_eval_count?: number;
  tokens_per_second?: number;
  reserve_answer_hits?: number;
  upstream_status?: number;
};
const messages: Record<string, string> = {
  model_auth: "Periksa login dan akses model di Ollama",
  model_limit: "Batas permintaan model tercapai",
  ollama_timeout: "Model melewati batas waktu",
  client_timeout: "Waktu tunggu aplikasi habis",
  model_missing: "Model yang dipilih belum tersedia",
  ollama_offline: "Ollama tidak terhubung",
  ollama_transport: "Koneksi ke Ollama terganggu",
  ollama_http: "Ollama menolak permintaan",
  ollama_protocol: "Respons Ollama tidak terbaca",
  ungrounded: "Pertanyaan gagal diverifikasi",
  busy: "Layanan sedang sibuk",
  backend_offline: "Backend lokal tidak terhubung",
  backend_old: "Perbarui backend untuk diagnosis Ollama",
  invalid_exam: "Materi tidak lolos pemeriksaan format",
  ollama_unavailable: "Permintaan Ollama gagal",
  invalid_response: "Respons backend tidak terbaca",
  client_validation: "Pertanyaan berulang atau sumber tidak sesuai",
};
export function describe(key: string) {
  return messages[key] ?? "Layanan pertanyaan belum siap";
}
export async function callLocal(
  endpoint: Trace["endpoint"],
  turn: number,
  log: Trace[],
  init: RequestInit,
  cloud = false,
) {
  const start = performance.now();
  const event: Trace = {
    endpoint,
    turn,
    result: "backend_offline",
    elapsed_ms: 0,
  };
  try {
    const res = await fetch(
      "http://127.0.0.1:8000/v1/" +
        endpoint +
        (cloud && endpoint === "ollama" ? "?cloud=true" : ""),
      {
        ...init,
        cache: "no-store",
        redirect: "error",
      },
    );
    event.http = res.status;
    event.result = "invalid_response";
    const data = await res.json().catch(() => null);
    if (["qwen2.5:3b", "kimi-k2.6:cloud"].includes(data?.model))
      event.model = data.model;
    if (["hybrid","bm25","bm25_fallback","none"].includes(data?.retrieval))
      event.retrieval = data.retrieval;
    if (Number.isFinite(data?.retrieval_ms)) event.retrieval_ms = data.retrieval_ms;
    if (["conflict","possible_conflict","vague","unverified"].includes(data?.answer_signal))
      event.answer_signal = data.answer_signal;
    if (["advance","probe","review"].includes(data?.policy)) event.policy = data.policy;
    if (["model","model_with_evidence","model_bank","prepared","policy","validated_reserve"].includes(data?.decision_origin))
      event.decision_origin = data.decision_origin;
    if (data?.inference_interrupted === true) event.inference_interrupted = true;
    if (data?.refill_interrupted === true) event.refill_interrupted = true;
    if (Number.isFinite(data?.candidate_count)) event.candidate_count = data.candidate_count;
    if (Array.isArray(data?.reserves)) event.reserve_count = data.reserves.length;
    if (["validation","timeout","transport"].includes(data?.generation_failure))
      event.generation_failure = data.generation_failure;
    if (["silence","probe_disabled","depth_limit","conflict","already_clarified",
         "missing_evidence","supported_detail","clarified","off_topic","partial"].includes(data?.policy_reason))
      event.policy_reason = data.policy_reason;
    if (["plan", "route"].includes(data?.stage)) event.stage = data.stage;
    if (Array.isArray(data?.rejections))
      event.rejections = data.rejections
        .filter(
          (k: unknown) => typeof k === "string" && /^[a-z_]{2,40}$/.test(k),
        )
        .slice(0, 10);
    if (data)
      for (const k of [
        "topic_hits", "report_hits", "covered_sources",
        "input_chars",
        "bank_size",
        "llm_ms",
        "load_ms",
        "prompt_eval_ms",
        "eval_ms",
        "attempts",
        "inference_ms","eval_count","prompt_eval_count","tokens_per_second","reserve_answer_hits",
        "upstream_status",
      ] as const)
        if (Number.isFinite(data[k])) event[k] = data[k];
    if (!res.ok) {
      event.result =
        typeof data?.detail === "string" && Object.hasOwn(messages, data.detail)
          ? data.detail
          : ((
              {
                404: "backend_old",
                429: "busy",
                502: "ungrounded",
                503: "ollama_unavailable",
                504: "ollama_timeout",
              } as Record<number, string>
            )[res.status] ?? "http_" + res.status);
    } else if (data && typeof data === "object" && !Array.isArray(data)) {
      event.result =
        endpoint === "ollama"
          ? data.available === true
            ? "ready"
            : "invalid_response"
          : "ok";
    }
    return { data, event };
  } catch {
    if (init.signal?.aborted)
      event.result =
        init.signal.reason?.name === "TimeoutError"
          ? "client_timeout"
          : "cancelled";
    return { data: null, event };
  } finally {
    event.elapsed_ms = Math.round(performance.now() - start);
    log.push(event);
  }
}

