# api/clare_core.py
import os
import re
import math
import time
import json
from typing import List, Dict, Tuple, Optional

from docx import Document

from .config import (
    client,
    DEFAULT_MODEL,
    EMBEDDING_MODEL,
    DEFAULT_COURSE_TOPICS,
    CLARE_SYSTEM_PROMPT,
    LEARNING_MODE_INSTRUCTIONS,
)

from langsmith import traceable
from langsmith.run_helpers import set_run_metadata


# ============================
# Token helpers (optional tiktoken)
# ============================
def _safe_import_tiktoken():
    try:
        import tiktoken  # type: ignore
        return tiktoken
    except Exception:
        return None


def _approx_tokens(text: str) -> int:
    if not text:
        return 0
    return max(1, int(len(text) / 4))


def _count_text_tokens(text: str, model: str = "") -> int:
    tk = _safe_import_tiktoken()
    if tk is None:
        return _approx_tokens(text)

    try:
        enc = tk.encoding_for_model(model) if model else tk.get_encoding("cl100k_base")
    except Exception:
        enc = tk.get_encoding("cl100k_base")

    return len(enc.encode(text or ""))


def _count_messages_tokens(messages: List[Dict[str, str]], model: str = "") -> int:
    # engineering approximation for chat messages overhead
    total = 0
    for m in messages or []:
        total += 4
        total += _count_text_tokens(str(m.get("role", "")), model=model)
        total += _count_text_tokens(str(m.get("content", "")), model=model)
    total += 2
    return total


def _truncate_to_tokens(text: str, max_tokens: int, model: str = "") -> str:
    if not text:
        return text

    tk = _safe_import_tiktoken()
    if tk is None:
        total = _approx_tokens(text)
        if total <= max_tokens:
            return text
        ratio = max_tokens / max(1, total)
        cut = max(50, min(len(text), int(len(text) * ratio)))
        s = text[:cut]
        while _approx_tokens(s) > max_tokens and len(s) > 50:
            s = s[: int(len(s) * 0.9)]
        return s

    try:
        enc = tk.encoding_for_model(model) if model else tk.get_encoding("cl100k_base")
    except Exception:
        enc = tk.get_encoding("cl100k_base")

    ids = enc.encode(text or "")
    if len(ids) <= max_tokens:
        return text
    return enc.decode(ids[:max_tokens])


# ----------------------------
# Speed knobs (HARD LIMITS)
# ----------------------------
# 1) history 最近 10 轮
MAX_HISTORY_TURNS = int(os.getenv("CLARE_MAX_HISTORY_TURNS", "10"))

# 2) rag 最多 4 条每条 500 tokens 已在 rag_engine.py 实现
# 这里仅控制“注入到 LLM prompt 的总 tokens”，避免 prompt 爆炸
MAX_RAG_TOKENS_IN_PROMPT = int(os.getenv("CLARE_MAX_RAG_TOKENS", "2000"))

# 3) max_new_tokens 默认 384
DEFAULT_MAX_OUTPUT_TOKENS = int(os.getenv("CLARE_MAX_OUTPUT_TOKENS", "384"))


# ---------- syllabus 解析 ----------
def parse_syllabus_docx(file_path: str, max_lines: int = 15) -> List[str]:
    topics: List[str] = []
    try:
        doc = Document(file_path)
        for para in doc.paragraphs:
            text = para.text.strip()
            if not text:
                continue
            topics.append(text)
            if len(topics) >= max_lines:
                break
    except Exception as e:
        topics = [f"[Error parsing syllabus: {e}]"]
    return topics


# ---------- 简单“弱项”检测 ----------
WEAKNESS_KEYWORDS = [
    "don't understand",
    "do not understand",
    "not understand",
    "not sure",
    "confused",
    "hard to",
    "difficult",
    "struggle",
    "不会",
    "不懂",
    "看不懂",
    "搞不清",
    "很难",
]

# ---------- 简单“掌握”检测 ----------
MASTERY_KEYWORDS = [
    "got it",
    "makes sense",
    "now i see",
    "i see",
    "understand now",
    "clear now",
    "easy",
    "no problem",
    "没问题",
    "懂了",
    "明白了",
    "清楚了",
]


