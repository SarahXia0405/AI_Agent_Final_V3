---
title: Hanbridge Clare Assistant (Product UI)
emoji: 💬
colorFrom: yellow
colorTo: purple
sdk: docker
pinned: false
license: mit
---

# Hanbridge Clare Assistant — Product Version

This repository hosts **Clare**, an AI-powered personalized learning assistant designed for **Hanbridge University**.  
Clare supports contextual Q&A, course-aware assistance, and adaptive student guidance through a Retrieval-Augmented Generation (RAG) pipeline.

🚀 **Live Demo (Hugging Face Space):**  
https://huggingface.co/spaces/SarahXia0405/AI_Agent_Final_V3

---

## ✨ Key Capabilities

- 📚 **Course-aware Q&A** via RAG over structured academic content
- 🧠 **LLM orchestration** with multi-step reasoning and tool calling
- 🧩 Modular backend design for easy extension (new courses, new tools)
- 🎓 Product-style UI aligned with real university LMS workflows

---

## 🏗️ System Architecture

### Frontend
- **Framework**: React + Vite
- **Design Source**: Exported and adapted from Figma product mockups
- **Responsibilities**:
  - Chat interface
  - Course/module selection
  - User onboarding & profile context

### Backend
- **Framework**: FastAPI (Python)
- **Core Responsibilities**:
  - Chat orchestration
  - RAG retrieval and prompt assembly
  - LLM API routing
  - Session and workspace context handling

### AI / LLM Layer
- **Models**: OpenAI GPT series
- **Orchestration**: LangChain
- **Observability**: LangSmith (prompt traces, tool calls, latency)

### Deployment
- **Platform**: Hugging Face Spaces
- **Runtime**: Docker-based Space

---

## 📂 Project Structure

