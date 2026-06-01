import os
import re
import time
import logging

logger = logging.getLogger(__name__)

# gTTS 文本长度限制（过长会导致请求失败）
MAX_TEXT_LENGTH = 500


def _clean_text(text):
    """预处理文本：去除特殊字符，保留中文、英文、数字和常用标点"""
    if not text:
        return ""
    # 去除 markdown 格式符号
    text = re.sub(r'[#*_`~\[\]()>]', '', text)
    # 去除多余空白
    text = re.sub(r'\s+', ' ', text).strip()
    # 截断过长文本
    if len(text) > MAX_TEXT_LENGTH:
        text = text[:MAX_TEXT_LENGTH] + "..."
    return text


def generate_speech(text, lang='zh-CN'):
    """
    使用 gTTS 生成中文语音文件。
    """
    from gtts import gTTS

    cleaned = _clean_text(text)
    if not cleaned:
        logger.warning("Empty text for TTS, skipping")
        return None

    save_path = None
    try:
        tts = gTTS(text=cleaned, lang=lang)
        filename = f"speech_{int(time.time())}.mp3"
        save_path = os.path.join('static', 'audio', filename)
        tts.save(save_path)
        logger.info(f"TTS generated: {filename} ({os.path.getsize(save_path)} bytes)")
        return filename
    except Exception as e:
        logger.error(f"TTS error: {e}")
        # 清理可能残留的损坏文件
        if save_path and os.path.exists(save_path):
            try:
                os.remove(save_path)
            except Exception:
                pass
        return None


if __name__ == "__main__":
    res = generate_speech("你好，我是 VoxNova 智能语音助手。")
    print(f"Generated: {res}")
