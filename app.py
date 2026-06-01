from flask import Flask, render_template, request, jsonify
import os
import logging
from voice_engine import generate_speech
from ai_core import SentimentEngine, LLMEngine, VoiceAnalyzer, ASREngine
from werkzeug.utils import secure_filename
import time

# 日志配置
logging.basicConfig(level=logging.INFO, format='[%(asctime)s] %(levelname)s: %(message)s')
logger = logging.getLogger(__name__)

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB 文件大小限制

sentiment_engine = SentimentEngine()
llm_engine = LLMEngine()
voice_analyzer = VoiceAnalyzer()
asr_engine = ASREngine()

UPLOAD_FOLDER = os.path.join('static', 'uploads')
AUDIO_FOLDER = os.path.join('static', 'audio')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(AUDIO_FOLDER, exist_ok=True)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/chat', methods=['POST'])
def chat():
    try:
        # 支持 JSON (仅文本) 或 FormData (文本 + 音频文件)
        if request.is_json:
            user_text = request.json.get('text', '')
            audio_file_path = None
        else:
            user_text = request.form.get('text', '')
            audio_file = request.files.get('audio')
            if audio_file:
                filename = secure_filename(f"input_{int(time.time())}.audio")
                audio_file_path = os.path.join(UPLOAD_FOLDER, filename)
                audio_file.save(audio_file_path)
                logger.info(f"Audio file saved: {filename} ({os.path.getsize(audio_file_path)} bytes)")

                # 若前端未提供文本（如直接文件上传），赋予默认引导语以激活 LLM
                if not user_text:
                    user_text = "分析该语音内容"
            else:
                audio_file_path = None

        logger.info(f"Chat request: text='{user_text[:50]}...' audio={'yes' if audio_file_path else 'no'}")

        # 1. 声学物理信号分析与后端 ASR (Acoustic & Transcription)
        acoustic_data = {}
        transcribed_text = None
        if audio_file_path:
            acoustic_data = voice_analyzer.analyze(audio_file_path)
            transcribed_text = asr_engine.transcribe(audio_file_path)

            # 若 ASR 成功，优先使用识别出的文本作为对话输入
            if transcribed_text:
                user_text = transcribed_text

        # 2. 文本语义情感分析 (Sentiment Analysis)
        sentiment_score, sentiment_label = sentiment_engine.analyze(user_text)

        # 3. LLM 对话引擎 (LLM Dialogue)
        response_text = llm_engine.generate_response(user_text)

        # 4. 情感化语音合成
        audio_reply = generate_speech(response_text)

        return jsonify({
            "reply": response_text,
            "audio_url": f"/static/audio/{audio_reply}" if audio_reply else None,
            "sentiment": {
                "score": sentiment_score,
                "label": sentiment_label
            },
            "acoustic": acoustic_data,
            "transcript": transcribed_text
        })

    except Exception as e:
        logger.error(f"Chat error: {e}", exc_info=True)
        return jsonify({
            "reply": "抱歉，处理请求时出现了问题，请重试。",
            "audio_url": None,
            "sentiment": {"score": 0, "label": "neutral"},
            "acoustic": {},
            "transcript": None,
            "error": str(e)
        }), 500

@app.route('/api/cleanup', methods=['POST'])
def cleanup():
    cleaned = 0
    # 清理语音回复文件
    for f in os.listdir(AUDIO_FOLDER):
        if f.endswith(".mp3"):
            try:
                os.remove(os.path.join(AUDIO_FOLDER, f))
                cleaned += 1
            except Exception:
                pass
    # 清理超过 1 小时的上传文件
    now = time.time()
    for f in os.listdir(UPLOAD_FOLDER):
        fpath = os.path.join(UPLOAD_FOLDER, f)
        try:
            if os.path.isfile(fpath) and (now - os.path.getmtime(fpath)) > 3600:
                os.remove(fpath)
                cleaned += 1
        except Exception:
            pass
    logger.info(f"Cleanup: removed {cleaned} files")
    return jsonify({"status": "success", "cleaned": cleaned})

@app.errorhandler(413)
def too_large(e):
    return jsonify({"error": "文件大小超过限制（最大 16MB）"}), 413

@app.errorhandler(404)
def not_found(e):
    return jsonify({"error": "接口不存在"}), 404

@app.errorhandler(500)
def server_error(e):
    return jsonify({"error": "服务器内部错误"}), 500


if __name__ == '__main__':
    logger.info("VoxNova starting on http://127.0.0.1:5000")
    app.run(debug=True, port=5000)