def update_weaknesses_from_message(message: str, weaknesses: List[str]) -> List[str]:
    lower_msg = (message or "").lower()
    if any(k in lower_msg for k in WEAKNESS_KEYWORDS):
        weaknesses = weaknesses or []
        weaknesses.append(message)
    return weaknesses


def update_cognitive_state_from_message(
    message: str,
    state: Optional[Dict[str, int]],
) -> Dict[str, int]:
    if state is None:
        state = {"confusion": 0, "mastery": 0}

    lower_msg = (message or "").lower()
    if any(k in lower_msg for k in WEAKNESS_KEYWORDS):
        state["confusion"] = state.get("confusion", 0) + 1
    if any(k in lower_msg for k in MASTERY_KEYWORDS):
        state["mastery"] = state.get("mastery", 0) + 1
    return state


def describe_cognitive_state(state: Optional[Dict[str, int]]) -> str:
    if not state:
        return "unknown"
    confusion = state.get("confusion", 0)
    mastery = state.get("mastery", 0)
    if confusion >= 2 and confusion >= mastery + 1:
        return "student shows signs of HIGH cognitive load (often confused)."
    elif mastery >= 2 and mastery >= confusion + 1:
        return "student seems COMFORTABLE; material may be slightly easy."
    else:
        return "mixed or uncertain cognitive state."


# ---------- Session Memory ----------
def build_session_memory_summary(
    history: List[Tuple[str, str]],
    weaknesses: Optional[List[str]],
    cognitive_state: Optional[Dict[str, int]],
    max_questions: int = 3,
    max_weaknesses: int = 2,
) -> str:
    parts: List[str] = []

    if history:
        recent_qs = [u for (u, _a) in history[-max_questions:]]
        trimmed_qs = []
        for q in recent_qs:
            q = (q or "").strip()
            if len(q) > 120:
                q = q[:117] + "..."
            if q:
                trimmed_qs.append(q)
        if trimmed_qs:
            parts.append("Recent student questions: " + " | ".join(trimmed_qs))

    if weaknesses:
        recent_weak = weaknesses[-max_weaknesses:]
        trimmed_weak = []
        for w in recent_weak:
            w = (w or "").strip()
            if len(w) > 120:
                w = w[:117] + "..."
            if w:
                trimmed_weak.append(w)
        if trimmed_weak:
            parts.append("Recent difficulties: " + " | ".join(trimmed_weak))

    if cognitive_state:
        parts.append("Cognitive state: " + describe_cognitive_state(cognitive_state))

    if not parts:
        return (
            "No prior session memory. Start with a short explanation and ask a quick check-up question."
        )

    return " | ".join(parts)


# ---------- 语言检测 ----------
def detect_language(message: str, preference: str) -> str:
    if preference in ("English", "中文"):
        return preference
    if re.search(r"[\u4e00-\u9fff]", message or ""):
        return "中文"
    return "English"


def build_error_message(
    e: Exception,
    lang: str,
    op: str = "chat",
) -> str:
    if lang == "中文":
        prefix = {
            "chat": "抱歉，刚刚在和模型对话时出现了一点问题。",
            "quiz": "抱歉，刚刚在生成测验题目时出现了一点问题。",
            "summary": "抱歉，刚刚在生成总结时出现了一点问题。",
        }.get(op, "抱歉，刚刚出现了一点问题。")
        return prefix + " 请稍后再试一次，或者换个问法试试。"

    prefix_en = {
        "chat": "Sorry, I ran into a problem while talking to the model.",
        "quiz": "Sorry, there was a problem while generating the quiz.",
        "summary": "Sorry, there was a problem while generating the summary.",
    }.get(op, "Sorry, something went wrong just now.")
    return prefix_en + " Please try again in a moment or rephrase your request."


