# VoxNova — 多模态情感化语音交互系统

![VoxNova 界面预览](images/home.png)

**集声学信号分析、情感计算、语音识别与大语言模型对话于一体**

---

## ✨ 功能特性

| 模块 | 说明 |
|------|------|
| 🎙 **实时语音对话** | 浏览器端 Web Speech API 识别 + 实时频谱可视化 |
| 📂 **音频文件上传** | 支持上传本地音频，后端自动 ASR 识别并全维分析 |
| 📊 **四象限声学报告** | Waveform & F0 · Centroid & ZCR · RMS Energy · MFCC Spectrogram |
| 💬 **情感分析** | jieba 分词 + 情感词库匹配，输出极性标签与分数 |
| 🤖 **AI 对话** | 青云客 API + 思维链模拟 + 多轮上下文记忆 |
| 🔊 **语音合成** | gTTS 中文 TTS，回复自动朗读 |
| 📱 **响应式设计** | 适配桌面端与移动端 |

## 🚀 快速开始

### 环境要求

- **Python** 3.8+
- **FFmpeg**（需加入系统 PATH，用于音频格式转换）

### 安装与运行

```bash
# 1. 安装依赖
pip install -r requirements.txt

# 2. 启动服务
python app.py
```

启动后访问 **http://127.0.0.1:5000**

## 📂 项目结构

```
b/
├── app.py              # Flask 后端路由与逻辑编排
├── ai_core.py          # AI 中枢：情感分析 / ASR / LLM 对话
├── voice_engine.py     # gTTS 语音合成模块
├── requirements.txt    # Python 依赖
├── templates/
│   └── index.html      # 主界面模板
├── static/
│   ├── css/style.css   # 玻璃拟态 UI 样式
│   ├── js/script.js    # 前端交互逻辑
│   ├── audio/          # TTS 生成的语音文件
│   └── uploads/        # 用户上传的音频临时存储
└── images/
    └── home.png        # 界面截图
```

## 🛠 技术栈

| 层级 | 技术 |
|------|------|
| 后端框架 | Flask |
| 声学分析 | Librosa（F0 / RMS / Centroid / ZCR / MFCC） |
| 语音识别 | SpeechRecognition + Google Web Speech API |
| 语音合成 | gTTS |
| 中文分词 | jieba |
| 前端可视化 | Chart.js + Web Audio API |
| UI 风格 | Light Glassmorphism（浅色玻璃拟态） |

## ⚠️ 注意事项

1. **麦克风权限**：首次使用语音功能时，浏览器会请求麦克风权限，请点击「允许」。
2. **文件大小**：上传音频文件限制为 16MB 以内。
3. **网络依赖**：ASR 识别与 AI 对话依赖外部 API，请确保网络畅通。
4. **首次加载**：Librosa 首次导入可能需要几秒，请耐心等待。

---

<p align="center">
  © 2026 VoxNova · 智能语音期末报告项目
</p>
