# rag_engine.py
from typing import List, Dict, Optional

from clare_core import (
    parse_syllabus_docx,
    get_embedding,
    cosine_similarity,
)
from langsmith import traceable


def build_rag_chunks_from_file(file, doc_type_val: str) -> List[Dict]:
    """
    从上传的文件构建 RAG chunk 列表（session 级别）：
    - 目前只支持 .docx
    - 使用 parse_syllabus_docx 把文档按段落切片
    - 对每个非空段落做 embedding，存成 {"text": str, "embedding": List[float]}
    """
    if file is None:
        return []

    try:
        file_path = file.name
        if not file_path.lower().endswith(".docx"):
            # 目前先只支持 docx，后面可以扩展 pdf / txt
            return []

        # 多取一些行，比课程大纲用的 15 更长
        paragraphs = parse_syllabus_docx(file_path, max_lines=100)

        chunks: List[Dict] = []
        for para in paragraphs:
            text = para.strip()
            if not text:
                continue
            emb = get_embedding(text)
            if emb is None:
                continue
            chunks.append({"text": text, "embedding": emb})

        print(f"[RAG] built {len(chunks)} chunks from uploaded file")
        return chunks

    except Exception as e:
        print(f"[RAG] error while building chunks: {repr(e)}")
        return []


@traceable(run_type="retriever", name="retrieve_relevant_chunks")
def retrieve_relevant_chunks(
    question: str,
    rag_chunks: List[Dict],
    top_k: int = 3,
) -> str:
    """
    用 embedding 对当前问题做一次检索，从 rag_chunks 中找出最相关的 top_k 段落，
    返回拼接后的文本，供 prompt 使用。
    （增强版本：将检索内容记录到 LangSmith metadata）
    """
    from langsmith import get_current_run

    # 1) 空安全检查
    if not rag_chunks:
        return ""

    # 2) 问题 embedding
    q_emb = get_embedding(question)
    if q_emb is None:
        return ""

    # 3) 计算相似度
    scored = []
    for item in rag_chunks:
        emb = item.get("embedding")
        text = item.get("text", "")
        if not emb or not text:
            continue
        sim = cosine_similarity(q_emb, emb)
        scored.append((sim, text))

    if not scored:
        return ""

    # 4) 按相似度排序
    scored.sort(key=lambda x: x[0], reverse=True)
    top_items = scored[:top_k]
    top_chunks = [t for _sim, t in top_items]

    # 5) ⭐ 记录到 LangSmith（每个 chunk 的文本 + 相似度）
    run = get_current_run()
    if run:
        run.update(
            metadata={
                "question": question,
                "retrieved_chunks": [
                    {
                        "score": float(sim),
                        "text_preview": text[:300],  # 避免 UI 太长，取前300字
                    }
                    for sim, text in top_items
                ]
            }
        )

    # 6) 返回原格式的拼接结果
    return "\n---\n".join(top_chunks)