# ---------- Session 状态展示 ----------
def render_session_status(
    learning_mode: str,
    weaknesses: Optional[List[str]],
    cognitive_state: Optional[Dict[str, int]],
) -> str:
    lines: List[str] = []
    lines.append("### Session status\n")
    lines.append(f"- Learning mode: **{learning_mode}**")
    lines.append(f"- Cognitive state: {describe_cognitive_state(cognitive_state)}")

    if weaknesses:
        lines.append("- Recent difficulties (last 3):")
        for w in weaknesses[-3:]:
            lines.append(f"  - {w}")
    else:
        lines.append("- Recent difficulties: *(none yet)*")

    return "\n".join(lines)


# ---------- Similarity helpers ----------
def _normalize_text(text: str) -> str:
    text = (text or "").lower().strip()
    text = re.sub(r"[^\w\s]", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text


def _jaccard_similarity(a: str, b: str) -> float:
    tokens_a = set(a.split())
    tokens_b = set(b.split())
    if not tokens_a or not tokens_b:
        return 0.0
    return len(tokens_a & tokens_b) / len(tokens_a | tokens_b)


def cosine_similarity(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)


@traceable(run_type="embedding", name="get_embedding")
def get_embedding(text: str) -> Optional[List[float]]:
    try:
        resp = client.embeddings.create(
            model=EMBEDDING_MODEL,
            input=[text],
        )
        return resp.data[0].embedding
    except Exception as e:
        print(f"[Embedding error] {repr(e)}")
        return None


def find_similar_past_question(
    message: str,
    history: List[Tuple[str, str]],
    jaccard_threshold: float = 0.65,
    embedding_threshold: float = 0.85,
    max_turns_to_check: int = 6,
) -> Optional[Tuple[str, str, float]]:
    norm_msg = _normalize_text(message)
    if not norm_msg:
        return None

    best_sim_j = 0.0
    best_pair_j: Optional[Tuple[str, str]] = None
    checked = 0

    for user_q, assistant_a in reversed(history):
        checked += 1
        if checked > max_turns_to_check:
            break

        norm_hist_q = _normalize_text(user_q)
        if not norm_hist_q:
            continue

        if norm_msg == norm_hist_q:
            return user_q, assistant_a, 1.0

        sim_j = _jaccard_similarity(norm_msg, norm_hist_q)
        if sim_j > best_sim_j:
            best_sim_j = sim_j
            best_pair_j = (user_q, assistant_a)

    if best_pair_j and best_sim_j >= jaccard_threshold:
        return best_pair_j[0], best_pair_j[1], best_sim_j

    if not history:
        return None

    msg_emb = get_embedding(message)
    if msg_emb is None:
        return None

    best_sim_e = 0.0
    best_pair_e: Optional[Tuple[str, str]] = None
    checked = 0

    for user_q, assistant_a in reversed(history):
        checked += 1
        if checked > max_turns_to_check:
            break

        hist_emb = get_embedding(user_q)
        if hist_emb is None:
            continue

        sim_e = cosine_similarity(msg_emb, hist_emb)
        if sim_e > best_sim_e:
            best_sim_e = sim_e
            best_pair_e = (user_q, assistant_a)

    if best_pair_e and best_sim_e >= embedding_threshold:
        return best_pair_e[0], best_pair_e[1], best_sim_e

    return None


def _log_prompt_token_breakdown(
    messages: List[Dict[str, str]],
    system_prompt: str,
    rag_context: str,
    trimmed_history: List[Tuple[str, str]],
    user_message: str,
    model_name: str,
):
    stats = {
        "system_tokens": _count_text_tokens(system_prompt, model=model_name),
        "rag_tokens": _count_text_tokens(rag_context or "", model=model_name),
        "history_tokens": sum(
            _count_text_tokens(u or "", model=model_name) + _count_text_tokens(a or "", model=model_name)
            for u, a in (trimmed_history or [])
        ),
        "user_tokens": _count_text_tokens(user_message or "", model=model_name),
        "prompt_tokens_total_est": _count_messages_tokens(messages, model=model_name),
        "history_turns_kept": len(trimmed_history or []),
        "max_rag_tokens_in_prompt": MAX_RAG_TOKENS_IN_PROMPT,
        "max_output_tokens": DEFAULT_MAX_OUTPUT_TOKENS,
        "model": model_name or DEFAULT_MODEL,
    }
    print("[LLM_PROMPT_TOKENS] " + json.dumps(stats, ensure_ascii=False))
    return stats


@traceable(run_type="llm", name="safe_chat_completion_profiled")
def safe_chat_completion_profiled(
    model_name: str,
    messages: List[Dict[str, str]],
    lang: str,
    op: str = "chat",
    temperature: float = 0.5,
    max_tokens: Optional[int] = None,
) -> Tuple[str, Dict]:
    """
    Returns:
      - answer text
      - profiling dict {ttft_ms, llm_total_ms, gen_ms, output_tokens_est, tokens_per_sec_est, streaming_used}
    """
    preferred_model = model_name or DEFAULT_MODEL
    max_tokens = int(max_tokens or DEFAULT_MAX_OUTPUT_TOKENS)

    last_error: Optional[Exception] = None

    for attempt in range(2):
        current_model = preferred_model if attempt == 0 else DEFAULT_MODEL

        # 1) Try streaming for real TTFT
        t0 = time.perf_counter()
        try:
            resp = client.chat.completions.create(
                model=current_model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                timeout=20,
                stream=True,
            )

            first_token_t = None
            out_parts: List[str] = []
            for event in resp:
                # OpenAI-style: event.choices[0].delta.content
                try:
                    delta = event.choices[0].delta.content  # type: ignore
                except Exception:
                    delta = None
                if not delta:
                    continue
                if first_token_t is None:
                    first_token_t = time.perf_counter()
                out_parts.append(delta)

            t_end = time.perf_counter()
            answer = "".join(out_parts)

            ttft_ms = None if first_token_t is None else (first_token_t - t0) * 1000.0
            total_ms = (t_end - t0) * 1000.0
            gen_ms = None if first_token_t is None else (t_end - first_token_t) * 1000.0
            out_tokens = _count_text_tokens(answer, model=current_model)
            tokens_per_sec = None
            if gen_ms and gen_ms > 0:
                tokens_per_sec = out_tokens / (gen_ms / 1000.0)

            prof = {
                "streaming_used": True,
                "ttft_ms": ttft_ms,
                "llm_total_ms": total_ms,
                "gen_ms": gen_ms,
                "output_tokens_est": out_tokens,
                "tokens_per_sec_est": tokens_per_sec,
                "model": current_model,
                "max_tokens": max_tokens,
            }
            print("[LLM_PROFILING] " + json.dumps(prof, ensure_ascii=False))
            return answer, prof

        except Exception as e:
            last_error = e
            # fall through to non-stream fallback below

        # 2) Non-stream fallback (TTFT not available; approximate)
        try:
            t0 = time.perf_counter()
            resp2 = client.chat.completions.create(
                model=current_model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                timeout=20,
            )
            t_end = time.perf_counter()
            answer = resp2.choices[0].message.content or ""

            total_ms = (t_end - t0) * 1000.0
            out_tokens = _count_text_tokens(answer, model=current_model)
            tokens_per_sec = None
            if total_ms > 0:
                tokens_per_sec = out_tokens / (total_ms / 1000.0)

            prof = {
                "streaming_used": False,
                "ttft_ms": None,  # not measurable without stream
                "llm_total_ms": total_ms,
                "gen_ms": None,
                "output_tokens_est": out_tokens,
                "tokens_per_sec_est": tokens_per_sec,
                "model": current_model,
                "max_tokens": max_tokens,
                "note": "non-stream fallback; ttft_ms unavailable",
            }
            print("[LLM_PROFILING] " + json.dumps(prof, ensure_ascii=False))
            return answer, prof

        except Exception as e:
            print(
                f"[safe_chat_completion_profiled][{op}] attempt {attempt+1} "
                f"failed with model={current_model}: {repr(e)}"
            )
            last_error = e
            if current_model == DEFAULT_MODEL or attempt == 1:
                break

    return build_error_message(last_error or Exception("unknown error"), lang, op), {
        "streaming_used": False,
        "error": repr(last_error) if last_error else "unknown",
    }


def build_messages(
    user_message: str,
    history: List[Tuple[str, str]],
    language_preference: str,
    learning_mode: str,
    doc_type: str,
    course_outline: Optional[List[str]],
    weaknesses: Optional[List[str]],
    cognitive_state: Optional[Dict[str, int]],
    rag_context: Optional[str] = None,
) -> List[Dict[str, str]]:
    messages: List[Dict[str, str]] = [
        {"role": "system", "content": CLARE_SYSTEM_PROMPT}
    ]

    if learning_mode in LEARNING_MODE_INSTRUCTIONS:
        mode_instruction = LEARNING_MODE_INSTRUCTIONS[learning_mode]
        messages.append(
            {
                "role": "system",
                "content": f"Current learning mode: {learning_mode}. {mode_instruction}",
            }
        )

    topics = course_outline if course_outline else DEFAULT_COURSE_TOPICS
    topics_text = " | ".join(topics)
    messages.append(
        {
            "role": "system",
            "content": (
                "Here is the course syllabus context. Use this to stay aligned "
                "with the course topics when answering: " + topics_text
            ),
        }
    )

    if doc_type and doc_type != "Syllabus":
        messages.append(
            {
                "role": "system",
                "content": (
                    f"The student also uploaded a {doc_type} document as supporting material."
                ),
            }
        )

    if weaknesses:
        weak_text = " | ".join((weaknesses or [])[-4:])
        messages.append(
            {
                "role": "system",
                "content": (
                    "Student struggles (recent). Be extra clear on these: " + weak_text
                ),
            }
        )

    if cognitive_state:
        confusion = cognitive_state.get("confusion", 0)
        mastery = cognitive_state.get("mastery", 0)
        if confusion >= 2 and confusion >= mastery + 1:
            messages.append(
                {
                    "role": "system",
                    "content": (
                        "Student under HIGH cognitive load. Use simpler language and shorter steps."
                    ),
                }
            )
        elif mastery >= 2 and mastery >= confusion + 1:
            messages.append(
                {
                    "role": "system",
                    "content": (
                        "Student comfortable. You may go slightly deeper and add a follow-up question."
                    ),
                }
            )

    if language_preference == "English":
        messages.append({"role": "system", "content": "Please answer in English."})
    elif language_preference == "中文":
        messages.append({"role": "system", "content": "请用中文回答学生的问题。"})

    session_memory_text = build_session_memory_summary(
        history=history,
        weaknesses=weaknesses,
        cognitive_state=cognitive_state,
    )
    messages.append(
        {
            "role": "system",
            "content": "Session memory: " + session_memory_text,
        }
    )

    # RAG context: enforce token cap here (in addition to rag_engine caps)
    rag_text_for_prompt = ""
    if rag_context:
        rag_text_for_prompt = _truncate_to_tokens(
            rag_context, max_tokens=MAX_RAG_TOKENS_IN_PROMPT, model=model_name_or_default(DEFAULT_MODEL)
        )
        messages.append(
            {
                "role": "system",
                "content": (
                    "Relevant excerpts (use as primary grounding):\n\n" + rag_text_for_prompt
                ),
            }
        )

    # Only keep the last N turns for speed (HARD LIMIT)
    trimmed_history = history[-MAX_HISTORY_TURNS:] if history else []
    for user, assistant in trimmed_history:
        messages.append({"role": "user", "content": user})
        if assistant is not None:
            messages.append({"role": "assistant", "content": assistant})

    messages.append({"role": "user", "content": user_message})

    # prompt token breakdown log
    _log_prompt_token_breakdown(
        messages=messages,
        system_prompt=CLARE_SYSTEM_PROMPT,
        rag_context=rag_text_for_prompt,
        trimmed_history=trimmed_history,
        user_message=user_message,
        model_name=(DEFAULT_MODEL or ""),
    )

    return messages


def model_name_or_default(x: str) -> str:
    return x or DEFAULT_MODEL


@traceable(run_type="chain", name="chat_with_clare")
def chat_with_clare(
    message: str,
    history: List[Tuple[str, str]],
    model_name: str,
    language_preference: str,
    learning_mode: str,
    doc_type: str,
    course_outline: Optional[List[str]],
    weaknesses: Optional[List[str]],
    cognitive_state: Optional[Dict[str, int]],
    rag_context: Optional[str] = None,
) -> Tuple[str, List[Tuple[str, str]]]:
    try:
        set_run_metadata(
            learning_mode=learning_mode,
            language_preference=language_preference,
            doc_type=doc_type,
        )
    except Exception as e:
        print(f"[LangSmith metadata error in chat_with_clare] {repr(e)}")

    messages = build_messages(
        user_message=message,
        history=history,
        language_preference=language_preference,
        learning_mode=learning_mode,
        doc_type=doc_type,
        course_outline=course_outline,
        weaknesses=weaknesses,
        cognitive_state=cognitive_state,
        rag_context=rag_context,
    )
    answer, prof = safe_chat_completion_profiled(...)
    history = history + [(message, answer)]
    
    llm_stats = {
      "llm_profile": {
          "model": prof.get("model"),
          "streaming_used": prof.get("streaming_used"),
          "max_tokens": prof.get("max_tokens"),
          "output_tokens_est": prof.get("output_tokens_est"),
          "tokens_per_sec_est": prof.get("tokens_per_sec_est"),
      },
      "marks_ms": {
          "llm_first_token": prof.get("ttft_ms"),
          "llm_done": prof.get("llm_total_ms"),
      },
      "segments_ms": {
          "llm_ttft_ms": prof.get("ttft_ms"),
          "llm_gen_ms": prof.get("gen_ms"),
          "llm_done": prof.get("llm_total_ms"),
      },
    }
    
    return answer, history, llm_stats


def export_conversation(
    history: List[Tuple[str, str]],
    course_outline: List[str],
    learning_mode_val: str,
    weaknesses: List[str],
    cognitive_state: Optional[Dict[str, int]],
) -> str:
    lines: List[str] = []
    lines.append("# Clare – Conversation Export\n")
    lines.append(f"- Learning mode: **{learning_mode_val}**\n")
    lines.append("- Course topics (short): " + "; ".join(course_outline[:5]) + "\n")
    lines.append(f"- Cognitive state snapshot: {describe_cognitive_state(cognitive_state)}\n")

    if weaknesses:
        lines.append("- Observed student difficulties:\n")
        for w in weaknesses[-5:]:
            lines.append(f"  - {w}\n")
    lines.append("\n---\n\n")

    for user, assistant in history:
        lines.append(f"**Student:** {user}\n\n")
        lines.append(f"**Clare:** {assistant}\n\n")
        lines.append("---\n\n")

    return "".join(lines)


@traceable(run_type="chain", name="summarize_conversation")
def summarize_conversation(
    history: List[Tuple[str, str]],
    course_outline: List[str],
    weaknesses: List[str],
    cognitive_state: Optional[Dict[str, int]],
    model_name: str,
    language_preference: str,
) -> str:
    conversation_text = ""
    for user, assistant in history[-10:]:
        conversation_text += f"Student: {user}\nClare: {assistant}\n"

    topics_text = "; ".join(course_outline[:8])
    weakness_text = "; ".join(weaknesses[-5:]) if weaknesses else "N/A"
    cog_text = describe_cognitive_state(cognitive_state)

    messages = [
        {"role": "system", "content": CLARE_SYSTEM_PROMPT},
        {
            "role": "system",
            "content": (
                "Produce a concept-only summary. Use bullet points. No off-topic text."
            ),
        },
        {"role": "system", "content": f"Course topics: {topics_text}"},
        {"role": "system", "content": f"Student difficulties: {weakness_text}"},
        {"role": "system", "content": f"Cognitive state: {cog_text}"},
        {"role": "user", "content": "Conversation:\n\n" + conversation_text},
    ]

    if language_preference == "中文":
        messages.append({"role": "system", "content": "请用中文输出要点总结（bullet points）。"})

    summary_text, _prof = safe_chat_completion_profiled(
        model_name=model_name,
        messages=messages,
        lang=language_preference,
        op="summary",
        temperature=0.4,
        max_tokens=DEFAULT_MAX_OUTPUT_TOKENS,
    )
    return summary_text
