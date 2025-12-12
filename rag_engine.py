# rag_engine.py
import os
from typing import List, Dict, Tuple

from syllabus_utils import (
    parse_syllabus_docx,
    parse_syllabus_pdf,
    parse_pptx_slides,
)
from clare_core import (
    get_embedding,
    cosine_similarity,
)
from langsmith import traceable
from langsmith.run_helpers import set_run_metadata


def build_rag_chunks_from_file(file, doc_type_val: str) -> List[Dict]:
    """
    从上传的文件构建 RAG chunk 列表（session 级别）。

    - 支持 .docx / .pdf / .pptx
    - 复用 syllabus_utils 里的解析函数，把文档切成一系列文本块
    - 对每个非空文本块做 embedding

    每个 chunk 结构：
    {
        "text": str,
        "embedding": List[float],
        "source_file": str,   # 文件名（用于 UI reference）
        "section": str,       # 简易 section 标记，如 "Syllabus – Section 3"
    }
    """
    if file is None:
        return []

    file_path = getattr(file, "name", None)
    if not file_path:
        return []

    ext = os.path.splitext(file_path)[1].lower()
    file_name = os.path.basename(file_path)

    try:
        # 1) 解析文件 → 文本块列表
        if ext == ".docx":
            texts = parse_syllabus_docx(file_path)
        elif ext == ".pdf":
            texts = parse_syllabus_pdf(file_path)
        elif ext == ".pptx":
            texts = parse_pptx_slides(file_path)
        else:
            print(f"[RAG] unsupported file type for RAG: {ext}")
            return []

        # 2) 对每个文本块做 embedding，同时写入 metadata
        chunks: List[Dict] = []
        for idx, t in enumerate(texts):
            text = (t or "").strip()
            if not text:
                continue

            emb = get_embedding(text)
            if emb is None:
                continue

            # 简易的 section 标记：<doc_type> – Section <n>
            section_label = f"{doc_type_val} – Section {idx + 1}"

            chunks.append(
                {
                    "text": text,
                    "embedding": emb,
                    "source_file": file_name,
                    "section": section_label,
                }
            )

        print(
            f"[RAG] built {len(chunks)} chunks from uploaded file "
            f"({file_name}, ext={ext}, doc_type={doc_type_val})"
        )
        return chunks

    except Exception as e:
        print(f"[RAG] error while building chunks: {repr(e)}")
        return []


@traceable(run_type="retriever", name="retrieve_relevant_chunks")
def retrieve_relevant_chunks(
    question: str,
    rag_chunks: List[Dict],
    top_k: int = 3,
) -> Tuple[str, List[Dict]]:
    """
    用 embedding 对当前问题做一次检索，从 rag_chunks 中找出最相关的 top_k 段落。

    返回:
        context_text: str        # 拼接后的文本，给 LLM prompt 使用
        top_chunks:   List[Dict] # 本次实际使用到的 chunks（带 source_file / section）

    同时将检索结果写入 LangSmith metadata，便于后续观测。
    """
    if not rag_chunks:
        return "", []

    q_emb = get_embedding(question)
    if q_emb is None:
        return "", []

    scored = []
    for item in rag_chunks:
        emb = item.get("embedding")
        text = item.get("text", "")
        if not emb or not text:
            continue
        sim = cosine_similarity(q_emb, emb)
        scored.append((sim, item))

    if not scored:
        return "", []

    # 按相似度从高到低排序
    scored.sort(key=lambda x: x[0], reverse=True)
    top_items = scored[:top_k]

    # 取出 top_k 的 chunk dict
    top_chunks: List[Dict] = [item for _sim, item in top_items]

    # 拼接文本给模型使用
    context_text = "\n---\n".join(ch["text"] for ch in top_chunks if ch.get("text"))

    # 将一些预览信息写到 LangSmith metadata
    try:
        previews = [
            {
                "score": float(sim),
                "text_preview": (item.get("text") or "")[:300],
                "source_file": item.get("source_file"),
                "section": item.get("section"),
            }
            for sim, item in top_items
        ]
        set_run_metadata(
            question=question,
            retrieved_chunks=previews,
        )
    except Exception as e:
        # observability 出错不能影响主流程
        print(f"[LangSmith metadata error in retrieve_relevant_chunks] {repr(e)}")

    return context_text, top_chunks
