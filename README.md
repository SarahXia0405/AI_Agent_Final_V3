---
title: Hanbridge Clare Assistant V2
emoji: 💬
colorFrom: yellow
colorTo: purple
sdk: gradio
sdk_version: 5.42.0
app_file: app.py
pinned: false
hf_oauth: true
hf_oauth_scopes:
- inference-api
license: mit
---

```
📦 project/
 ├── app.py
 ├── config.py
 ├── clare_core.py
 ├── rag_engine.py   ← 负责 RAG
 └── requirements.txt

```

An example chatbot using [Gradio](https://gradio.app), [`huggingface_hub`](https://huggingface.co/docs/huggingface_hub/v0.22.2/en/index), and the [Hugging Face Inference API](https://huggingface.co/docs/api-inference/index).
